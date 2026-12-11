# Aggiornare i selettori

I siti cambiano l'HTML senza preavviso. Il sintomo tipico sono gli **avvisi gialli** nel popup: «Nessuna card trovata (results.card)», «Campo "company" mancante in 25/25 card». Tra parentesi c'è il nome del selettore da correggere.

## Dove stanno

| File | Cosa |
| --- | --- |
| `extension/selectors.js` | Selettori **di base** (`SS_SELECTORS`), nati su StepStone e condivisi da tutti i siti. Due gruppi: `results` (lista) e `detail` (singolo annuncio). |
| `extension/sites.js` | Per ogni sito, solo i campi che **differiscono** dalla base, uniti con `mergeSelectors`. Un override **sostituisce** l'elenco di base; `[]` significa «questo sito non ha l'elemento». |

Ogni campo è un **elenco di alternative**, provate in ordine: vince il primo selettore che trova qualcosa. Così si può aggiungere il selettore nuovo davanti e tenere il vecchio come ripiego.

```js
// sites.js, voce totaljobs
selectors: mergeSelectors(BASE, {
  results: {
    salary: ['[data-at="job-item-salary-info"]', '[data-at="job-item-salary"]'],
    remote: [],          // TotalJobs non ha il campo in lista
  },
})
```

## Procedura

1. Apri una pagina di ricerca del sito → `F12` → ispeziona una card.
2. Cerca **attributi stabili**, in quest'ordine di preferenza:
   - `data-at="…"` (StepStone, TotalJobs), `data-automation-id` (Workday), `data-testid`, `data-cy`, `data-jk` (Indeed), `componentkey` (LinkedIn);
   - attributi semantici: `role`, `aria-label`, `itemprop`, `<time datetime>`;
   - JSON-LD (`script[type="application/ld+json"]`) e stati inline (`__PRELOADED_STATE__`, `reduxPreloadedState`) per il dettaglio.
3. **Non usare** classi generate (`res-8wkck8`, `css-1q2dra3`, classi offuscate di LinkedIn): cambiano a ogni rilascio del sito.
4. Metti il nuovo selettore **per primo** nel campo giusto: in `sites.js` se riguarda un solo sito, in `selectors.js` se vale per la base.
5. `chrome://extensions` → **↻**, poi **F5** sulla pagina, e riprova l'estrazione.
6. Salva una pagina di esempio aggiornata e adatta i valori attesi nel test del sito (vedi [Sviluppo e test](Sviluppo-e-test.md)).

## Particolarità note

- **Testo con CSS dentro**: StepStone inietta `<style>` nelle card; il testo si legge con `visibleText`, che salta `style`, `script`, `svg`, `template`.
- **Stipendio StepStone in lista**: nessun `data-at`; riconosciuto come `<span>` foglia con `€` (`extractCardSalary`). Se il sito aggiunge un attributo, mettilo in `results.salary`.
- **Card «consigliate»**: escluse con `results.excludeAncestor`. Se il conteggio per pagina sale molto oltre 25, controlla questo campo.
- **Totale pagine**: mai dal testo dell'intero `<nav>` (fonderebbe i numeri dei pulsanti): solo da `results.paginationStatus`, dagli `aria-label` o dagli `href`.
- **LinkedIn SDUI**: le card non hanno link né classi stabili; titolo, azienda, luogo e data si leggono per **posizione** tra i `<p>` della card (`linkedinSduiCard`). Se l'ordine cambia, va aggiornata quella funzione.
- **LinkedIn ember**: la lista è nell'iframe `interop-iframe`; per salvarla serve il comando di console in [Sviluppo e test](Sviluppo-e-test.md#pagine-di-esempio).
- **«Avanti» / «mostra altri»**: `results.nextButton` e `results.moreButton`. Devono puntare **solo** al pulsante della paginazione.

## Selettori di base

| Gruppo | Campi |
| --- | --- |
| `results` | `container`, `card`, `title`, `company`, `companyLink`, `location`, `remote`, `snippet`, `postedAt`, `badges`, `topLabel`, `salary`, `totalCount`, `pagination`, `paginationStatus`, `excludeAncestor` (+ `nextButton`, `moreButton` nei siti a lettura guidata) |
| `detail` | `title`, `company`, `companyLink`, `location`, `contractType`, `workType`, `postedAt`, `salary`, `description`, `requirements`, `benefits`, `jsonLd` |

Se la struttura cambia al punto che i selettori non bastano, un sito può fornire funzioni proprie (`parseCard`, `parseDetail`, `getRoot`…): vedi [Aggiungere un sito](Aggiungere-un-sito.md#ganci-opzionali).
