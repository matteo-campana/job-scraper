# Mappa aziende

Il pulsante **Mappa** del popup apre `map.html` in una nuova scheda. Mostra le aziende di **tutti** i siti estratti sulla città della sede, con Leaflet (incluso in `extension/vendor/leaflet/`).

![Mappa aziende](https://raw.githubusercontent.com/matteo-campana/job-scraper/main/docs/screenshots/mappa.png)

## Lettura

- **Da lontano (zoom < 11)**: una **bolla per città**. Il numero è il totale degli **annunci** della città e la dimensione cresce con esso. Al passaggio del mouse: città, aziende, annunci e le aziende con più annunci. Un clic avvicina la mappa alla città. Una città con una sola azienda resta un punto.
- **Da vicino**: un **punto per azienda**, colorato per fonte (StepStone, TotalJobs, LinkedIn…). Al passaggio: riepilogo dell'azienda e totali della sua città. Al clic: la scheda con sede, settore, annunci e link.
- **Filtri** nella barra in alto: paese, settore, fonte, ricerca per nome. Bolle e contatori seguono i filtri.
- **Contatori**: aziende mostrate, annunci, città e, se ce ne sono, *N senza posizione*.
- **Aggiornamento live**: una nuova estrazione in un'altra scheda aggiorna la mappa senza spostare la vista.

![Scheda di un'azienda](https://raw.githubusercontent.com/matteo-campana/job-scraper/main/docs/screenshots/mappa-scheda.png)

## Stessa azienda su più siti

Le aziende sono unite **per nome** tra i siti (`mergeSites` in `geo.js`): la stessa azienda trovata su StepStone e LinkedIn è un solo punto, con entrambe le fonti e gli annunci sommati.

## Coordinate senza rete

Di default **nessuna geocodifica in rete**: la città si cerca in `extension/cities.json`, una tabella locale di ≈ 1.370 città europee più i centroidi dei paesi.

1. Il nome viene normalizzato (`normKey`): minuscolo, senza accenti, `ß` → `ss`, `ø` → `o`, `æ` → `ae`, `ł` → `l`, `đ`/`ð` → `d`, `þ` → `th`, `ħ` → `h`, `ı` → `i`.
2. Si prova la città, poi le varianti (senza «bei …», senza parti tra parentesi), poi gli **alias** (`ALIASES` in `geo.js`: «Munich» → «munchen», «Varsavia» → «warszawa», «Area metropolitana di Londra» → «london»…).
3. Città non trovata → **centro del paese**, segnata come *posizione approssimata*. La sua bolla è grigia, tratteggiata e spostata di lato, per non coprire la città vera (Italia ≈ Roma).
4. Paese sconosciuto → l'azienda non viene disegnata e finisce nel contatore *senza posizione*.

Più aziende nello stesso punto si dispongono su una piccola spirale, così restano cliccabili.

**Scelte deliberate**: i nomi ambigui tra paesi europei («Baden», «Cham», «Marburg») sono esclusi; «Monaco» è Monaco di Baviera a meno che il paese sia il Principato; i nomi in alfabeto greco o cirillico non sono riconosciuti.

### Aggiungere una città

1. Aggiungi la voce in `cities.json` con chiave **già normalizzata** (minuscolo, senza accenti) e coordinate `[lat, lon]`.
2. Per un nome alternativo di una città già presente, aggiungi un alias in `ALIASES` (`geo.js`), non una seconda voce.
3. Aggiungi un caso in `test/geo.test.js`: un test verifica anche che tutte le chiavi siano normalizzate e le coordinate valide.

## Indirizzi esatti (opzionale)

Casella nella barra della mappa, **spenta di default**. Con la casella attiva il punto va sull'indirizzo della sede invece che al centro della città.

| Sito | Indirizzo disponibile | Da dove |
| --- | --- | --- |
| StepStone | sì, con *Dati aziende* o *Leggi anche i dettagli* | `companyPassportData.address` |
| TotalJobs | sì, con *Dati aziende* o *Leggi anche i dettagli* | `location.addressText` dello stato Redux |
| LinkedIn, Indeed | no | resta la città |
| Leonardo | sede fissa | `fixedCompany.address` |

- Ogni indirizzo non ancora noto viene cercato su **Nominatim** (OpenStreetMap), **una richiesta ogni 1,1 s**, come chiede la [policy d'uso](https://operations.osmfoundation.org/policies/nominatim/). Il contatore *Indirizzi N/M…* mostra l'avanzamento.
- **Cache**: i risultati, anche «non trovato», restano in `chrome.storage.local` sotto la chiave `geocache`. *Pulisci cache* del popup non la tocca.
- **Ripiego**: indirizzo assente, non trovato, servizio irraggiungibile o risultato a più di **60 km** dalla città nota (un omonimo) → il punto resta sulla città e la scheda lo indica come *Posizione della città*.
- **Privacy**: a Nominatim arrivano solo l'indirizzo della sede (dato pubblico dell'azienda) e il tuo IP. A casella spenta non parte nessuna richiesta.

La sede è quella **dell'azienda**, non necessariamente il luogo di lavoro dell'annuncio, che resta visibile nella scheda.

## Rete

Le tessere dello sfondo arrivano da `server.arcgisonline.com` (© OpenStreetMap, Esri) solo quando apri la mappa: il server vede l'area visualizzata e il tuo IP, **nessun dato estratto**. Vedi [Privacy e uso responsabile](Privacy-e-uso-responsabile.md).

`map.js` non ha test automatici: le modifiche alla pagina vanno provate in Chrome. La logica pura (`geo.js`) è coperta da `geo.test.js`.
