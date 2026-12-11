# Siti supportati

Il sito è riconosciuto dall'host della scheda attiva (`SSSites.forHost` in `extension/sites.js`). Ogni sito ha la sua voce nel registro `SITES`; i domini sono ripetuti in `manifest.json`.

| Sito | ID | Domini | Valuta | Come legge la ricerca | Tetto |
| --- | --- | --- | --- | --- | --- |
| **StepStone** | `stepstone` | `www.stepstone.de`, `.at`, `.be`, `.nl`, `.fr` | EUR | **fetch** delle pagine `?page=N` in parallelo | 200 pagine |
| **TotalJobs** | `totaljobs` | `www.totaljobs.com` | GBP | **fetch** delle pagine `?page=N` in parallelo | 200 pagine |
| **LinkedIn** | `linkedin` | `www.linkedin.com` | dal testo | **guidata**: scorre la lista e clicca «Avanti» | 40 pagine (~1000 risultati) |
| **Indeed** | `indeed` | `it`, `de`, `fr`, `es`, `nl`, `at`, `ch`, `be`, `uk` `.indeed.com` | dal testo | **guidata**: clicca «Mostra più annunci» finché sparisce | 40 clic |
| **Leonardo (Workday)** | `workday-leonardo` | `leonardocompany.wd3.myworkdayjobs.com` | EUR | **guidata**: clicca «next» pagina per pagina | 60 pagine |

Il tetto dei siti a lettura guidata si toglie con **Senza limite di pagine** (resta il tetto tecnico di 200, `UNLIMITED_PAGES`).

## Tre modi di leggere una ricerca

Il campo `paging` della voce del sito sceglie la strategia in `content.js`:

| `paging` | Funzione | Come funziona |
| --- | --- | --- |
| `'fetch'` (default) | `scrapeSearch` | Legge la pagina aperta dal DOM, ricava il numero di pagine, scarica le altre con `fetch` (cookie inclusi) e le analizza con `DOMParser`, fino a 50 in parallelo. Se il totale non è noto, procede a ondate finché una pagina torna vuota. |
| `'dom'` | `scrapeByDriving` | Non scarica pagine: scorre la lista finché le card sono piene, le legge, clicca «Avanti», aspetta che la prima card cambi (timeout 10 s) e ripete. Parte dalla pagina aperta e va solo avanti. Pause di 1,5–3,5 s tra le pagine. |
| `'more'` | `scrapeByLoadMore` | Un solo elenco che cresce: preme il pulsante «mostra altri» finché sparisce o la lista smette di crescere, poi legge tutte le card insieme. |

In tutti e tre i casi la fase finale (`finishScrape`) è la stessa: dedup per ID, unione opzionale coi risultati salvati, dettagli e dati aziende via `fetch`, punteggio, salvataggio.

---

## StepStone

- **Card**: `article[data-at="job-item"]` nella lista principale; le card dei caroselli «consigliati» sono escluse con `results.excludeAncestor` (25 annunci reali per pagina).
- **Stipendio in lista**: non ha un `data-at`; è riconosciuto come `<span>` foglia contenente `€` (`extractCardSalary`). Spesso è una **stima** di StepStone («geschätzt für Vollzeit»).
- **Totale pagine**: letto da fonti ristrette (`[role="status"]` «Page 1 of 52», `aria-label` dei link, `?page=N` più alto) e controllato contro il numero di risultati (`sanePageTotal`).
- **Dettaglio**: JSON-LD `JobPosting`, con ripiego sugli attributi `data-at="metadata-*"` / `section-text-*`. Il tipo di contratto è solo nel dettaglio.
- **Scheda azienda**: `window.__PRELOADED_STATE__.JobAdContent.companyPassportData` (ID, nome, indirizzo, dipendenti, settori), letta da `extractCompanyPassport`; ripiego sul JSON-LD (`hiringOrganization`).
- **ID**: annuncio da `--<id>-inline` nell'URL; azienda da `/cmp/<lang>/<nome>-<id>/`.

## TotalJobs

- Stesso design system di StepStone (`data-at`), con alcune differenze in `sites.js`: stipendio in `job-item-salary-info`, nessun badge né campo remoto in lista, descrizione in `section-text-jobDescription-content`.
- **Stipendi**: spesso tariffe giornaliere («£700 per day»), **annualizzate × 220** giorni per il punteggio. Testi come «Competitive» non danno un range.
- **Azienda**: ID da `?cmpId=`; settori, dipendenti e indirizzo dallo stato Redux della pagina di dettaglio (`reduxPreloadedState`, funzione `totaljobsCompany`).

## LinkedIn

> **Rischio account.** Sei autenticato col tuo profilo e i termini di LinkedIn vietano l'estrazione automatica. L'account potrebbe essere limitato: usalo con moderazione, su ricerche piccole, a tuo rischio.

- **Dove**: *Lavoro* → una ricerca (`/jobs/search/` o `/jobs/search-results/`). Attendi che compaia la lista, poi estrai.
- **Due interfacce**:
  - `/jobs/search/` (ember): la lista sta in un iframe della stessa origine (`iframe[data-testid="interop-iframe"]`), che l'estensione legge da sola (`getRoot`). Verificata su pagine salvate reali.
  - `/jobs/search-results/` (SDUI, dicembre 2026): lista nel documento principale, classi CSS offuscate, card **senza link**. Appigli usati: `componentkey="job-card-component-ref-<id>"` (l'URL diventa `/jobs/view/<id>/`), i `<p>` della card in ordine (titolo, azienda, luogo, data), i `data-testid` della paginazione e il testo «N risultati». Verificata **solo su una lista sintetica**.
- **Card segnaposto**: LinkedIn disegna una card solo quando è visibile. L'estensione scorre finché sono piene; quelle rimaste vuote sono ignorate con un avviso (`isPlaceholder`).
- **Pagine totali**: stimate e aggiornate a ogni pagina dal conteggio dei risultati (max ~1000) e dai pulsanti numerati; il popup mostra «Pagina 5 di ~40 · 118 annunci su ~1.000». Se la stima viene superata, la barra diventa indeterminata.
- **Oltre ~1000 risultati** LinkedIn smette di paginare: restringi i filtri ed estrai una parte alla volta con *Aggiungi ai risultati esistenti*. Un avviso lo ricorda a fine estrazione.
- **«Avanti»**: si usa solo quello della paginazione, mai gli altri pulsanti «Avanti» del pannello di dettaglio.
- **Badge**: «Visualizzata», «Candidatura semplice», «Tra i primi candidati», «Promossa». Le card «Visualizzata» non mostrano la data: arriva dal dettaglio con *Leggi anche i dettagli*.
- **Dettaglio e azienda**: `/jobs/view/<id>/` → descrizione, contratto, modalità, settore e dimensione dell'azienda, link al profilo aziendale (usato anche nella colonna *LinkedIn*). Il paese viene dall'ultima parte del luogo («Roma, Lazio, Italia» → *Italia*).

## Indeed

- **Elenco completo**: la ricerca mostra solo una parte degli annunci; il resto compare premendo `button[data-cy="show-more"]`. L'estensione lo preme finché sparisce, la lista non cresce più (10 s) o dopo 40 clic. Verificato solo con un test simulato.
- **Verificati su pagine salvate** (`it.indeed.com`): card (`div.cardOutline`, `data-jk`, `data-testid` `company-name` / `text-location`, stipendio in `.salary-snippet-container`) e dettaglio (JSON-LD `JobPosting` + stato `preloadedVJData`).
- **Limiti**: nessun settore né numero di dipendenti dell'azienda; testi di date e stipendi verificati solo in italiano. Indeed può rispondere 403 o captcha alle richieste parallele: compaiono negli avvisi e **non vengono aggirati**.

## Leonardo (Workday)

- **Career site aziendale**: l'azienda è sempre Leonardo (`fixedCompany`, con sede e settore fissi), perché le card non riportano il nome.
- **Card**: `<li>` di `section[data-automation-id="jobResults"] > ul` con `jobTitle`, `locations`, `postedOn`. Appigli `data-automation-id`, mai le classi `css-xxxx`.
- **ID** = codice requisizione dall'URL (es. `R0032358`). «IT - Roma - Via Tiburtina» diventa «Roma»; all'estero «Varsavia, PL».
- **Paginazione**: app a pagina singola, 20 annunci a pagina (`pageSize`). L'ultima pagina è stimata da «OFFERTE DI LAVORO TROVATE: N» / 20.
- **Dettaglio**: Workday disegna la pagina nel browser, quindi `fetch` non trova il testo (`fetchDetails: false`): *Leggi anche i dettagli* non ha effetto.
- **Altri tenant Workday**: copia la voce `workday-leonardo` con un altro host e un altro `fixedCompany`. Vedi [Aggiungere un sito](Aggiungere-un-sito.md).

## Stato della verifica

| Sito | Lista | Dettaglio | Paginazione |
| --- | --- | --- | --- |
| StepStone | pagina salvata | pagina salvata | test con `fetch` simulato |
| TotalJobs | pagina salvata | pagina salvata | test con `fetch` simulato |
| LinkedIn `/jobs/search/` | pagina salvata (iframe) | pagina salvata | lista sintetica |
| LinkedIn `/jobs/search-results/` | lista sintetica | pagina salvata | lista sintetica |
| Indeed | pagina salvata | pagina salvata | test simulato |
| Leonardo | pagina salvata | pagina salvata | test simulato |

Se un sito cambia l'HTML, vedi [Aggiornare i selettori](Aggiornare-i-selettori.md).
