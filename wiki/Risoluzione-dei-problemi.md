# Risoluzione dei problemi

## Messaggi del popup

| Messaggio | Causa | Soluzione |
| --- | --- | --- |
| *La scheda attiva non è un sito supportato* | La scheda attiva non è su uno dei domini di [Siti supportati](Siti-supportati.md). | Passa alla scheda della ricerca. Per Indeed controlla il dominio (`it.indeed.com`, non `www.indeed.com`). |
| *Questa non è una pagina di risultati di ricerca* | Sei su un singolo annuncio, sulla home o la lista non è ancora caricata. | Apri una ricerca. Su LinkedIn: *Lavoro* → una ricerca, attendi la lista. |
| *La pagina non risponde* | Il content script non risponde (pagina aperta prima di un aggiornamento dell'estensione). | **F5** sulla scheda e riprova. |
| *Uno scraping è già in corso su questa scheda* | Un'estrazione non è ancora finita. | Aspetta o premi **Ferma**. |

## Avvisi gialli

| Avviso | Significato | Cosa fare |
| --- | --- | --- |
| *Nessuna card trovata (results.card)* | Il sito ha cambiato l'HTML della lista. | [Aggiornare i selettori](Aggiornare-i-selettori.md), campo `results.card`. |
| *Campo "…" mancante in N/M card* | Un selettore non trova più quel campo. | Se N = M, aggiorna il selettore indicato tra parentesi. Se N è piccolo, spesso è normale (annunci senza stipendio, ecc.). |
| *Contenitore lista non trovato* | `results.container` non trova la lista: si usa l'intero documento. | Le card «consigliate» potrebbero finire nei risultati: aggiorna il selettore. |
| *Pagina N: HTTP 403 / 429 / …* | Il sito ha rifiutato la richiesta. 429 e 503 sono già ritentati 3 volte. | Abbassa *Richieste in parallelo* e rilancia, magari con *Aggiungi ai risultati esistenti*. |
| *Pagina N: nessun annuncio (blocco anti-bot o HTML cambiato)* | La pagina scaricata non contiene card. | Apri quella pagina a mano: se c'è un captcha, risolvilo e riduci le richieste in parallelo. |
| *Totale pagine letto dal DOM (…) incoerente con … risultati* | Il numero di pagine dichiarato non torna con i risultati. | Nessuna: l'estensione usa il valore corretto. |
| *N card non ancora caricate (segnaposto) ignorate* | LinkedIn non ha disegnato alcune card. | Rilancia; se succede spesso, scorri la lista a mano prima di estrarre. |
| *Pagina N: la lista non è cambiata dopo "Avanti" (timeout)* | Lettura guidata: il clic non ha caricato la pagina successiva in 10 s. | Controlla la connessione; non usare la scheda durante l'estrazione. |
| *LinkedIn non mostra più «Avanti» dopo la pagina N* | Il conteggio dice che ci sono altri annunci, ma la paginazione non offre né «Avanti» né il numero della pagina dopo. | Apri a mano la pagina successiva e rilancia con *Aggiungi ai risultati esistenti*: si riparte da quella pagina. |
| *Lette N pagine: mi fermo (limite di sicurezza…)* | Raggiunto il tetto del sito. | Restringi i filtri o attiva *Senza limite di pagine*. |
| *La ricerca dichiara N risultati, ma LinkedIn ne mostra al massimo ~1000* | LinkedIn non pagina oltre ~1000 risultati. | Dividi la ricerca per filtri e unisci con *Aggiungi ai risultati esistenti*. |
| *Dettaglio … / Azienda …: errore* | Un dettaglio non è stato scaricato. | Gli altri dati sono salvati; rilancia con *Aggiungi* per completare. |

## Domande frequenti

**Il punteggio è basso anche per annunci adatti.**
Senza *Leggi anche i dettagli* le skill si cercano solo in titolo e anteprima. Attiva i dettagli, o controlla che le skill siano scritte come compaiono negli annunci (parola intera: `k8s` non trova «Kubernetes»).

**Il punteggio stipendio è sbagliato su TotalJobs.**
Nessuna conversione di valuta: il profilo deve essere nella valuta degli annunci. Le tariffe giornaliere sono annualizzate × 220 giorni.

**Main Business è vuoto quasi ovunque.**
Attiva *Dati aziende*. Anche così resta vuoto quando non c'è un indizio sicuro: è voluto. Vedi [Lista aziende](Lista-aziende.md).

**Un'azienda è nel posto sbagliato sulla mappa.**
La città non è in `cities.json` (punto al centro del paese, *posizione approssimata*) oppure è un omonimo. Aggiungi la città o un alias: [Mappa aziende](Mappa-aziende.md#aggiungere-una-città).

**L'XLSX mostra caratteri strani nei CSV.**
Apri il CSV con Excel con doppio clic: ha BOM UTF-8 e separatore `;`. In LibreOffice scegli UTF-8 e `;` all'importazione.

**Ho chiuso il popup durante l'estrazione.**
Nessun problema: l'estrazione continua nella scheda. Riapri il popup per vedere l'avanzamento. Non chiudere né ricaricare la **scheda** del sito.

**Lo spazio occupato cresce.**
*Pulisci cache* per il sito mostrato, o *Tutto*. Profilo e opzioni restano.

## Segnalare un problema

Apri una issue con sito e dominio, tipo di pagina, versione di Chrome e dell'estensione, cosa ti aspettavi, cosa è successo e il testo degli avvisi gialli. **Non allegare** pagine salvate, cookie, token o export con dati personali. Vedi [CONTRIBUTING.md](https://github.com/matteo-campana/job-scraper/blob/main/CONTRIBUTING.md).
