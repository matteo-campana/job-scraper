# Lista aziende

La vista **Aziende** del popup e il foglio *Aziende* dell'XLSX raggruppano gli annunci per azienda. La logica è in `extension/companies.js` (`buildCompanies`), pura e testata in `parse.test.js`.

## Colonne

| Colonna | Come viene ricavata |
| --- | --- |
| **Azienda** | Nome come appare nella card dell'annuncio. |
| **Link Azienda** | Profilo aziendale sul sito (StepStone `/cmp/…`, TotalJobs `?cmpId=`, LinkedIn `/company/…`, Indeed `/cmp/…`). StepStone e TotalJobs **non** mostrano il sito web dell'azienda. |
| **LinkedIn** | Su LinkedIn, il profilo aziendale. Sugli altri siti, una **ricerca aziende LinkedIn** per il nome senza forma giuridica (`Bechtle AG` → `Bechtle`): serve un clic per scegliere quella giusta. |
| **Main Business** | `Recruiting`, `Consulenza`, `Prodotto` oppure **vuoto** (vedi sotto). |
| **Main Business - Descrizione** | Settori dichiarati dall'azienda (es. *Versicherungen*); in mancanza, il settore dell'annuncio. |
| **Country** | Paese della sede, in italiano (`DE` → *Germania*); su LinkedIn dall'ultima parte del luogo; in mancanza, dal dominio del sito. |
| **City** | Città della sede; in mancanza, la prima parte del luogo dell'annuncio. |
| *N. annunci* | Annunci dell'azienda nei risultati. |
| *Affinità max* | Punteggio migliore tra i suoi annunci. |

Righe ordinate alfabeticamente. Due annunci appartengono alla stessa azienda se hanno lo **stesso ID azienda del sito**, altrimenti lo stesso **nome normalizzato** (`companyKey`).

## Main Business: una stima prudente

**Nel dubbio la cella resta vuota**: meglio nessun dato che un dato sbagliato. Le regole, in ordine di priorità:

1. **Recruiting** — nel nome o nei settori compare un termine inequivocabile: *Personalvermittlung*, *Zeitarbeit*, *Arbeitnehmerüberlassung*, *recruiting*, *staffing*, *headhunt*, *executive search*, *resourcing*, *talent acquisition*…
2. **Consulenza** — *consulting*, *consultancy*, *Unternehmensberatung*, *Beratung*, *advisory*, *IT-Dienstleister*, *Systemhaus*, *system integrator*…
3. **Prodotto** — **solo** se il settore **dichiarato dall'azienda** è produttivo: *Automobil*, *Maschinenbau*, *Elektronik*, *Halbleiter*, *Luft- und Raumfahrt*, *Pharma*, *Medizintechnik*, *Chemie*, *Telekommunikation*, *Banken*, *Versicherung*… Un settore generico (IT, Software, Internet, pubblica amministrazione) non basta, e il settore dell'annuncio non viene mai usato.

Termini ambigui come «Agentur», «Talent» o «Service» sono esclusi di proposito. Le liste sono nell'oggetto `KEYWORDS` in cima a `companies.js`: togli termini per ridurre i falsi positivi, aggiungine per coprire più casi. Ogni modifica va accompagnata da un caso in `parse.test.js`.

## Perché molte righe hanno Main Business vuoto

Settori e sede arrivano dalla pagina di dettaglio. Senza **Dati aziende** (o *Leggi anche i dettagli*) non sono disponibili: *Main Business* resta vuoto quasi ovunque e la città viene dall'annuncio. Con *Dati aziende* l'estensione scarica **un solo** annuncio per azienda.

Indeed non espone settore né dipendenti; Leonardo ha settore e sede fissi.
