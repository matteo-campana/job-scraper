/**
 * sites.js — registro dei siti supportati (UNICO punto da toccare per aggiungerne uno).
 * Puro (nessun accesso a DOM/chrome): condiviso da content script, popup, background e test.
 *
 * Ogni sito dichiara host, valuta, estrattori di ID e i selettori che DIFFERISCONO
 * da quelli di base (selectors.js). Un override `[]` significa "questo sito non ha
 * quell'elemento". Gli host vanno ripetuti in manifest.json (verificato da sites.test.js).
 *
 * Ganci opzionali per i siti che non seguono il flusso standard (tutti con un default in content.js):
 *   getRoot(doc)            dove stanno le card (documento, iframe, shadow root)
 *   paging                  'fetch' (default: scarica le altre pagine) | 'dom' (guida la pagina: scorre e clicca "Avanti")
 *                           | 'more' (un solo elenco: clicca "mostra altri" finché sparisce, selettore results.moreButton)
 *   pageSize                annunci per pagina del sito (paging 'dom'): serve a stimare le pagine totali (default 25)
 *   fixedCompany            azienda unica del sito (career site aziendale: le card non riportano il nome)
 *   fetchDetails            false = il dettaglio non è scaricabile con fetch (pagina disegnata dal browser): niente "arricchisci"
 *   detectPageType(doc, c)  'results' | 'detail' | null (null = logica standard)
 *   parseDetail(doc, url)   parser del dettaglio alternativo
 *   jobIdFromCard(card)     ID annuncio dalla card (prima di id e URL)
 *   parseCard(card)         campi della card letti dal sito stesso (null = solo selettori); i valori non vuoti vincono
 *   totalResults(root)      numero di risultati quando nessun selettore results.totalCount lo trova
 *   findCard(doc, id)       card di un annuncio nella pagina (per i badge)
 *   cleanTitle, canonicalUrl, splitLocation, countryFromLocation, isPlaceholder
 *   maxConcurrency, pause, maxPages, note
 *   resultsCap              risultati massimi che il sito mostra per ricerca (LinkedIn ~1000), oltre non pagina più
 *   unlimitedWarn           avvisi in più del popup per l'opzione «Senza limite di pagine» (siti con maxPages)
 */
(function (root) {
  const BASE = root.SS_SELECTORS || require('./selectors.js');

  /** Unisce per gruppo e per campo: un array di override SOSTITUISCE quello di base. Non muta BASE. */
  function mergeSelectors(base, over) {
    const out = {};
    for (const group of Object.keys(base)) {
      out[group] = { ...base[group], ...((over && over[group]) || {}) };
    }
    return out;
  }

  const m1 = (re) => (u) => (String(u || '').match(re) || [])[1] || '';

  /** Oggetto JSON `"<key>": {…}` negli script inline della pagina (null se assente o non è un oggetto). */
  function extractInlineObject(doc, name) {
    const key = '"' + name + '"';
    for (const sc of doc.querySelectorAll('script:not([src])')) {
      const t = sc.textContent;
      const i = t.indexOf(key);
      if (i < 0) continue;
      const colon = t.indexOf(':', i + key.length);
      if (colon < 0) continue;
      let start = colon + 1;
      while (start < t.length && t.charCodeAt(start) <= 32) start++;
      if (t[start] !== '{') continue;
      let depth = 0, inStr = false, esc = false;
      for (let k = start; k < t.length; k++) {
        const c = t[k];
        if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true;
        else if (c === '{') depth++;
        else if (c === '}' && --depth === 0) {
          try { return JSON.parse(t.slice(start, k + 1).replace(/:\s*undefined/g, ': null')); } catch (e) { return null; }
        }
      }
    }
    return null;
  }

  /** Stato Redux di TotalJobs ("reduxPreloadedState"). */
  const extractReduxState = (doc) => extractInlineObject(doc, 'reduxPreloadedState');

  function totaljobsCompany(doc) {
    const st = extractReduxState(doc);
    if (!st) return null;
    const card = st.companyCard || {};
    const sectors = Array.isArray(card.sectors) ? card.sectors.map((s) => s && s.name).filter(Boolean) : [];
    const address = (st.location && st.location.addressText) || '';
    return {
      id: String((st.company && st.company.id) || card.companyLegacyId || ''),
      name: card.name || (st.company && st.company.name) || '',
      resultListUrl: (card.urls && card.urls.resultList) || '',
      address,
      employees: card.employees || '',
      industries: sectors
    };
  }

  // ---------------------------------------------------------------
  //  LinkedIn
  //  - Dettaglio (/jobs/view/<id>): interfaccia "SDUI" nel documento, appigli stabili
  //    (componentkey "JobDetails_AboutTheJob_<id>", data-sdui-component, document.title). Verificato su pagina salvata.
  //  - Lista (/jobs/search/, interfaccia "ember", dentro l'iframe interop-iframe): verificata su
  //    example/linkedin-result-frame.html. Le card non ancora visibili sono segnaposto vuoti (isPlaceholder).
  //  - Lista SDUI (/jobs/search-results/, interfaccia dal 2026-12, nel documento principale): classi offuscate,
  //    card SENZA link (URL ricostruito dall'ID). Appigli: componentkey="job-card-component-ref-<id>" (due nodi
  //    annidati con la stessa chiave: solo l'esterno ha role="button"), data-testid della paginazione.
  //    Campi letti dai <p> della card (linkedinSduiCard). Markup ricavato da un'analisi della pagina reale,
  //    verificato su lista sintetica: aggiornare qui se non trova card.
  // ---------------------------------------------------------------
  const LI_FRAME = 'iframe[data-testid="interop-iframe"]';
  const LI_SDUI_CARD = 'div[role="button"][componentkey^="job-card-component-ref-"]';
  const LI_SDUI_PREFIX = 'job-card-component-ref-';
  const LI_CARD = LI_SDUI_CARD + ', li[data-occludable-job-id], [data-occludable-job-id], div[data-job-id]';
  const liText = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const liSduiId = (card) => {
    const k = (card && card.getAttribute && card.getAttribute('componentkey')) || '';
    return k.startsWith(LI_SDUI_PREFIX) && /^\d+$/.test(k.slice(LI_SDUI_PREFIX.length)) ? k.slice(LI_SDUI_PREFIX.length) : '';
  };

  /** Testi dei nodi di testo foglia (il titolo è duplicato: copia per screen reader + copia visibile). */
  function liLeafTexts(el) {
    const out = [];
    const walk = (n) => {
      for (let c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { const t = c.nodeValue.replace(/\s+/g, ' ').trim(); if (t) out.push(t); }
        else if (c.nodeType === 1 && !/^(style|script|svg|template)$/i.test(c.nodeName)) walk(c);
      }
    };
    if (el) walk(el);
    return out;
  }

  const LI_VERIFIED = /\((?:offerta di lavoro verificata|verified job)\)/i;
  const LI_POSTED = /\b(fa|ago)\s*$/i;
  const LI_BADGES = [
    [/^(visualizzata|viewed)$/i, 'Visualizzata'],
    [/^(candidatura semplice|easy apply)$/i, 'Candidatura semplice'],
    [/^(invia una delle prime candidature|be an early applicant)$/i, 'Tra i primi candidati'],
    [/^(promossa|promoted)$/i, 'Promossa']
  ];

  /** Card SDUI → { title, company, location, postedAt, badges, verified } (null se non è una card SDUI). */
  function linkedinSduiCard(card) {
    if (!liSduiId(card)) return null;
    // posizionale (titolo, azienda, luogo, meta…): i <p> vuoti restano al loro posto per non spostare i campi
    const ps = Array.from(card.querySelectorAll('p')).filter((p) => !p.querySelector('p')).map(liLeafTexts);
    const first = ps[0] || [];
    let title = first.length ? first[first.length - 1] : '';
    const verified = first.some((t) => LI_VERIFIED.test(t));
    title = title.replace(LI_VERIFIED, '').trim();
    if (!title) {
      const b = card.querySelector('button[aria-label^="Ignora offerta di lavoro "], button[aria-label^="Dismiss "]');
      const al = b ? b.getAttribute('aria-label') : '';
      title = al.replace(/^Ignora offerta di lavoro\s+/i, '').replace(/^Dismiss\s+(.*?)\s+job$/i, '$1').trim();
    }
    const badges = [];
    let postedAt = '';
    for (const texts of ps.slice(3)) {
      const t = texts.join(' ');
      if (!t || /^[·•]$/.test(t)) continue;
      if (!postedAt && texts.some((x) => LI_POSTED.test(x))) { postedAt = texts[texts.length - 1]; continue; }
      const hit = LI_BADGES.find(([re]) => re.test(t));
      if (hit) badges.push(hit[1]);
    }
    return {
      title,
      company: (ps[1] || []).join(' '),
      location: (ps[2] || []).join(' '),
      postedAt, badges, verified
    };
  }

  /** "249 risultati" / "1.234 results": primo testo foglia di <main> con il conteggio. */
  function linkedinTotalResults(root) {
    const scope = (root.querySelector && root.querySelector('main')) || root;
    for (const el of scope.querySelectorAll('h1,h2,h3,p,span,div')) {
      if (el.firstElementChild) continue;
      const m = liText(el).match(/^([\d.,]+)\+?\s+(?:risultat[oi]|results?)$/i);
      if (m) return parseInt(m[1].replace(/[.,]/g, ''), 10) || null;
    }
    return null;
  }
  const liJobId = (u) => {
    const x = String(u || '');
    const m = x.match(/\/jobs\/view\/(?:[^/?#]*-)?(\d{5,})/) || x.match(/[?&]currentJobId=(\d+)/);
    return m ? m[1] : '';
  };

  /** La lista può stare nel documento, nell'iframe /preload/ (stessa origine) o nello shadow root #interop-outlet. */
  function linkedinRoot(doc) {
    const cands = [doc];
    try { const fr = doc.querySelector(LI_FRAME); if (fr && fr.contentDocument) cands.push(fr.contentDocument); } catch (e) { /* cross-origin */ }
    try { const host = doc.querySelector('#interop-outlet'); if (host && host.shadowRoot) cands.push(host.shadowRoot); } catch (e) { /* noop */ }
    return cands.find((c) => { try { return c.querySelector(LI_CARD); } catch (e) { return false; } }) || doc;
  }

  const LI_WORK = /sede|remot|ibrid|hybrid|on-?site|office/i;

  /** Dettaglio LinkedIn (/jobs/view/<id>) → stessa forma di parseDetail di content.js. */
  function linkedinDetail(doc, baseUrl) {
    const main = doc.querySelector('main') || doc.body || doc;
    const parts = String(doc.title || '').split(' | ').map((x) => x.trim()).filter(Boolean);
    // "Titolo | Azienda | LinkedIn"
    const titleFromDoc = parts.length >= 3 ? parts.slice(0, -2).join(' | ') : (parts[0] || '');
    const companyFromDoc = parts.length >= 3 ? parts[parts.length - 2] : '';

    const leaves = Array.from(main.querySelectorAll('p,span,a')).filter((e) => !e.querySelector('p,span,a') && liText(e));
    const titleEl = leaves.find((e) => e.tagName === 'P' && liText(e) === titleFromDoc);
    const about = doc.querySelector('[componentkey^="JobDetails_AboutTheJob_"]') || doc.querySelector('[data-sdui-component$="aboutTheJob"]');

    // dopo il titolo: luogo · data · ... (separati da "·")
    const after = titleEl ? leaves.slice(leaves.indexOf(titleEl) + 1, leaves.indexOf(titleEl) + 9).map(liText).filter((t) => !/^[·•]$/.test(t)) : [];
    const location = after[0] || '';
    const postedAt = after.find((t, i) => i > 0 && /\b(fa|ago)\b/i.test(t)) || '';
    const salary = after.find((t) => /[€£$]/.test(t) && /\d/.test(t)) || '';

    // chip sotto il titolo (link a /jobs/view/ prima della descrizione): "In sede", "A tempo pieno"…
    const chips = Array.from(main.querySelectorAll('a[href*="/jobs/view/"]'))
      .filter((a) => !about || (a.compareDocumentPosition(about) & 4))
      .map(liText).filter((t) => t && t.length < 40);
    const uniq = Array.from(new Set(chips));

    let description = '';
    if (about) {
      description = liText(about);
      const h = about.querySelector('h2');
      if (h && description.startsWith(liText(h))) description = description.slice(liText(h).length).trim();
    }

    const companyBlock = doc.querySelector('[data-sdui-component$="aboutTheCompanyForJobDetails"]') || doc.querySelector('[componentkey^="JobDetails_AboutTheCompany_"]');
    const link = (companyBlock && companyBlock.querySelector('a[href*="/company/"]')) || main.querySelector('a[href*="/company/"]');
    let companyUrl = '', slug = '';
    if (link) {
      try {
        const u = new URL(link.getAttribute('href'), baseUrl || 'https://www.linkedin.com/');
        const m = u.pathname.match(/\/company\/([^/]+)/);
        if (m) { slug = m[1]; companyUrl = u.origin + '/company/' + slug + '/'; }
      } catch (e) { /* url non valido */ }
    }
    const nameLink = Array.from(main.querySelectorAll('a[href*="/company/"]')).find((a) => liText(a));
    const company = (nameLink && liText(nameLink)) || companyFromDoc;

    let industry = '', employees = '';
    if (companyBlock) {
      const spans = Array.from(companyBlock.querySelectorAll('span')).filter((e) => !e.querySelector('span') && liText(e)).map(liText);
      const fi = spans.findIndex((t) => /follower|seguaci/i.test(t));
      const rest = spans.slice(fi + 1).filter((t) => !/^(già segui|segui|following|follow|[·•…]|altro|more|mi interessa)$/i.test(t));
      employees = rest.find((t) => /dipendenti|employees/i.test(t)) || '';
      industry = rest.find((t) => !/dipendenti|employees|su linkedin|on linkedin/i.test(t)) || '';
    }

    return {
      title: titleFromDoc, company, location,
      contractType: uniq.find((t) => !LI_WORK.test(t)) || '',
      workType: uniq.find((t) => LI_WORK.test(t)) || '',
      employmentType: '',
      postedAt, salary,
      description, requirements: '', benefits: '',
      companyInfo: {
        id: slug, name: company, url: companyUrl, address: '', city: '', country: '',
        employees, industries: industry ? [industry] : [], industriesFromCompany: !!industry
      }
    };
  }

  // ---------------------------------------------------------------
  //  Indeed
  //  - Dettaglio (/viewjob?jk=<id>): verificato su example/indeed-job-detail.html. Fonti: JSON-LD JobPosting,
  //    stato "preloadedVJData" (script inline) e data-testid stabili ("vj-job-title", "company-info-metadata").
  //  - Card (div.cardOutline, data-jk, data-testid company-name/text-location): verificate su example/indeed-result.html.
  //  - Elenco completo: il pulsante button[data-cy="show-more"] ("Mostra più annunci") aggiunge altre card (HTML fornito
  //    dall'utente); la pagina salvata non lo contiene, quindi il clic è verificato solo con un test simulato.
  //    Stipendio e contratto sono nella card, la data no.
  // ---------------------------------------------------------------
  const INDEED_HOSTS = ['it', 'de', 'fr', 'es', 'nl', 'at', 'ch', 'be', 'uk'];
  const INDEED_COUNTRY = { it: 'IT', de: 'DE', fr: 'FR', es: 'ES', nl: 'NL', at: 'AT', ch: 'CH', be: 'BE', uk: 'GB' };

  /** Prima occorrenza di `key` nell'oggetto (ricerca in profondità, limitata). */
  function deepPick(x, key, depth) {
    if (x == null || typeof x !== 'object' || (depth || 0) > 8) return undefined;
    if (Object.prototype.hasOwnProperty.call(x, key) && x[key] != null) return x[key];
    for (const v of Object.values(x)) {
      const r = deepPick(v, key, (depth || 0) + 1);
      if (r !== undefined) return r;
    }
    return undefined;
  }

  /** HTML della descrizione → testo, con uno spazio tra blocchi e voci di elenco. */
  function htmlToText(html) {
    return String(html || '')
      .replace(/<\/(p|li|div|h\d|ul|ol)>|<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
      .replace(/\s+/g, ' ').trim();
  }

  // "Lavoro da casa" / "Da remoto" al posto del luogo nelle card
  const INDEED_REMOTE = /^(lavoro da casa|da remoto|remoto|telelavoro|smart ?working|home ?office|remote|work from home|teletrabajo)$/i;

  /** Dettaglio Indeed → stessa forma di parseDetail di content.js. */
  function indeedDetail(doc, baseUrl) {
    let jp = null;
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(s.textContent);
        const items = Array.isArray(data) ? data : data['@graph'] || [data];
        jp = items.find((x) => x && x['@type'] === 'JobPosting');
        if (jp) break;
      } catch (e) { /* JSON non valido: prossimo */ }
    }
    jp = jp || {};
    const vj = extractInlineObject(doc, 'preloadedVJData') || {};
    const txt = (sel) => { const e = doc.querySelector(sel); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };

    const org = jp.hiringOrganization || {};
    const loc = Array.isArray(jp.jobLocation) ? jp.jobLocation[0] : jp.jobLocation;
    const addr = (loc && loc.address) || {};
    const company = txt('[data-testid="company-info-metadata"] a[href*="/cmp/"]') || deepPick(vj, 'companyName') || org.name || '';

    // stipendio: testo del sito ("45.000 € - 50.000 € all'anno") con ripiego sul JSON-LD
    let salary = txt('[data-testid="structured-job-summary"] [aria-label*="€"], [data-testid="structured-job-summary"] [aria-label*="£"]')
      || (deepPick(vj, 'salary') && typeof deepPick(vj, 'salary') === 'string' ? deepPick(vj, 'salary') : '');
    let currency = '';
    const bs = jp.baseSalary;
    if (bs && bs.value) {
      const v = bs.value, lo = v.minValue ?? v.value, hi = v.maxValue ?? v.value;
      if (!salary && (lo || hi)) salary = (lo && hi && lo !== hi ? `${lo} - ${hi}` : String(lo || hi)) + (bs.currency ? ' ' + bs.currency : '') + (v.unitText ? ' / ' + String(v.unitText).toLowerCase() : '');
      if (bs.currency) currency = String(bs.currency).toUpperCase();
    }

    const types = deepPick(vj, 'jobTypes');
    const contractType = Array.isArray(types) && types.length ? types.map((t) => t && t.label).filter(Boolean).join('; ') : '';
    const remote = deepPick(vj, 'remoteWorkModel');
    const age = deepPick(vj, 'hiringInsightsModel');
    const benefits = deepPick(vj, 'benefits');
    const empl = jp.employmentType;

    const cmpLink = doc.querySelector('[data-testid="company-info-metadata"] a[href*="/cmp/"]');
    const cmpHref = (cmpLink && cmpLink.getAttribute('href')) || deepPick(vj, 'companyOverviewLink') || org.sameAs || '';
    let slug = '', companyUrl = '';
    try {
      const u = new URL(cmpHref, baseUrl || 'https://it.indeed.com/');
      const m = u.pathname.match(/\/cmp\/([^/]+)/);
      if (m) { slug = m[1]; companyUrl = u.origin + '/cmp/' + slug; }
    } catch (e) { /* url non valido */ }

    const heading = doc.querySelector('[data-testid="vj-job-description-heading"]');
    const domDesc = heading && heading.parentElement ? htmlToText(heading.parentElement.innerHTML.replace(/<h4[\s\S]*?<\/h4>/i, '')) : '';

    return {
      title: txt('[data-testid="vj-job-title"]') || jp.title || deepPick(vj, 'jobTitle') || '',
      company,
      location: deepPick(vj, 'formattedLocation') || deepPick(vj, 'jobLocation') || addr.addressLocality || '',
      contractType,
      workType: (remote && remote.text) || (jp.jobLocationType === 'TELECOMMUTE' ? 'Remoto' : ''),
      employmentType: Array.isArray(empl) ? empl.join('; ') : (empl || ''),
      postedAt: jp.datePosted || (age && age.age) || '',
      salary, currency,
      description: htmlToText(jp.description) || domDesc,
      requirements: '',
      benefits: Array.isArray(benefits) ? benefits.join('; ') : '',
      companyInfo: {
        id: slug, name: company, url: companyUrl, address: '', city: addr.addressLocality || '', country: addr.addressCountry || '',
        employees: '', industries: [], industriesFromCompany: false
      }
    };
  }

  // ---------------------------------------------------------------
  //  Workday — career site Leonardo (leonardocompany.wd3.myworkdayjobs.com)
  //  Verificato su example/workday-leonardo.html (lista, 20 card/pagina) e workday-leonardo-job-detail.html.
  //  Workday disegna tutto lato browser: il dettaglio NON è scaricabile con fetch (fetchDetails: false) e
  //  l'azienda è sempre Leonardo (fixedCompany). Appigli stabili: data-automation-id (le classi css-xxxx sono hash).
  //  Altri tenant Workday: copiare questo sito con un altro host/fixedCompany.
  // ---------------------------------------------------------------
  const WD_REQ = /_(R\d{4,})(?:-\d+)?(?:[/?#]|$)/;
  const wdText = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const wdIdFromUrl = (u) => (String(u || '').match(WD_REQ) || [])[1] || '';
  const WD_COUNTRY = { IT: 'Italia', GB: 'Regno Unito', UK: 'Regno Unito', PL: 'Polonia', US: 'Stati Uniti', DE: 'Germania', FR: 'Francia', ES: 'Spagna', AU: 'Australia' };

  const WD_COMPANY = {
    id: 'leonardo', name: 'Leonardo', url: 'https://www.leonardo.com/', address: 'Piazza Monte Grappa 4, Roma',
    city: 'Roma', country: 'IT', employees: '', industries: ['Aerospazio, Difesa e Sicurezza'], industriesFromCompany: true
  };

  /** "IT - Roma - Via Tiburtina KM12,400" → "Roma" (fuori Italia: "Varsavia, PL"); "2 Locations" resta com'è. */
  function wdLocation(loc) {
    const parts = String(loc || '').split(/\s+-\s+/).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2 || !/^[A-Z]{2}$/.test(parts[0])) return String(loc || '').trim();
    return parts[0] === 'IT' ? parts[1] : parts[1] + ', ' + parts[0];
  }

  /** Valore (<dd>) del campo `data-automation-id="<id>"` dentro `scope`. */
  const wdField = (scope, id) => wdText(scope.querySelector('[data-automation-id="' + id + '"] dd'));

  /** Dettaglio Workday → stessa forma di parseDetail di content.js. */
  function workdayDetail(doc) {
    const box = doc.querySelector('[data-automation-id="job-posting-details"]') || doc;
    const desc = box.querySelector('[data-automation-id="jobPostingDescription"]');
    return {
      title: wdText(doc.querySelector('[data-automation-id="jobPostingHeader"]')),
      company: WD_COMPANY.name,
      location: wdLocation(wdField(box, 'locations')),
      contractType: '',
      workType: '',
      employmentType: wdField(box, 'time'),
      postedAt: wdField(box, 'postedOn'),
      salary: '', currency: '',
      description: desc ? htmlToText(desc.innerHTML) : '',
      requirements: '', benefits: '',
      companyInfo: { ...WD_COMPANY, industries: WD_COMPANY.industries.slice() }
    };
  }

  const SITES = [
    {
      id: 'stepstone',
      label: 'StepStone',
      hostRe: /^www\.stepstone\.(de|at|be|nl|fr)$/i,
      matches: ['de', 'at', 'be', 'nl', 'fr'].map((t) => `https://www.stepstone.${t}/*`),
      baseUrl: 'https://www.stepstone.de/',
      currency: 'EUR',
      locale: 'de',
      cardIdPrefix: 'job-item-',
      pageTotalSlack: 2,
      country: (host) => ({ de: 'DE', at: 'AT', be: 'BE', nl: 'NL', fr: 'FR' })[(String(host || '').match(/stepstone\.(\w+)$/) || [])[1]] || '',
      companyIdFromUrl: m1(/\/cmp\/[^/]+\/[^/]*?-(\d+)(?:\/|$|\.)/),
      jobIdFromUrl: m1(/--(\d{5,})-inline/),
      extractCompany: null, // StepStone: "companyPassportData" (vedi content.js)
      selectors: mergeSelectors(BASE, null)
    },
    {
      id: 'totaljobs',
      label: 'TotalJobs',
      hostRe: /^www\.totaljobs\.com$/i,
      matches: ['https://www.totaljobs.com/*'],
      baseUrl: 'https://www.totaljobs.com/',
      currency: 'GBP',
      locale: 'en',
      cardIdPrefix: 'job-item-',
      pageTotalSlack: 2,
      country: () => 'GB',
      companyIdFromUrl: m1(/[?&]cmpId=(\d+)/),
      jobIdFromUrl: m1(/-job(\d{5,})(?:[/?#.]|$)/),
      extractCompany: totaljobsCompany,
      selectors: mergeSelectors(BASE, {
        results: {
          // il logo è un <a data-at="company-logo"> con ?cmpId=; niente /cmp/
          companyLink: ['a[data-at="company-logo"]'],
          salary: ['[data-at="job-item-salary-info"]', '[data-at="job-item-salary"]'],
          remote: [],
          badges: []
        },
        detail: {
          // "company-logo" compare più volte nel dettaglio: qui solo il link dedicato
          companyLink: ['a[data-at="job-ad-company-logo-link"]'],
          description: ['[data-at="section-text-jobDescription-content"]'],
          requirements: [],
          benefits: [],
          workType: []
        }
      })
    }
    ,
    {
      id: 'linkedin',
      label: 'LinkedIn',
      hostRe: /^www\.linkedin\.com$/i,
      matches: ['https://www.linkedin.com/*'],
      baseUrl: 'https://www.linkedin.com/',
      currency: '', // spesso assente: la valuta si ricava dal testo dello stipendio
      locale: 'it',
      cardIdPrefix: '',
      pageTotalSlack: 2,
      country: () => '',
      companyIdFromUrl: m1(/\/company\/([^/?#]+)/),
      jobIdFromUrl: liJobId,
      extractCompany: null,

      // --- ganci (vedi intestazione)
      paging: 'dom',
      getRoot: linkedinRoot,
      maxConcurrency: 50,
      pause: [1500, 3500],
      maxPages: 40, // LinkedIn mostra al massimo ~1000 risultati
      resultsCap: 1000,
      unlimitedWarn: [
        'Rischio per l\'account: più pagine significa più attività automatica, e LinkedIn può limitare temporaneamente il tuo profilo.',
        'LinkedIn mostra comunque al massimo circa 1000 risultati per ricerca: oltre, il pulsante «Avanti» sparisce e l\'estrazione si ferma.',
        'Per ricerche più grandi restringi i filtri (data di pubblicazione, località, livello di esperienza) ed estrai una parte alla volta, con «Aggiungi ai risultati esistenti» attivo: le parti si sommano senza doppioni.'
      ],
      note: 'LinkedIn: lettura guidata (scorre la lista e clicca "Avanti"). Tieni la scheda aperta sulla ricerca; ci vogliono alcuni secondi a pagina.',
      detectPageType(doc, ctx) {
        if (/\/jobs\/view\//.test(String(ctx.url || ''))) return 'detail';
        if (ctx.cards()) return 'results';
        if (doc.querySelector('[data-sdui-screen$="JobDetails"]')) return 'detail';
        return null;
      },
      parseDetail: linkedinDetail,
      parseCard: linkedinSduiCard,
      totalResults: linkedinTotalResults,
      jobIdFromCard(card) {
        const sdui = liSduiId(card);
        if (sdui) return sdui;
        const own = card.getAttribute('data-occludable-job-id') || card.getAttribute('data-job-id');
        if (own) return own;
        const inner = card.querySelector('[data-job-id]');
        return inner ? inner.getAttribute('data-job-id') : '';
      },
      findCard(doc, id) {
        const root = linkedinRoot(doc);
        return root.querySelector('div[role="button"][componentkey="' + LI_SDUI_PREFIX + id + '"]')
          || root.querySelector('[data-occludable-job-id="' + id + '"]') || root.querySelector('[data-job-id="' + id + '"]');
      },
      // il titolo nella card compare due volte (testo visibile + testo per screen reader)
      cleanTitle(t) { const m = String(t || '').match(/^(.+?)\s*\1$/); return m ? m[1] : t; },
      canonicalUrl(url, id) { return id ? 'https://www.linkedin.com/jobs/view/' + id + '/' : url; },
      // LinkedIn disegna il contenuto della card solo quando è visibile: fuori schermo resta <li data-occludable-job-id><!----></li>.
      // Card SDUI: nessun link, è vuota se non ha ancora testi nei <p>.
      isPlaceholder(card) {
        if (liSduiId(card)) return !Array.from(card.querySelectorAll('p')).some((p) => liText(p));
        return !card.querySelector('.job-card-container, a[href*="/jobs/view/"]');
      },
      // "Roma, Lazio, Italia (In sede)" → luogo + modalità
      splitLocation(loc) {
        const m = String(loc || '').match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        return m && LI_WORK.test(m[2]) ? { location: m[1], remote: m[2] } : { location: loc || '', remote: '' };
      },
      countryFromLocation(loc) {
        const p = String(loc || '').split(',').map((x) => x.trim()).filter(Boolean);
        return p.length > 1 ? p[p.length - 1] : '';
      },

      selectors: mergeSelectors(BASE, {
        results: {
          container: ['[componentkey="SearchResultsMainContent"]', '.scaffold-layout__list', '.jobs-search-results-list', 'main'],
          card: [LI_SDUI_CARD, 'li[data-occludable-job-id]', 'div[data-job-id]', '[data-occludable-job-id]'],
          title: ['a.job-card-list__title--link strong', 'a.job-card-container__link strong', 'a.job-card-list__title--link', 'a.job-card-container__link', 'a[href*="/jobs/view/"]'],
          company: ['.artdeco-entity-lockup__subtitle span', '.artdeco-entity-lockup__subtitle', '.job-card-container__primary-description'],
          companyLink: [],
          location: ['.artdeco-entity-lockup__caption li span', '.artdeco-entity-lockup__caption', '.job-card-container__metadata-item'],
          remote: [],
          snippet: [],
          postedAt: ['time'],
          badges: [],
          topLabel: [],
          salary: ['.job-card-container__metadata-item--salary', '.salary-main-rail__data-body'],
          totalCount: ['.jobs-search-results-list__subtitle span', '.jobs-search-results-list__subtitle'],
          // contiene "Pagina 1 di 13" e il pulsante Avanti. Tutto SCOPED a .jobs-search-pagination: nel pannello di dettaglio
          // esistono altri pulsanti con "Avanti" (es. "Foto dell'azienda - Avanti") che non vanno mai cliccati.
          // SDUI: [data-testid="pagination-controls-list"], senza "Pagina N di M" (si usa ?start=). "Avanti" esiste solo
          // come "…-next-button-visible": sull'ultima pagina manca.
          pagination: ['.jobs-search-pagination', '[data-testid="pagination-controls-list"]'],
          paginationStatus: [],
          excludeAncestor: [],
          nextButton: ['.jobs-search-pagination button.jobs-search-pagination__button--next', '.jobs-search-pagination button[aria-label="Visualizza pagina successiva"]', '.jobs-search-pagination button[aria-label*="successiva"]', '.jobs-search-pagination button[aria-label="View next page"]', '[data-testid="pagination-controls-next-button-visible"]',
            '[data-testid^="pagination-controls-next-button"]:not([data-testid$="-hidden"])'],
          scrollContainer: ['[componentkey="SearchResultsMainContent"]', '.scaffold-layout__list', '.jobs-search-results-list']
        }
      })
    },
    {
      id: 'indeed',
      label: 'Indeed',
      hostRe: new RegExp('^(' + INDEED_HOSTS.join('|') + ')\\.indeed\\.com$', 'i'),
      matches: INDEED_HOSTS.map((t) => `https://${t}.indeed.com/*`),
      baseUrl: 'https://it.indeed.com/',
      currency: 'EUR',
      locale: 'it',
      cardIdPrefix: '',
      pageTotalSlack: 2,
      country: (host) => INDEED_COUNTRY[(String(host || '').match(/^(\w+)\.indeed\.com$/) || [])[1]] || '',
      companyIdFromUrl: m1(/\/cmp\/([^/?#]+)/),
      jobIdFromUrl: m1(/[?&](?:jk|vjk|fromjk)=([0-9a-f]{16})/i),
      extractCompany: null,

      // --- ganci (vedi intestazione)
      paging: 'more', // la ricerca mostra pochi annunci e il resto arriva col pulsante "Mostra più annunci"
      maxConcurrency: 50,
      pause: [1500, 3500],
      maxPages: 40, // clic massimi su "Mostra più annunci"
      unlimitedWarn: ['Indeed può rispondere con captcha o blocchi temporanei se premi «Mostra più annunci» troppe volte di seguito.'],
      note: 'Indeed: lettura guidata (preme "Mostra più annunci" finché ce ne sono). Tieni la scheda aperta sulla ricerca; ci vuole qualche secondo per clic.',
      detectPageType(doc, ctx) {
        if (/\/viewjob\b/.test(String(ctx.url || ''))) return 'detail';
        if (ctx.cards()) return 'results';
        return null;
      },
      parseDetail: indeedDetail,
      splitLocation(loc) { const x = String(loc || '').trim(); return { location: x, remote: INDEED_REMOTE.test(x) ? x : '' }; },
      jobIdFromCard(card) { return card.getAttribute('data-jk') || (card.querySelector('[data-jk]') || { getAttribute: () => '' }).getAttribute('data-jk') || ''; },
      findCard(doc, id) { const a = doc.querySelector('[data-jk="' + id + '"]'); return a && (a.closest('li, .job_seen_beacon') || a); },
      canonicalUrl(url, id) {
        try { return id ? new URL(url).origin + '/viewjob?jk=' + id : url; } catch (e) { return url; }
      },

      selectors: mergeSelectors(BASE, {
        results: {
          // Card verificate su example/indeed-result.html (feed "annunci per te": stessa struttura mosaic-provider-jobcards
          // della ricerca). Le classi css-xxxx sono hash: si usano solo classi/data-testid semantici.
          container: ['#mosaic-provider-jobcards-1', '#mosaic-provider-jobcards'],
          card: ['div.cardOutline', 'div.job_seen_beacon'],
          title: ['h3.jobTitle a[data-jk]', 'a.jcs-JobTitle', 'h2.jobTitle'],
          company: ['[data-testid="company-name"]'],
          location: ['[data-testid="text-location"]'],
          salary: ['.salary-snippet-container', '[data-testid*="salary-snippet"]'],
          postedAt: [],
          companyLink: [],
          remote: [],
          snippet: [],
          badges: [],
          topLabel: [],
          pagination: [],
          paginationStatus: [],
          totalCount: [],
          moreButton: ['button[data-cy="show-more"]']
        },
        detail: {
          title: ['[data-testid="vj-job-title"]'],
          company: ['[data-testid="company-info-metadata"] a[href*="/cmp/"]'],
          companyLink: ['[data-testid="company-info-metadata"] a[href*="/cmp/"]'],
          description: ['[data-testid="vj-job-description-heading"]'],
          requirements: [],
          benefits: [],
          workType: [],
          contractType: [],
          postedAt: [],
          salary: [],
          location: []
        }
      })
    }
    ,
    {
      id: 'workday-leonardo',
      label: 'Leonardo (Workday)',
      hostRe: /^leonardocompany\.wd3\.myworkdayjobs\.com$/i,
      matches: ['https://leonardocompany.wd3.myworkdayjobs.com/*'],
      baseUrl: 'https://leonardocompany.wd3.myworkdayjobs.com/',
      currency: 'EUR',
      locale: 'it',
      cardIdPrefix: '',
      pageTotalSlack: 2,
      country: () => 'IT',
      companyIdFromUrl: () => '',
      jobIdFromUrl: wdIdFromUrl,
      extractCompany: null,

      // --- ganci (vedi intestazione)
      paging: 'dom', // la ricerca è un'app a pagina singola: si clicca "next" come l'utente
      pageSize: 20,
      fixedCompany: WD_COMPANY,
      fetchDetails: false,
      maxConcurrency: 50,
      pause: [1500, 3500],
      maxPages: 60,
      note: 'Leonardo (Workday): lettura guidata (clicca "next" pagina per pagina). Tieni la scheda aperta sulla ricerca; il dettaglio degli annunci non viene scaricato.',
      detectPageType(doc, ctx) {
        if (doc.querySelector('[data-automation-id="jobPostingPage"], [data-automation-id="jobPostingHeader"]')) return 'detail';
        if (ctx.cards()) return 'results';
        return null;
      },
      parseDetail: workdayDetail,
      // ID = codice requisizione (R0032358): sta nell'URL della card e nel campo "subtitle"
      jobIdFromCard(card) {
        const a = card.querySelector('a[data-automation-id="jobTitle"]');
        const fromUrl = a ? wdIdFromUrl(a.getAttribute('href')) : '';
        if (fromUrl) return fromUrl;
        const req = wdText(card.querySelector('[data-automation-id="subtitle"] li'));
        return /^R\d{4,}$/.test(req) ? req : '';
      },
      findCard(doc, id) {
        for (const a of doc.querySelectorAll('a[data-automation-id="jobTitle"]')) {
          if (wdIdFromUrl(a.getAttribute('href')) === id) return a.closest('li');
        }
        return null;
      },
      splitLocation(loc) { return { location: wdLocation(loc), remote: '' }; },
      countryFromLocation(loc) {
        const p = String(loc || '').split(',').map((x) => x.trim());
        return p.length > 1 ? (WD_COUNTRY[p[p.length - 1]] || '') : '';
      },

      selectors: mergeSelectors(BASE, {
        results: {
          container: ['section[data-automation-id="jobResults"]'],
          // le card sono <li> senza attributi propri: figli diretti dell'elenco "Page N of M"
          card: ['section[data-automation-id="jobResults"] > ul > li', 'ul[aria-label^="Page"] > li'],
          title: ['a[data-automation-id="jobTitle"]'],
          company: [],
          companyLink: [],
          location: ['[data-automation-id="locations"] dd'],
          remote: [],
          snippet: [],
          postedAt: ['[data-automation-id="postedOn"] dd'],
          badges: [],
          topLabel: [],
          salary: [],
          totalCount: ['[data-automation-id="jobFoundText"]'], // "OFFERTE DI LAVORO TROVATE: 736"
          pagination: [],
          paginationStatus: [],
          excludeAncestor: [],
          nextButton: ['nav[aria-label="pagination"] button[data-uxi-widget-type="stepToNextButton"]', 'nav[aria-label="pagination"] button[aria-label="next"]'],
          scrollContainer: []
        },
        detail: {
          title: ['[data-automation-id="jobPostingHeader"]'],
          company: [],
          companyLink: [],
          location: ['[data-automation-id="job-posting-details"] [data-automation-id="locations"] dd'],
          contractType: [],
          workType: [],
          postedAt: ['[data-automation-id="postedOn"] dd'],
          salary: [],
          description: ['[data-automation-id="jobPostingDescription"]'],
          requirements: [],
          benefits: []
        }
      })
    }
  ];

  const DEFAULT = SITES[0];
  const forHost = (h) => SITES.find((s) => s.hostRe.test(String(h || ''))) || null;
  const forUrl = (u) => { try { return forHost(new URL(u).hostname); } catch (e) { return null; } };
  const byId = (id) => SITES.find((s) => s.id === id) || null;
  const idOf = (s) => (s && s.id ? s.id : s);

  const resultsKey = (s) => 'results:' + idOf(s);
  const stateKey = (s) => 'scrapeState:' + idOf(s);
  const LEGACY_KEYS = ['lastResults', 'scrapeState'];
  const allCacheKeys = () => SITES.flatMap((s) => [resultsKey(s), stateKey(s)]);
  const hostList = () => SITES.map((s) => s.label + ' (' + s.matches.map((m) => m.replace(/^https:\/\/|\/\*$/g, '')).join(', ') + ')');

  /**
   * Sposta i vecchi `lastResults`/`scrapeState` (un solo slot, scritto solo da StepStone)
   * nelle chiavi per-sito. Idempotente. `area` = chrome.storage.local.
   */
  async function migrateFlatKeys(area) {
    const old = await area.get(LEGACY_KEYS);
    if (!old.lastResults && !old.scrapeState) return false;
    const site = forUrl(old.lastResults && old.lastResults.meta && old.lastResults.meta.pageUrl) || DEFAULT;
    const cur = await area.get([resultsKey(site), stateKey(site)]);
    const put = {};
    if (old.lastResults && !cur[resultsKey(site)]) {
      const r = old.lastResults;
      put[resultsKey(site)] = { ...r, meta: { ...(r.meta || {}), siteId: (r.meta && r.meta.siteId) || site.id, siteLabel: (r.meta && r.meta.siteLabel) || site.label } };
    }
    if (old.scrapeState && !cur[stateKey(site)]) put[stateKey(site)] = old.scrapeState;
    if (Object.keys(put).length) await area.set(put);
    await area.remove(LEGACY_KEYS);
    return true;
  }

  /** Tetto tecnico di pagine (o clic su «mostra altri») con l'opzione «Senza limite di pagine». */
  const UNLIMITED_PAGES = 200;

  const api = { SITES, DEFAULT, LEGACY_KEYS, UNLIMITED_PAGES, mergeSelectors, forHost, forUrl, byId, resultsKey, stateKey, allCacheKeys, hostList, migrateFlatKeys, extractReduxState, extractInlineObject };
  root.SSSites = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
