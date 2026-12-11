# Privacy e uso responsabile

## Dove stanno i dati

- Profilo, opzioni, risultati e cache della mappa sono in `chrome.storage.local`: **solo nel tuo browser**. Nessun server del progetto, nessuna telemetria.
- Le richieste ai siti partono dalla scheda, con la **tua** sessione e i tuoi cookie, come se navigassi tu.
- Gli export (XLSX, CSV, JSON) sono file sul tuo computer.

## Richieste verso terzi

| Destinazione | Quando | Cosa riceve |
| --- | --- | --- |
| I siti supportati | durante un'estrazione | le stesse richieste di una navigazione normale (pagine di ricerca e di dettaglio) |
| `server.arcgisonline.com` | aprendo la **Mappa** | area visualizzata e indirizzo IP, per le tessere dello sfondo |
| `nominatim.openstreetmap.org` | solo con **Indirizzi esatti** attivo nella mappa | indirizzo della sede di un'azienda (dato pubblico) e indirizzo IP, una richiesta ogni 1,1 s |

Profilo, annunci e punteggi non vengono mai inviati a nessuno.

## Uso responsabile

Lo strumento è pensato per **uso personale nella ricerca di lavoro**, non per raccolta massiva o rivendita dei dati.

- Verifica che l'uso sia coerente con i **termini di servizio** di ogni sito. Quelli di **LinkedIn vietano l'estrazione automatica**: l'account può essere limitato.
- Non alzare in modo aggressivo le richieste in parallelo; se compaiono 429 o captcha, abbassale.
- L'estensione **non aggira** captcha, blocchi anti-bot né autenticazione: un rifiuto diventa un avviso.

Limiti integrati:

- ritentativi solo su 429 e 503, al massimo 3, rispettando `Retry-After`;
- pause casuali tra le richieste (150–400 ms; 1,5–3,5 s sui siti a lettura guidata);
- tetti di pagine per sito e un tetto tecnico di 200 pagine;
- un solo dettaglio per azienda con *Dati aziende*;
- Nominatim a una richiesta al secondo, con cache permanente.

Le pull request che aumentano il carico sui siti, aggirano protezioni o raccolgono dati in modo massivo non sono accettate (vedi [CONTRIBUTING.md](https://github.com/matteo-campana/job-scraper/blob/main/CONTRIBUTING.md)).

## Licenza

[GNU AGPL v3 o successiva](https://github.com/matteo-campana/job-scraper/blob/main/LICENSE). Se modifichi l'estensione e la distribuisci, o la rendi disponibile in rete, devi pubblicare il sorgente della tua versione con la stessa licenza.

StepStone, TotalJobs, LinkedIn, Indeed e Leonardo sono marchi dei rispettivi titolari; il progetto è indipendente e non è affiliato né approvato da loro.
