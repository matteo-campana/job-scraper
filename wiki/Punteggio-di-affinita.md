# Punteggio di affinità

Il punteggio (0–100) è calcolato da `computeMatch` in `extension/match.js`, condiviso da content script, popup e test. È la **media pesata dei soli criteri applicabili**.

## Criteri e pesi

| Criterio | Peso | Valore (0–1) | Si applica se |
| --- | --- | --- | --- |
| **Skill** | 50 | skill trovate / skill del profilo | il profilo ha almeno una competenza |
| **Posizione** | 20 | 1 se il titolo contiene la frase; altrimenti quota delle parole (> 2 lettere) trovate | il profilo ha una posizione desiderata |
| **Stipendio** | 10 | 1 se il massimo offerto raggiunge il tuo minimo; altrimenti `max offerto / tuo minimo` | l'annuncio ha uno stipendio leggibile **e** il profilo ha min o max |
| **Località / remoto** | 10 | 1 se il luogo contiene una località preferita, oppure l'annuncio offre home office e lo desideri; altrimenti 0 | il profilo ha località o «Remoto» |
| **Esperienza** | 10 | `min(1, tuoi anni / anni richiesti)` | l'annuncio indica gli anni (di solito solo dopo *Leggi anche i dettagli*) e il profilo ha gli anni |

```
punteggio = round( Σ peso·valore / Σ peso ) × 100        (sui soli criteri applicabili)
```

Un criterio senza dati **non conta come zero**: esce dal calcolo. Senza nessun criterio applicabile il punteggio è `–`. I pesi sono in `WEIGHTS`, in cima a `match.js`.

### Esempio

Profilo: skill `terraform, kubernetes, azure, go`, posizione `Platform Engineer`, nessuno stipendio, località `Berlin`.
Annuncio «Senior Platform Engineer», a Monaco, testo con *Terraform* e *Kubernetes*.

| Criterio | Peso | Valore |
| --- | --- | --- |
| Skill | 50 | 2/4 = 0,5 |
| Posizione | 20 | 1 (il titolo contiene la frase) |
| Località | 10 | 0 |

(50·0,5 + 20·1 + 10·0) / 80 = 0,5625 → **56**.

## Dove si cercano le skill

In titolo, anteprima della card, descrizione e requisiti. Senza *Leggi anche i dettagli* ci sono solo titolo e anteprima, quindi il punteggio delle skill è più basso: attiva i dettagli per un confronto più preciso.

La ricerca è per **parola intera**, senza distinzione di maiuscole: `go` non trova «Google», `java` non trova «JavaScript». `c++`, `c#` e `.net` sono gestiti.

## Stipendi

`parseSalaryRange` estrae un range annuo dal testo:

| Testo | Interpretazione |
| --- | --- |
| `55.000 - 83.000 €` | annuo |
| `4.500 € pro Monat`, `al mese`, `month` | × 12 |
| `£700 per day`, `Tagessatz`, `al giorno` | × 220 (`WORK_DAYS_PER_YEAR`) |
| `45 € pro Stunde`, `per hour` | × 1800 |
| `60k` | 60.000 |
| `Competitive`, `Outside IR35` | nessun range |

Massimi sotto 1000 sono scartati come non plausibili. Quando la cifra non è annuale, la tabella mostra la stima annua nel tooltip della cella.

**Valuta.** Ogni annuncio ha una valuta (`EUR`, `GBP`, `USD`, `CHF`) ricavata dal simbolo nel testo, altrimenti quella del sito. **Nessuna conversione**: £50.000 e €50.000 pesano uguale. Inserisci nel profilo importi nella valuta degli annunci che stai guardando.

## Ricalcolo

Cambiando il profilo, il popup ricalcola i punteggi di tutti i risultati salvati (`rescore`) senza rifare lo scraping. Anche un'estrazione con *Aggiungi ai risultati esistenti* ricalcola tutti gli annunci uniti con il profilo corrente.

## Badge in pagina

| Colore | Punteggio |
| --- | --- |
| verde | ≥ 70 |
| giallo | 40–69 |
| grigio | < 40 |
