# Architettura

Un'estensione Manifest V3 senza build né dipendenze a runtime: i file in `extension/` sono quelli che Chrome carica. Il lavoro lungo gira **nel content script della scheda**; popup e mappa leggono solo `chrome.storage.local`.

## Componenti

```
extension/
├── manifest.json     Configurazione MV3, permessi, content script
├── selectors.js      Selettori CSS di base (StepStone), condivisi tra i siti
├── sites.js          ★ Registro dei siti: host, valuta, ID, override dei selettori, ganci
├── content.js        Estrazione dal DOM, paginazione, arricchimento, badge in pagina
├── match.js          Parsing dello stipendio e calcolo del punteggio
├── companies.js      Lista aziende, classificazione Main Business, link LinkedIn
├── xlsx.js           Writer XLSX minimale (ZIP "stored" + OOXML)
├── background.js     Service worker: default, verifica scheda/dominio, iniezione, inoltro messaggi
├── popup.html/.css/.js   Interfaccia: profilo, avvio, tabella, export, pulisci cache
├── content.css       Stile dei badge nella pagina
├── map.html/.css/.js     Pagina «Mappa aziende»
├── geo.js            Coordinate da tabella locale, alias, unione aziende tra siti, geocodifica (parti pure)
├── cities.json       Tabella città/paese → coordinate
├── vendor/leaflet/   Leaflet 1.9.4 (BSD-2-Clause)
└── test/             Test Node + jsdom
```

### Moduli puri e moduli con effetti

| Modulo | DOM | `chrome.*` | Usato da |
| --- | --- | --- | --- |
| `selectors.js`, `sites.js`, `match.js`, `companies.js`, `geo.js`, `xlsx.js` | no | no | content, popup, background, mappa, **test Node** |
| `content.js` | sì (pagina) | `runtime`, `storage` | scheda del sito |
| `background.js` | no | `runtime`, `tabs`, `scripting`, `storage` | service worker |
| `popup.js`, `map.js` | sì (proprio) | `runtime`, `storage`, `tabs` | popup, pagina mappa |

I moduli puri seguono lo stesso schema: una IIFE che pubblica un oggetto globale (`SSSites`, `SSMatch`, `SSCompanies`, `SSGeo`, `SSXlsx`, `SS_SELECTORS`) e, se esiste `module`, lo esporta per Node. Anche `content.js` esporta i suoi parser (`SSContent`) perché siano testabili; registra i listener solo se `chrome.runtime` esiste.

Ordine di caricamento del content script (in `manifest.json` e in `CONTENT_FILES` di `background.js`): `selectors.js` → `sites.js` → `match.js` → `companies.js` → `content.js`.

## Messaggi

```mermaid
sequenceDiagram
    participant P as Popup
    participant B as Service worker
    participant C as Content script (scheda)
    participant S as chrome.storage.local
    P->>B: START_SCRAPE {options}
    B->>B: scheda attiva su un sito supportato?
    B->>C: SCRAPE {options}
    alt content script assente
        B->>C: executeScript(CONTENT_FILES) + insertCSS, poi riprova
    end
    C-->>B: {ok: true}
    B-->>P: {ok: true}
    loop durante l'estrazione
        C->>S: scrapeState:<sito> {status: running, text, done, total}
        S-->>P: storage.onChanged → barra di avanzamento
    end
    C->>S: results:<sito> {jobs, companies, meta}
    C->>S: scrapeState:<sito> {status: done}
    S-->>P: storage.onChanged → tabella
```

| Tipo (popup → background) | Inoltrato come | Risposta |
| --- | --- | --- |
| `START_SCRAPE` | `SCRAPE` | `{ok}` subito; gli errori sincroni sono `WRONG_DOMAIN`, `NOT_RESULTS_PAGE`, `ALREADY_RUNNING` |
| `CANCEL` | `CANCEL` | imposta `state.cancel`: i worker si fermano e si salva quanto raccolto |
| `HIGHLIGHT` / `CLEAR_HIGHLIGHT` | uguale | mostra / toglie i badge |
| `PING` | `PING` | `{pageType, host}` |
| `ACTIVE_SITE` | non inoltrato | `{host, siteId}` della scheda attiva, anche se non supportata (`siteId: null`) |

Il background non tiene stato: tutto passa da `chrome.storage.local`, quindi chiudere il popup non interrompe nulla e popup e mappa si aggiornano con `storage.onChanged`.

## Flusso di un'estrazione

```mermaid
flowchart TD
    A[SCRAPE] --> B{SITE.paging}
    B -- fetch --> F[scrapeSearch<br/>pagina corrente dal DOM<br/>altre pagine con fetch in parallelo]
    B -- dom --> D[scrapeByDriving<br/>scorri, leggi, clicca «Avanti»]
    B -- more --> M[scrapeByLoadMore<br/>clicca «mostra altri», poi leggi tutto]
    F --> Z[finishScrape]
    D --> Z
    M --> Z
    Z --> Z1[dedup per ID]
    Z1 --> Z2[unione coi risultati salvati<br/>se «Aggiungi»]
    Z2 --> Z3[dettagli con fetch<br/>se «Leggi anche i dettagli»]
    Z3 --> Z4[un dettaglio per azienda<br/>se «Dati aziende»]
    Z4 --> Z5[computeMatch + ordinamento]
    Z5 --> Z6[buildCompanies + meta]
    Z6 --> Z7[(results:sito)]
```

### Concorrenza e ritmo

- `runPool(items, fn, concurrency, pause)`: al massimo `concurrency` chiamate in volo (1–50, default 50, limitabile per sito con `maxConcurrency`), con una pausa casuale per worker (default 150–400 ms; 1,5–3,5 s sui siti a lettura guidata).
- `fetchDoc`: `fetch` con `credentials: 'include'`, poi `DOMParser`. Ritenta fino a 3 volte su **429/503** (rispettando `Retry-After`, massimo 20 s) ed errori di rete, con attese di 1,5 / 4 / 8 s. Gli altri errori HTTP falliscono subito e diventano avvisi.
- Tetto di sicurezza: `MAX_PAGES = 200` pagine per ricerca.

### Parser

- I parser (`parseResultCards`, `getPagination`, `parseDetail`, `parseCompany`) sono **puri e sincroni**: ricevono un `Document` o un `Element`, quindi funzionano sul DOM live, su pagine scaricate e in jsdom.
- Il sito attivo e i suoi selettori stanno in `SITE` / `SEL` e cambiano solo con `useSite()`. **Non mettere un `await` tra `useSite()` e l'ultima lettura di `SEL`.**
- Il testo si legge con `visibleText`, non `textContent`: StepStone inietta `<style>` dentro le card.
- Ogni selettore è un **elenco di alternative** provate in ordine (`queryFirst`, `queryAllFirst`): un selettore invalido passa al successivo.
- Un campo mancante in una o più card produce un avviso («Campo "company" mancante in 3/25 card»), non un errore.

## Vincoli di Manifest V3

- **Niente codice remoto**: nessuno script da CDN, nessun `eval`. Le librerie vanno copiate in `extension/vendor/` con la loro licenza (per questo `xlsx.js` è scritto a mano).
- **Niente JS né CSS inline** nelle pagine dell'estensione.
- Il service worker può essere fermato in qualsiasi momento: non tenerci stato.

## Sicurezza

- I dati vengono da pagine di terzi: popup e mappa li inseriscono **solo con `textContent`** o nodi DOM, mai con `innerHTML`.
- I link sono accettati solo se `http(s)://` (`safeUrl` in `map.js`) e aperti con `rel="noopener"`.
- Le celle XLSX sono escapate come XML; i link usano la formula `HYPERLINK`.
