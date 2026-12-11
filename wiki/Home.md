# Job Scraper & Matcher — Wiki

Estensione Chrome (Manifest V3) che legge gli annunci di una pagina di ricerca **StepStone, TotalJobs, LinkedIn, Indeed o del career site Leonardo (Workday)**, li confronta con il tuo profilo e assegna a ciascuno un **punteggio di affinità da 0 a 100**. Dagli stessi risultati ricava la **lista delle aziende**, la mostra su una **mappa** ed esporta tutto in **XLSX**, CSV e JSON.

Tutto gira **nel tuo browser**, con la tua sessione: nessun server, nessun account, nessuna build.

![Popup, scheda Annunci](https://raw.githubusercontent.com/matteo-campana/job-scraper/main/docs/screenshots/popup-annunci.png)

## Da dove iniziare

| Se vuoi… | Leggi |
| --- | --- |
| installare l'estensione e fare la prima estrazione | [Installazione](Installazione.md) → [Guida utente](Guida-utente.md) |
| capire come funziona un sito specifico (LinkedIn, Indeed, Workday…) | [Siti supportati](Siti-supportati.md) |
| capire perché un annuncio ha quel punteggio | [Punteggio di affinità](Punteggio-di-affinita.md) |
| capire le colonne della lista aziende e *Main Business* | [Lista aziende](Lista-aziende.md) |
| usare la mappa e gli indirizzi esatti | [Mappa aziende](Mappa-aziende.md) |
| risolvere un errore o un avviso giallo | [Risoluzione dei problemi](Risoluzione-dei-problemi.md) |
| sapere quali dati escono dal browser | [Privacy e uso responsabile](Privacy-e-uso-responsabile.md) |

## Per chi sviluppa

| Argomento | Pagina |
| --- | --- |
| Componenti, messaggi e flusso di un'estrazione | [Architettura](Architettura.md) |
| Chiavi di storage, forma di annunci, aziende e risultati | [Modello dati](Modello-dati.md) |
| Un sito ha cambiato l'HTML | [Aggiornare i selettori](Aggiornare-i-selettori.md) |
| Supportare un nuovo sito o un altro tenant Workday | [Aggiungere un sito](Aggiungere-un-sito.md) |
| Test, pagine di esempio, screenshot, rilascio | [Sviluppo e test](Sviluppo-e-test.md) |
| Regole per le pull request | [CONTRIBUTING.md](https://github.com/matteo-campana/job-scraper/blob/main/CONTRIBUTING.md) |

## In breve

- **Versione corrente**: 1.5.0 (`extension/manifest.json`).
- **Licenza**: [GNU AGPL v3 o successiva](https://github.com/matteo-campana/job-scraper/blob/main/LICENSE).
- **Dipendenze a runtime**: nessuna, a parte Leaflet 1.9.4 incluso in `extension/vendor/leaflet/` per la mappa.
- **Dipendenze di sviluppo**: Node.js e `jsdom` per i test; Playwright solo per rigenerare gli screenshot.

> StepStone, TotalJobs, LinkedIn, Indeed e Leonardo sono marchi dei rispettivi titolari. Il progetto è indipendente e non è affiliato né approvato da loro.
