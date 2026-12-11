# Installazione

L'estensione non è pubblicata sul Chrome Web Store: si carica in **modalità sviluppatore** dalla cartella `extension/` del repository. Funziona su Chrome e sui browser basati su Chromium (Edge, Brave, Opera…).

## Requisiti

- Chrome (o Chromium) recente, con supporto a Manifest V3.
- Una copia del repository: `git clone https://github.com/matteo-campana/job-scraper.git` oppure lo ZIP scaricato da GitHub.

Non serve Node.js né alcuna build: i file in `extension/` sono già quelli che Chrome esegue.

## Caricare l'estensione

1. Apri `chrome://extensions`.
2. Attiva **Modalità sviluppatore** (interruttore in alto a destra).
3. Clicca **Carica estensione non pacchettizzata**.
4. Seleziona la cartella **`extension/`** (quella che contiene `manifest.json`), non la radice del repository.
5. (Consigliato) Dal menu a forma di puzzle nella barra di Chrome, **fissa** l'estensione.

Al primo avvio il service worker (`background.js`) crea un profilo vuoto e le opzioni di default in `chrome.storage.local`.

## Aggiornare

Dopo un `git pull` o una modifica al codice:

1. In `chrome://extensions` premi **↻** sulla scheda dell'estensione.
2. **Ricarica** (F5) le schede dei siti già aperte: il content script vecchio resta in memoria finché la pagina non viene ricaricata.

Profilo, opzioni e risultati salvati restano. Se una nuova versione cambia la forma dei dati, la migrazione avviene da sola all'apertura del popup (vedi [Modello dati](Modello-dati.md#migrazioni)).

## Permessi richiesti

| Permesso | Perché |
| --- | --- |
| `storage` | Salvare profilo, opzioni, risultati e cache della mappa in `chrome.storage.local`. |
| `activeTab`, `scripting` | Iniettare il content script in una scheda aperta prima dell'installazione. |
| `host_permissions` sui soli domini supportati | Leggere le pagine di ricerca e scaricare con `fetch` le pagine successive e di dettaglio, con i tuoi cookie. |

L'elenco completo dei domini è in [Siti supportati](Siti-supportati.md).

## Disinstallare

`chrome://extensions` → **Rimuovi**. Chrome cancella anche tutto ciò che l'estensione aveva salvato in `chrome.storage.local`.

Prossimo passo: [Guida utente](Guida-utente.md).
