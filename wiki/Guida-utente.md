# Guida utente

Il popup ha due schede: **Annunci** (estrazione, risultati, export) e **Profilo** (i criteri del punteggio). Accanto al titolo un'etichetta indica il sito della scheda attiva.

## 1. Compila il profilo

Scheda **Profilo**:

| Campo | Esempio | Note |
| --- | --- | --- |
| Competenze | `terraform, kubernetes, azure` | Separate da virgola. Ognuna è cercata come parola intera in titolo, anteprima, descrizione e requisiti (`c++`, `c#`, `.net` sono gestiti). |
| Anni di esperienza | `5` | Confrontati con «N Jahre / years / ans» nei requisiti: conta solo con *Leggi anche i dettagli*. |
| Posizione desiderata | `Platform Engineer` | Confrontata con il titolo dell'annuncio. |
| Stipendio min / max | `60000` / `90000` | Importo annuo, **senza conversione di valuta**: per annunci in £ inserisci importi in £. |
| Località preferite | `Berlin, München` | Separate da virgola; confronto per sottostringa sul luogo dell'annuncio. |
| Remoto | ☑ | Premia gli annunci con home office / remote / télétravail / thuiswerk. |

Premi **Salva profilo**. I campi vuoti **non penalizzano**: escono dal calcolo. Se cambi il profilo dopo un'estrazione, i punteggi vengono **ricalcolati subito** senza rifare lo scraping. Dettagli in [Punteggio di affinità](Punteggio-di-affinita.md).

## 2. Apri una ricerca sul sito

Fai una ricerca normale e imposta i filtri che ti servono (parola chiave, luogo, data, stipendio…). L'estensione parte **dall'URL e dalla lista della scheda attiva**, quindi i filtri restano quelli che hai scelto. Deve essere una **pagina di risultati**, non un singolo annuncio né la home.

## 3. Scegli le opzioni ed estrai

Scheda **Annunci**:

| Opzione | Default | Effetto |
| --- | --- | --- |
| **Richieste in parallelo** | 50 (1–50) | Quante pagine, dettagli o schede azienda si scaricano insieme. Se compaiono errori 429/503 o pagine non lette, abbassalo. |
| **Leggi anche i dettagli** | spento | Scarica ogni annuncio: contratto, modalità di lavoro, descrizione, requisiti, benefit, anni di esperienza. Molto più lento (≈ 1–2 s per annuncio). Su Leonardo non ha effetto. |
| **Dati aziende** | acceso | Scarica **un solo** annuncio per azienda per ricavarne settore, sede, paese e indirizzo. Serve a *Main Business* e alla mappa. |
| **Evidenzia l'affinità nella pagina** | acceso | Aggiunge un badge colorato alle card: verde ≥ 70, giallo 40–69, grigio < 40. |
| **Aggiungi ai risultati esistenti** | spento | Somma l'estrazione a quelle già salvate per il sito, senza doppioni (vedi sotto). |
| **Senza limite di pagine** | spento | Solo LinkedIn, Indeed e Leonardo: supera il tetto di sicurezza del sito (resta un tetto tecnico di 200). Mostra un avviso sui rischi. |

Premi **Estrai annunci**. La barra di avanzamento mostra pagine, dettagli e aziende. **Puoi chiudere il popup**: il lavoro continua nella scheda e il risultato viene salvato. **Ferma** interrompe mantenendo quanto già raccolto.

Sui siti a **lettura guidata** (LinkedIn, Indeed, Leonardo) l'estensione scorre e clicca nella pagina come faresti tu: **tieni la scheda aperta sulla ricerca** e non navigare altrove finché non ha finito.

### Unire più ricerche

Con **Aggiungi ai risultati esistenti** attivo:

- gli annunci con lo stesso ID si contano una volta e prendono i dati nuovi, conservando quelli già letti (dettaglio, dati azienda): non si riscaricano;
- gli annunci non ritrovati nella nuova ricerca restano;
- il riepilogo dice da quante estrazioni vengono i risultati e quanti annunci nuovi ha portato l'ultima;
- l'XLSX ha un terzo foglio, **Estrazioni**, con data, ricerca, link, risultati dichiarati, pagine, annunci letti e nuovi.

Serve per dividere una ricerca troppo ampia (es. LinkedIn oltre ~1000 risultati) in più ricerche con filtri diversi, o per unire parole chiave diverse.

## 4. Leggi i risultati

- La tabella è ordinata per **affinità decrescente**; il titolo apre l'annuncio in una nuova scheda.
- Le viste **Annunci** / **Aziende** alternano le due liste (vedi [Lista aziende](Lista-aziende.md)).
- Gli **avvisi gialli** sono quelli dell'ultima estrazione: campi mancanti, pagine non lette, limiti raggiunti. Vedi [Risoluzione dei problemi](Risoluzione-dei-problemi.md).
- **Evidenzia in pagina / Rimuovi** mostra o toglie i badge sulla scheda corrente.

I risultati sono salvati **per sito**: estrarre su TotalJobs non cancella quelli di StepStone. Il popup mostra quelli del sito della scheda attiva, o dell'ultimo usato.

## 5. Esporta

| Formato | Contenuto |
| --- | --- |
| **XLSX** | Fogli **Aziende** e **Annunci** (intestazione in grassetto, riga bloccata, filtro automatico, link cliccabili); **Estrazioni** se i risultati sono uniti. Scritto da `xlsx.js`, senza librerie. |
| **CSV annunci** / **CSV aziende** | Separatore `;` e BOM UTF-8: si aprono correttamente con Excel in italiano o tedesco. |
| **JSON** | Tutto: annunci, aziende, metadati (vedi [Modello dati](Modello-dati.md)). |

Ogni annuncio ha la colonna *Valuta*. Nessuna conversione tra valute.

## 6. Mappa

Il pulsante **Mappa** apre `map.html` in una nuova scheda con le aziende di **tutti** i siti estratti. Vedi [Mappa aziende](Mappa-aziende.md).

## 7. Pulisci cache

**Pulisci cache** elimina annunci, aziende e stato salvati per il **sito mostrato** (accanto è indicato lo spazio occupato); **Tutto** svuota quelli di tutti i siti. **Profilo, opzioni e cache degli indirizzi della mappa non vengono toccati.** Chiede conferma ed è disattivato durante uno scraping.
