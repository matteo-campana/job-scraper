# Sviluppo e test

## Ambiente

| Strumento | Serve per |
| --- | --- |
| Chrome / Chromium | caricare e provare l'estensione |
| Node.js 18+ | test (`extension/test/`) e screenshot (`docs/tools/`) |
| `jsdom` | DOM simulato nei test (installato con `npm install`) |
| Playwright | solo per rigenerare gli screenshot |
| Python + `openpyxl` (facoltativo) | rilettura dell'XLSX generato nei test |

Non c'è build: si modifica `extension/`, si preme **↻** in `chrome://extensions` e **F5** sulla pagina.

## Eseguire i test

```bash
cd extension/test
npm install
npm test                                            # senza pagine salvate: i blocchi che le richiedono vengono saltati
SCRAPER_FIXTURES=/percorso/alle/pagine npm test     # con le pagine salvate
```

PowerShell: `$env:SCRAPER_FIXTURES="C:\percorso"; npm test`.

Un singolo file: `node linkedin.test.js`.

| File | Cosa verifica | Pagine salvate |
| --- | --- | --- |
| `sites.test.js` | registro dei siti, coerenza con `manifest.json`, migrazione dello storage | no |
| `background.test.js` | service worker: default, verifica dominio, iniezione, inoltro | no |
| `synthetic.test.js` | percorso StepStone su card sintetiche | no |
| `parse.test.js` | parser StepStone, lista aziende, Main Business, XLSX | sì (in parte) |
| `totaljobs.test.js` | parser TotalJobs, stipendi giornalieri, valuta | sì (in parte) |
| `linkedin.test.js` | dettaglio LinkedIn; lettura guidata, timeout, Ferma, tetto, *Senza limite*, stima delle pagine, unione coi risultati | sì (in parte) |
| `indeed.test.js` | parser Indeed, «Mostra più annunci» simulato | sì (in parte) |
| `workday.test.js` | parser Leonardo, «next» simulato | sì (in parte) |
| `paging.test.js` | pagine in parallelo, limite di concorrenza, ritentativi su 429, ordine, errori parziali (`fetch` simulato) | sì, una per sito |
| `popup.test.js` | popup: risultati per sito, Pulisci cache, Mappa, interruttori, foglio *Estrazioni* | no |
| `geo.test.js` | coordinate, alias, `cities.json`, unione tra siti, raggruppamento per città, geocodifica | no |

`map.js` non ha test automatici: va provato in Chrome.

### Stile dei test

- Solo `node:assert/strict` e `jsdom`: nessun framework.
- Ogni file stampa `✓ nome` per ogni caso e termina con codice ≠ 0 al primo errore.
- I moduli dell'estensione si importano con `require('../<file>.js')`: per questo devono restare puri o esportare i parser.
- Le opzioni `_timing` e `_pause` accorciano attese e pause nei test della lettura guidata; non usarle nel codice dell'estensione.

## Pagine di esempio

I test dei parser girano su pagine **reali** salvate dai siti. **Non vanno mai committate**: contengono chiavi pubbliche di terzi (analytics, Google…) che attivano il secret scanning di GitHub, oltre a cookie, ID utente e dati personali. Il `.gitignore` esclude i nomi attesi e la cartella `example/`.

Ricerca, nell'ordine: `SCRAPER_FIXTURES`, `STEPSTONE_FIXTURES` (compatibilità), radice del repository, `example/`.

| Sito | Ricerca | Dettaglio |
| --- | --- | --- |
| StepStone | `stepston-result-page.html` | `stepstone-job-detail-page.html` |
| TotalJobs | `totaljobs-result-page.html` | `totaljobs-job-detail-page.html` |
| LinkedIn | `linkedin-page.html`, `linkedin-result-frame.html` (facoltativa), `linkedin-search-results.html` (facoltativa) | `linkedin-job-detail-page.html` |
| Indeed | `indeed-result.html` | `indeed-job-detail.html` |
| Leonardo | `workday-leonardo.html` | `workday-leonardo-job-detail.html` |

Salvataggio: *Salva pagina con nome… → Pagina web, solo HTML*, oppure in console `copy(document.documentElement.outerHTML)` e incolla in un file.

LinkedIn, interfaccia `/jobs/search/` (la lista è in un iframe che il salvataggio non include):

```js
copy(document.querySelector('iframe[data-testid="interop-iframe"]').contentDocument.documentElement.outerHTML)
```

→ `example/linkedin-result-frame.html`. Interfaccia `/jobs/search-results/`: `copy(document.documentElement.outerHTML)` → `example/linkedin-search-results.html`.

Dopo aver aggiornato `selectors.js` o `sites.js`, salva una nuova pagina e adatta i valori attesi nel test del sito.

## Controlli prima di una pull request

```bash
cd extension
for f in *.js test/*.js; do node --check "$f" || exit 1; done
cd test && npm test
```

Poi carica l'estensione in Chrome, verifica che `chrome://extensions` non mostri errori e prova un'estrazione reale sul sito toccato. Elenco completo in [CONTRIBUTING.md](https://github.com/matteo-campana/job-scraper/blob/main/CONTRIBUTING.md).

## Screenshot della documentazione

Le immagini in `docs/screenshots/` si rigenerano con Playwright: `docs/tools/screenshots.js` apre `popup.html` e `map.html` con `chrome.*` simulato e **dati dimostrativi** (aziende inventate), senza rete. Lo sfondo della mappa è disegnato in locale dai confini di [world-atlas](https://github.com/topojson/world-atlas) al posto delle tessere Esri.

```bash
cd docs/tools
npm install
npm run screenshots          # CHROMIUM_PATH=/percorso/chrome npm run screenshots se Playwright non ha un browser
```

Dopo una modifica all'interfaccia rigenera le immagini e controllale prima del commit. Non usare mai dati reali negli screenshot.

## Rilascio

1. Aggiorna `version` in `extension/manifest.json` (versionamento semantico: minore per nuove funzioni o siti, patch per correzioni di selettori).
2. Aggiorna README e wiki se cambia il comportamento visibile.
3. Pacchetti generati in locale (zip o crx) vanno in `dist/`, esclusa dal `.gitignore`.
4. **La chiave privata di firma (`.pem`) non va mai nel repository**: chi la possiede può pubblicare aggiornamenti con lo stesso ID dell'estensione.

## Pubblicare questa wiki

Le pagine sono versionate in `wiki/` e si modificano con una pull request come il resto del codice. **La pubblicazione è automatica**: a ogni push su `main` che tocca `wiki/`, il workflow `.github/workflows/wiki.yml` copia le pagine sulla wiki di GitHub. Si può anche lanciare a mano dalla scheda *Actions* → *Pubblica la wiki* → *Run workflow*.

Non modificare le pagine dall'interfaccia web della wiki: la pubblicazione successiva le sovrascrive.

Lo stesso script si può usare in locale, con le proprie credenziali GitHub:

```bash
docs/tools/publish-wiki.sh            # clona la wiki, copia wiki/*.md, fa commit e push
```
