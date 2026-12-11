# Aggiungere un sito

Un nuovo sito è **una voce in `SITES`** (`extension/sites.js`) più i suoi host in `manifest.json`. Il resto del codice (content script, popup, background, mappa, export) lo legge dal registro.

Prima di iniziare **apri una issue**: alcuni siti vietano esplicitamente l'estrazione o la rendono possibile solo aggirando protezioni, e queste modifiche non sono accettate (vedi [Privacy e uso responsabile](Privacy-e-uso-responsabile.md)).

## 1. Studia le pagine

Salva una **pagina di ricerca** e una **di dettaglio** (fuori dal repository: vedi [Sviluppo e test](Sviluppo-e-test.md#pagine-di-esempio)) e rispondi a queste domande con DevTools:

| Domanda | Se la risposta è… | Allora |
| --- | --- | --- |
| Le altre pagine hanno un URL `?page=N`? | sì | `paging: 'fetch'` (default) |
| | no, si clicca «Avanti» in un'app a pagina singola | `paging: 'dom'` + `results.nextButton` |
| | no, un pulsante «mostra altri» allunga la lista | `paging: 'more'` + `results.moreButton` |
| Le card sono nel documento? | no, in un iframe o shadow root | `getRoot(doc)` |
| Il dettaglio scaricato con `fetch` contiene il testo? | no (pagina disegnata dal browser) | `fetchDetails: false` |
| C'è JSON-LD `JobPosting` nel dettaglio? | sì | il parser standard lo usa già |
| I dati azienda sono in uno stato inline? | sì | `extractCompany(doc)` |
| È il career site di una sola azienda? | sì | `fixedCompany` |

## 2. Aggiungi la voce

```js
{
  id: 'nuovosito',                          // chiave di storage: results:nuovosito
  label: 'NuovoSito',                       // mostrato nel popup e nella mappa
  hostRe: /^www\.nuovosito\.(it|de)$/i,     // riconosce la scheda
  matches: ['https://www.nuovosito.it/*', 'https://www.nuovosito.de/*'], // identici al manifest
  baseUrl: 'https://www.nuovosito.it/',
  currency: 'EUR',                          // ripiego se il testo dello stipendio non ha simboli
  locale: 'it',
  cardIdPrefix: 'job-',                     // prefisso dell'id HTML della card, se c'è
  pageTotalSlack: 2,
  country: (host) => (host.endsWith('.de') ? 'DE' : 'IT'),   // paese di ripiego
  companyIdFromUrl: m1(/\/azienda\/(\d+)/),
  jobIdFromUrl: m1(/\/offerta\/(\d+)/),
  extractCompany: null,                     // o (doc) => ({ id, name, address, employees, industries, resultListUrl })
  selectors: mergeSelectors(BASE, {
    results: { card: ['li[data-testid="job-card"]'], title: ['[data-testid="job-title"]'] /* … */ },
    detail:  { description: ['[data-testid="job-description"]'] /* … */ }
  })
}
```

Override solo dei campi diversi dalla base; `[]` per gli elementi che il sito non ha.

## 3. Aggiorna il manifest

Ripeti gli stessi pattern di `matches` in **entrambi** gli elenchi di `extension/manifest.json`:

- `host_permissions`
- `content_scripts[0].matches`

`sites.test.js` fallisce se registro e manifest non coincidono.

## 4. Scrivi i test

1. Aggiungi i nomi delle pagine di esempio in `FIXTURES` (`test/fixtures.js`) e al `.gitignore`.
2. Crea `test/nuovosito.test.js` sul modello di `totaljobs.test.js` (paginazione via fetch) o di `indeed.test.js` / `workday.test.js` (lettura guidata). Verifica: numero di card, campi della prima card, ID, totale risultati, dettaglio, dati azienda, stipendio e valuta.
3. Se il sito usa `paging: 'fetch'`, aggiungi un caso in `paging.test.js`.
4. Aggiungi il file allo script `test` di `test/package.json`.
5. I blocchi che richiedono le pagine salvate devono **saltare** (`skip(...)`) se non le trovano, così la suite gira anche senza le pagine salvate.

## 5. Documenta

- README: riga nella tabella dei siti e sezione «cosa è verificato».
- Wiki: [Siti supportati](Siti-supportati.md) e, se serve, [Risoluzione dei problemi](Risoluzione-dei-problemi.md).
- Mappa: colore della fonte in `map.css` (variabile `--src-<id>` e regola `.lg-dot.src-<id>` della legenda).

## Ganci opzionali

Tutti hanno un default in `content.js`; servono solo ai siti che non seguono il flusso standard.

| Gancio | Firma / tipo | Uso |
| --- | --- | --- |
| `getRoot` | `(doc) → Document \| Element` | Dove stanno le card (iframe, shadow root). LinkedIn. |
| `paging` | `'fetch' \| 'dom' \| 'more'` | Strategia di lettura (vedi [Siti supportati](Siti-supportati.md#tre-modi-di-leggere-una-ricerca)). |
| `pageSize` | numero | Annunci per pagina con `paging: 'dom'`, per stimare le pagine totali (default 25). |
| `maxPages` | numero | Tetto di pagine o clic; abilita l'opzione *Senza limite di pagine*. |
| `resultsCap` | numero | Risultati massimi che il sito mostra per ricerca (LinkedIn ~1000); genera l'avviso finale. |
| `unlimitedWarn` | `string[]` | Avvisi aggiuntivi del popup per *Senza limite di pagine*. |
| `maxConcurrency` | numero | Limite di richieste in parallelo per il sito. |
| `pause` | `[min, max]` ms | Pausa casuale tra le richieste o le pagine. |
| `fixedCompany` | oggetto `companyInfo` | Azienda unica di un career site. |
| `fetchDetails` | `false` | Il dettaglio non è scaricabile: *Leggi anche i dettagli* non ha effetto. |
| `detectPageType` | `(doc, { url, cards() }) → 'results' \| 'detail' \| null` | Riconoscimento del tipo di pagina; `null` = logica standard. |
| `parseCard` | `(card) → {title, company, location, postedAt, badges, verified} \| null` | Campi letti dal sito stesso; i valori non vuoti vincono sui selettori. |
| `parseDetail` | `(doc, url) → dettaglio` | Parser del dettaglio alternativo. |
| `jobIdFromCard` | `(card) → string` | ID dalla card, prima di `id` e URL. |
| `totalResults` | `(root) → number \| null` | Numero di risultati se nessun `results.totalCount` lo trova. |
| `findCard` | `(doc, id) → Element` | Card di un annuncio nella pagina, per i badge. |
| `cleanTitle`, `canonicalUrl`, `splitLocation`, `countryFromLocation`, `isPlaceholder` | funzioni | Normalizzazioni specifiche del sito. |
| `note` | stringa | Nota del sito mostrata nel popup. |

## Un altro tenant Workday

Copia la voce `workday-leonardo` cambiando `id`, `label`, `hostRe`, `matches`, `baseUrl` e l'oggetto `fixedCompany` (nome, URL, indirizzo, città, paese, settori). I selettori `data-automation-id` sono comuni a Workday, ma verifica comunque su una pagina salvata del nuovo tenant.
