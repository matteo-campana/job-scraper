# Modello dati

Tutto è salvato in `chrome.storage.local`, solo nel browser dell'utente. Le chiavi per sito sono generate da `SSSites.resultsKey(site)` e `SSSites.stateKey(site)`.

## Chiavi di storage

| Chiave | Scritta da | Contenuto | Cancellata da *Pulisci cache* |
| --- | --- | --- | --- |
| `profile` | popup, background (default) | profilo dell'utente | no |
| `options` | popup, background (default) | opzioni di estrazione | no |
| `lastSiteId` | popup | ultimo sito mostrato | no |
| `results:<sito>` | content script, popup (ricalcolo) | risultati dell'ultima estrazione o delle estrazioni unite | sì |
| `scrapeState:<sito>` | content script | stato dell'estrazione in corso o finita | sì |
| `geocache` | mappa | indirizzo → `[lat, lon]` o `null` | no |
| `mapOptions` | mappa | `{ exact }` (Indirizzi esatti) | no |

`<sito>` è l'`id` della voce in `sites.js`: `stepstone`, `totaljobs`, `linkedin`, `indeed`, `workday-leonardo`.

## `profile`

```json
{ "skills": "terraform, kubernetes", "years": "5", "position": "Platform Engineer",
  "salaryMin": "60000", "salaryMax": "90000", "locations": "Berlin, München", "remote": true }
```

Tutti stringhe tranne `remote`. Un campo vuoto esclude il criterio dal punteggio.

## `options`

```json
{ "concurrency": 50, "enrich": false, "companyDetails": true, "highlight": true, "unlimited": false, "append": false }
```

## `scrapeState:<sito>`

```json
{ "status": "running", "text": "Pagina 5 di ~40 · 118 annunci su ~1.000…", "done": 5, "total": 40, "updatedAt": 1765450000000 }
```

`status`: `running` | `done` | `error`. Con `total: null` la barra è indeterminata.

## `results:<sito>`

```json
{
  "jobs": [ /* annunci, ordinati per punteggio decrescente */ ],
  "companies": [ /* righe aziende, ordinate per nome */ ],
  "meta": {
    "siteId": "stepstone", "siteLabel": "StepStone",
    "pageUrl": "https://www.stepstone.de/jobs/devops?page=1",
    "searchTitle": "DevOps Jobs", "scrapedAt": "2026-12-11T09:30:00.000Z",
    "totalResults": 1234, "pagesScraped": [1, 50], "pagesFailed": [],
    "cancelled": false, "read": 1230, "added": 1230,
    "merged": false, "searches": [ /* una voce per estrazione, max 100 */ ],
    "warnings": []
  }
}
```

`meta.searches` è lo storico delle estrazioni unite con *Aggiungi ai risultati esistenti* (ognuna con `pageUrl`, `searchTitle`, `scrapedAt`, `totalResults`, `pagesScraped`, `pagesFailed`, `cancelled`, `read`, `added`) e alimenta il foglio *Estrazioni* dell'XLSX.

## Annuncio (`jobs[]`)

| Campo | Da | Note |
| --- | --- | --- |
| `id` | card / URL | ID dell'annuncio sul sito; chiave di dedup (altrimenti `url`) |
| `title`, `company`, `location`, `url` | card | |
| `companyUrl`, `companyId` | card | profilo aziendale sul sito |
| `remote` | card | testo «Home-Office», «Remote»… |
| `salary`, `currency` | card o dettaglio | testo originale; valuta ISO (`EUR`, `GBP`…) |
| `snippet` | card | anteprima |
| `postedAt` | card o dettaglio | data ISO o testo relativo |
| `isNew`, `badges[]`, `verified` | card | etichette del sito |
| `contractType`, `workType`, `employmentType` | dettaglio | solo con *Leggi anche i dettagli* |
| `description`, `requirements`, `benefits` | dettaglio | solo con *Leggi anche i dettagli* |
| `companyInfo` | dettaglio | vedi sotto; con *Dati aziende* o *Leggi anche i dettagli* |
| `match` | `computeMatch` | `{ score, matchedSkills[], missingSkills[], parts }` |

`match.parts` contiene `{ w, s }` (peso e valore 0–1) per ogni criterio applicato.

### `companyInfo`

```json
{ "id": "12345", "name": "Beispiel GmbH", "url": "https://www.stepstone.de/cmp/de/beispiel-gmbh-12345/jobs",
  "address": "Am Sandtorkai 12, 20457 Hamburg", "city": "Hamburg", "country": "DE",
  "employees": "1.001-5.000", "industries": ["Versicherungen"], "industriesFromCompany": true }
```

`industriesFromCompany` distingue i settori dichiarati dall'azienda (usati per *Main Business*) da quello dell'annuncio (solo descrittivo).

## Azienda (`companies[]`)

| Campo | Colonna export |
| --- | --- |
| `name` | Azienda |
| `url` | Link Azienda |
| `linkedin` | LinkedIn |
| `business` | Main Business |
| `businessDesc` | Main Business - Descrizione |
| `country`, `city` | Country, City |
| `jobs`, `maxScore` | N. annunci, Affinità max |
| `address`, `employees`, `companyId` | (solo JSON e mappa) |

Le colonne dell'export sono definite in `COMPANY_COLUMNS` (`companies.js`).

## Migrazioni

Le prime versioni salvavano un solo slot (`lastResults`, `scrapeState`). `SSSites.migrateFlatKeys` li sposta nelle chiavi per sito e cancella i vecchi; è idempotente e viene chiamata all'installazione, all'apertura del popup e della mappa.

Se cambi la forma dei dati salvati, aggiungi una migrazione dello stesso tipo e un test in `sites.test.js`: chi aggiorna l'estensione ha già dei risultati salvati.
