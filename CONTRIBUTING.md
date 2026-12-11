# Come contribuire

Saremo felici di ricevere patch e contributi per questo progetto. Poche semplici
linee guida ti aiuteranno a farlo senza intoppi.

## Prima di iniziare

### Accetta la licenza dei contributi

Questo progetto è distribuito con licenza
[GNU Affero General Public License v3.0 o successiva](LICENSE) (AGPL-3.0-or-later).

Non è richiesto alcun Contributor License Agreement (CLA): inviando un contributo
(pull request, patch, issue con codice) dichiari di averne i diritti e accetti che venga
distribuito con la stessa licenza del progetto. Se il tuo datore di lavoro o la tua
scuola potrebbero rivendicare diritti sul codice che scrivi, assicurati di avere la
loro autorizzazione prima di inviarlo.

Il codice di terze parti è ammesso solo con una licenza compatibile con l'AGPL, copiato in
`extension/vendor/<libreria>/` insieme al file di licenza originale (come `vendor/leaflet/`).

### Rispetta le linee guida della community

Vogliamo un ambiente accogliente per chiunque partecipi, a prescindere da esperienza,
provenienza o identità.

- Sii rispettoso e costruttivo: critica il codice, non le persone.
- Presumi la buona fede; chiedi chiarimenti prima di concludere.
- Niente molestie, linguaggio offensivo o attacchi personali, in nessuno spazio del progetto
  (issue, pull request, revisioni, discussioni).

Chi non rispetta queste regole può vedere i propri commenti rimossi e i propri contributi rifiutati.
Per segnalare un comportamento scorretto contatta in privato il maintainer del repository.

### Non pubblicare dati personali o di terzi

L'estensione lavora su pagine di StepStone, TotalJobs, LinkedIn, Indeed e Workday, che contengono
dati della tua sessione. Prima di ogni commit, issue o pull request controlla di non includere:

- **pagine salvate dei siti** (HTML di ricerca o di dettaglio): contengono chiavi pubbliche di
  terzi (analytics, Google…) che attivano il secret scanning di GitHub, oltre a cookie, ID utente e
  annunci. Tienile in una cartella esterna e indicala con `SCRAPER_FIXTURES`
  (vedi [Sviluppo e test](wiki/Sviluppo-e-test.md#pagine-di-esempio)); il `.gitignore` esclude già
  i nomi usati dai test;
- **cookie, token**, il tuo profilo salvato o export dei risultati con dati personali;
- **chiavi private** (`.pem`) o pacchetti firmati (`.crx`): i pacchetti si generano in locale in `dist/`;
- **dati reali negli screenshot**: `docs/tools/screenshots.js` usa solo aziende inventate.

L'estensione non usa chiavi API né credenziali, quindi nessuna deve comparire nel codice.

### Rispetta l'uso responsabile

Il progetto è pensato per uso personale nella ricerca di lavoro. **Non accettiamo** modifiche che:

- aumentino in modo aggressivo il carico sui siti (più richieste in parallelo, meno pause,
  ritentativi infiniti, tetti di pagine rimossi);
- aggirino captcha, blocchi anti-bot, limiti di frequenza o autenticazione;
- raccolgano dati in modo massivo o li inviino a server esterni.

## Processo di contribuzione

### Segnalare un problema

Cerca prima tra le [issue](https://github.com/matteo-campana/job-scraper/issues) esistenti. Se non
c'è, aprine una indicando:

- sito e dominio (StepStone `.de`, `.at`…, TotalJobs, LinkedIn `/jobs/search/` o
  `/jobs/search-results/`, Indeed `it.`…, Leonardo);
- tipo di pagina (ricerca o dettaglio) e opzioni attive;
- versione di Chrome e dell'estensione (`chrome://extensions`);
- cosa ti aspettavi e cosa è successo;
- il testo degli **avvisi gialli** del popup: dicono quale selettore manca.

Se il sito ha cambiato l'HTML spesso basta aggiornare un selettore: la guida è in
[Aggiornare i selettori](wiki/Aggiornare-i-selettori.md).

### Proporre una modifica

- **Piccole modifiche** (selettori, correzioni, città, documentazione): apri direttamente una
  pull request.
- **Modifiche ampie** (nuove funzioni, nuovi siti, cambi di architettura o del formato dei dati
  salvati): apri **prima** una issue per discuterne. Eviterai lavoro che poi non potremmo accettare.
  Per un nuovo sito leggi [Aggiungere un sito](wiki/Aggiungere-un-sito.md).

### Preparare la modifica

1. Fai un fork del repository e crea un branch dedicato a **una sola** modifica.
2. Carica l'estensione non pacchettizzata (`chrome://extensions` → *Modalità sviluppatore* →
   *Carica estensione non pacchettizzata* → cartella `extension/`).
3. Scrivi il codice seguendo lo [stile del codice](#stile-del-codice).
4. Aggiungi o aggiorna i test (vedi [Test](#test)).
5. Prova la modifica in Chrome su una ricerca reale del sito interessato.
6. Aggiorna la documentazione se cambia il comportamento visibile: `README.md` e le pagine in
   `wiki/`. Se cambia l'interfaccia, rigenera gli screenshot (`cd docs/tools && npm install && npm run screenshots`).

### Stile del codice

Il progetto non ha build né linter: la coerenza dipende da chi scrive. Segui lo stile del codice
circostante e queste regole.

**JavaScript**

- JavaScript moderno eseguito così com'è da Chrome: niente TypeScript, bundler, transpiler o
  dipendenze a runtime.
- Indentazione di 2 spazi, apici singoli, punto e virgola, `const` / `let` (mai `var`).
- I moduli condivisi sono IIFE che pubblicano un oggetto globale (`SSSites`, `SSMatch`…) e lo
  esportano con `module.exports` se esiste, così girano sia nell'estensione sia in Node.
- Le funzioni di parsing restano **pure e sincrone**: ricevono un `Document` o un `Element`, non
  leggono `chrome.*` né lo stato globale. Non mettere un `await` tra `useSite()` e l'ultima lettura
  di `SEL` in `content.js`.
- Il testo delle pagine si legge con `visibleText`, non con `textContent`.
- I dati presi dalle pagine si inseriscono nel DOM **solo** con `textContent` o creando nodi, mai
  con `innerHTML`; i link solo se `http(s)://`.
- Commenti e messaggi per l'utente **in italiano**. Commenta il *perché*, non il *cosa*; una riga
  JSDoc (`/** … */`) sopra ogni funzione non ovvia.

**Dove va cosa**

| Cosa | Dove |
| --- | --- |
| Selettori di base | `extension/selectors.js` |
| Differenze di un sito, ganci, nuovi siti | `extension/sites.js` (+ host in `manifest.json`) |
| Pesi del punteggio, parsing stipendi | `extension/match.js` |
| Parole chiave di *Main Business* | `KEYWORDS` in `extension/companies.js` |
| Coordinate delle città | `extension/cities.json` (chiavi già normalizzate) |
| Alias delle città | `ALIASES` in `extension/geo.js` |
| Librerie di terze parti | `extension/vendor/<libreria>/` con la licenza |

**Manifest V3**

- Niente script remoti, `eval` o `new Function`.
- Niente JavaScript o CSS inline nelle pagine dell'estensione.
- Niente stato nel service worker: Chrome può fermarlo in qualsiasi momento. Lo stato condiviso
  passa da `chrome.storage.local`.
- Nuovi permessi o nuovi host solo se indispensabili, motivati nella pull request.

**Selettori**

- Preferisci attributi stabili (`data-at`, `data-automation-id`, `data-testid`, `aria-*`, JSON-LD);
  mai classi generate (`res-xxxx`, `css-xxxx`).
- Metti il selettore nuovo per primo e lascia il vecchio come ripiego.

### Test

Ogni modifica al comportamento ha un test. Fai girare l'intera suite prima di inviare la pull request:

```bash
cd extension
for f in *.js test/*.js; do node --check "$f" || exit 1; done
cd test
npm install
SCRAPER_FIXTURES=/percorso/alle/pagine npm test
```

Senza `SCRAPER_FIXTURES` i blocchi che richiedono pagine salvate vengono saltati: va bene per
modifiche che non toccano i parser, ma se cambi selettori o parser di un sito fai girare anche
quelli.

| Se modifichi… | aggiungi un caso in… |
| --- | --- |
| parser StepStone, lista aziende, XLSX | `parse.test.js` |
| un altro sito | `<sito>.test.js` (`totaljobs`, `linkedin`, `indeed`, `workday`) |
| un nuovo sito | un nuovo `<sito>.test.js`, i suoi host in `sites.test.js`, lo script `test` in `package.json` |
| paginazione, concorrenza, ritentativi | `paging.test.js` |
| popup | `popup.test.js` |
| service worker | `background.test.js` |
| coordinate, alias, mappa (parti pure) | `geo.test.js` |
| formato dei dati salvati | una migrazione in `sites.js` e un test in `sites.test.js` |

`map.js` non ha test automatici: descrivi nella pull request come l'hai provata.

### Messaggi di commit

- Una riga di sintesi breve all'imperativo, in italiano (es. «Indeed: legge lo stipendio dal nuovo
  `data-testid`»), senza punto finale.
- Una riga vuota, poi il *perché* se non è ovvio: cosa è cambiato sul sito, quale problema si risolve.
- Un commit per modifica logica; niente commit che mescolano refactoring e nuove funzioni.

### Revisione del codice

Tutti i contributi, compresi quelli dei membri del progetto, richiedono una revisione. Per questo
usiamo le pull request di GitHub: consulta la
[documentazione di GitHub sulle pull request](https://docs.github.com/articles/about-pull-requests)
se non ti sono familiari.

Nella descrizione della pull request indica:

- cosa cambia e perché (con il link alla issue, se c'è);
- su quali siti e pagine l'hai provata in Chrome;
- l'esito di `npm test` (e se l'hai eseguito con le pagine salvate);
- screenshot se cambia l'interfaccia, solo con dati dimostrativi.

Rispondi ai commenti con nuovi commit sullo stesso branch; non riscrivere la storia di un branch già
in revisione, a meno che te lo chiediamo. La pull request viene unita quando i test passano e la
revisione è approvata.

### Documentazione

La documentazione utente e per sviluppatori è nella [wiki](wiki/Home.md), versionata nella cartella
`wiki/` e modificabile con una pull request come il codice. Dopo il merge su `main` il workflow
`.github/workflows/wiki.yml` la pubblica da solo sulla wiki di GitHub: non modificare le pagine
dall'interfaccia web, verrebbero sovrascritte (vedi [Sviluppo e test](wiki/Sviluppo-e-test.md#pubblicare-questa-wiki)).
