// Test LinkedIn:
//  - dettaglio e lista sulle pagine salvate reali (linkedin-job-detail-page.html, linkedin-result-frame.html);
//  - lettura guidata (scorri + "Avanti") su liste SINTETICHE e su una lista ricavata dalla pagina vera.
// Uso: cd extension/test && node linkedin.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { FIXTURES: FX, fixturePath, readFixture, skip } = require('./fixtures.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const Content = require('../content.js');
const Sites = require('../sites.js');
const Companies = require('../companies.js');

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('  ✓', name); };

const DETAIL_URL = 'https://www.linkedin.com/jobs/view/4446202363/';
const SEARCH_URL = 'https://www.linkedin.com/jobs/search/?keywords=Azure';

// ---------------------------------------------------------------
// Pagine salvate
// ---------------------------------------------------------------
const detailTests = async () => {
  if (!fixturePath(FX.linkedin.detail)) return skip(FX.linkedin.detail);
  const doc = new JSDOM(readFixture(FX.linkedin.detail), { url: DETAIL_URL }).window.document;
  const w = [];
  const d = Content.parseDetail(doc, w, DETAIL_URL);

  await test('dettaglio: riconosciuto come pagina di dettaglio e sito linkedin', () => {
    assert.equal(Content.detectPageType(doc, DETAIL_URL), 'detail');
    assert.equal(Content.activeSite().id, 'linkedin');
  });

  await test('dettaglio: titolo/azienda/luogo/data/contratto/modalità', () => {
    assert.equal(d.title, 'Google Cloud Architect Specialist');
    assert.equal(d.company, 'BIP');
    assert.equal(d.location, 'Roma, Lazio, Italia');
    assert.equal(d.postedAt, '3 mesi fa');
    assert.equal(d.contractType, 'A tempo pieno');
    assert.equal(d.workType, 'In sede');
    assert.equal(d.salary, '');
    assert.equal(d.currency, '');
  });

  await test('dettaglio: descrizione completa, senza intestazione e senza "… altro"', () => {
    assert.ok(d.description.length > 3000, String(d.description.length));
    assert.match(d.description, /^Entra nel nostro mondo/);
    assert.match(d.description, /Cloud Architect Specialist/);
    assert.doesNotMatch(d.description, /Informazioni sull’offerta di lavoro/);
    assert.doesNotMatch(d.description, /altro$/);
    assert.deepEqual(w, []);
  });

  await test('dettaglio: scheda azienda (profilo LinkedIn, settore, dimensione)', () => {
    const c = d.companyInfo;
    assert.equal(c.id, 'bip-global');
    assert.equal(c.name, 'BIP');
    assert.equal(c.url, 'https://www.linkedin.com/company/bip-global/');
    assert.deepEqual(c.industries, ['Consulenza e servizi aziendali']);
    assert.equal(c.industriesFromCompany, true);
    assert.equal(c.employees, '5001-10000 dipendenti');
  });

  await test('dettaglio: URL /jobs/view/ vince anche se la pagina contiene altre card', () => {
    assert.equal(Content.detectPageType(doc, 'https://www.linkedin.com/jobs/view/4446202363/?trk=x'), 'detail');
  });
};

const searchPageTests = async () => {
  if (!fixturePath(FX.linkedin.page)) return skip(FX.linkedin.page);
  const url = 'https://www.linkedin.com/jobs/search/?currentJobId=4475063527&keywords=Azure';
  const doc = new JSDOM(readFixture(FX.linkedin.page), { url }).window.document;

  await test('pagina di ricerca salvata senza lista (iframe non incluso): "other", nessuna eccezione, avviso chiaro', () => {
    assert.equal(Content.detectPageType(doc, url), 'other');
    const w = [];
    assert.deepEqual(Content.parseResultCards(doc, url, w), []);
    assert.match(w.join(' '), /Nessuna card trovata.*LinkedIn/);
  });
};

const frameTests = async () => {
  if (!fixturePath(FX.linkedin.resultFrame)) return skip(FX.linkedin.resultFrame);
  const html = readFixture(FX.linkedin.resultFrame);
  const doc = new JSDOM(html, { url: SEARCH_URL }).window.document;

  await test('lista reale: riconosciuta come risultati; 25 card di cui 10 caricate e 15 segnaposto ignorati', () => {
    assert.equal(Content.detectPageType(doc, SEARCH_URL), 'results');
    assert.equal(doc.querySelectorAll('li[data-occludable-job-id]').length, 25);
    const w = [];
    const jobs = Content.parseResultCards(doc, SEARCH_URL, w);
    assert.equal(jobs.length, 10);
    assert.deepEqual(w, ['15 card non ancora caricate (segnaposto) ignorate.']);
  });

  await test('lista reale: ID, titolo (una sola volta), azienda, luogo, modalità, data, URL canonico', () => {
    const jobs = Content.parseResultCards(doc, SEARCH_URL, []);
    const j = jobs[0];
    assert.equal(j.id, '4466910737');
    assert.equal(j.title, 'Azure Engineer');
    assert.equal(j.company, 'Proxima Group');
    assert.equal(j.location, 'Roma, Lazio, Italia');
    assert.equal(j.remote, 'Da remoto');
    assert.equal(j.url, 'https://www.linkedin.com/jobs/view/4466910737/');
    assert.equal(jobs[1].postedAt, '2026-09-04');
    assert.equal(jobs[1].remote, 'In sede');
    assert.equal(jobs[3].remote, 'Ibrido');
    assert.equal(new Set(jobs.map((x) => x.id)).size, 10);
    for (const x of jobs) {
      assert.ok(x.title && x.company && x.location, JSON.stringify(x));
      assert.doesNotMatch(x.location, /\(/, 'modalità tolta dal luogo');
      assert.doesNotMatch(x.title, /^(.+?)\s*\1$/, 'nessun titolo raddoppiato: ' + x.title);
    }
  });

  await test('lista reale: pagina corrente/totale e pulsante "Avanti" giusto (non quello del pannello di dettaglio)', () => {
    assert.deepEqual(Content.readPageInfo(doc), { current: 1, total: 13 });
    const b = Content.nextButton(doc);
    assert.equal(b.getAttribute('aria-label'), 'Visualizza pagina successiva');
    assert.ok(b.closest('.jobs-search-pagination'));
    const decoys = [...doc.querySelectorAll('button[aria-label*="Avanti"]')];
    assert.ok(decoys.length >= 1 && decoys.every((d) => d !== b), 'esiste un pulsante "Avanti" esca nel pannello di dettaglio');
  });

  await test('lista reale: aziende dalle 10 card (senza link azienda: raggruppate per nome)', () => {
    const jobs = Content.parseResultCards(doc, SEARCH_URL, []);
    const rows = Companies.buildCompanies(jobs, 'www.linkedin.com');
    assert.equal(rows.length, 10);
    assert.ok(rows.every((r) => r.country === 'Italia' && r.city === 'Roma'));
  });
};

// ---------------------------------------------------------------
// Lettura guidata
// ---------------------------------------------------------------
/** Collega chrome.*, fetch e il content script a una finestra jsdom; ritorna gli strumenti per il test. */
function wire(dom, { profile = { skills: 'cloud architect' }, enrichHtml = null } = {}) {
  const w = dom.window;
  const store = { profile };
  let listener;
  const fetched = [];
  let inFlight = 0, maxInFlight = 0;
  const states = []; // ogni stato scritto, per verificare i testi di avanzamento
  w.chrome = {
    storage: { local: {
      get: async (k) => Object.fromEntries([].concat(k).map((x) => [x, store[x]])),
      set: async (o) => {
        Object.assign(store, JSON.parse(JSON.stringify(o)));
        for (const [k, v] of Object.entries(o)) if (k.startsWith('scrapeState:')) states.push(JSON.parse(JSON.stringify(v)));
      }
    } },
    runtime: { onMessage: { addListener: (fn) => { listener = fn; } } }
  };
  w.fetch = async (u) => {
    fetched.push(u);
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await sleep(40);
    inFlight--;
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => enrichHtml || '' };
  };
  ['selectors.js', 'sites.js', 'match.js', 'companies.js', 'content.js'].forEach((f) => w.eval(read(f)));
  const send = (msg) => { let r; listener(msg, null, (x) => { r = JSON.parse(JSON.stringify(x)); }); return r; };
  const finished = async () => {
    const t0 = Date.now();
    while (!(store['scrapeState:linkedin'] && ['done', 'error'].includes(store['scrapeState:linkedin'].status))) {
      if (Date.now() - t0 > 30000) throw new Error('timeout');
      await sleep(15);
    }
    return store['scrapeState:linkedin'];
  };
  return { w, doc: w.document, store, send, finished, fetched, states, maxInFlight: () => maxInFlight };
}

const card = (id, title, company, loc) =>
  `<li data-occludable-job-id="${id}"><div class="job-card-container">` +
  `<a class="job-card-container__link job-card-list__title--link" href="/jobs/view/${id}/?trk=abc"><span aria-hidden="true"><strong>${title}</strong></span><span class="visually-hidden">${title}</span></a>` +
  `<div class="artdeco-entity-lockup__subtitle"><span>${company}</span></div>` +
  `<div class="artdeco-entity-lockup__caption"><ul><li><span>${loc}</span></li></ul></div>` +
  `<time datetime="2026-09-30">3 giorni fa</time></div></li>`;

/**
 * Pagina finta (markup come quello reale) con `pages` pagine da 3 card. "Avanti" cambia la lista (se `works`),
 * aggiorna "Pagina N di M" (salvo `noStatus`) e si disattiva sull'ultima. Un pulsante esca "Foto dell'azienda - Avanti"
 * fuori dalla paginazione non deve mai essere cliccato. `inFrame`: la lista sta in un iframe, come su LinkedIn.
 */
function boot({ pages = 3, works = true, startUrl = SEARCH_URL, enrichHtml = null, startPage = 1, noStatus = false, inFrame = false, profile } = {}) {
  const pageCards = (p) => [1, 2, 3].map((k) => card(4000000 + p * 10 + k, `Cloud Architect ${p}-${k}`, k === 3 ? 'Beta Srl' : 'Acme Spa',
    k === 1 ? 'Roma, Lazio, Italia (In sede)' : 'Milano, Lombardia, Italia')).join('');
  const status = (p) => (noStatus ? '' : `Pagina ${p} di ${pages}`);
  const listHtml = `<div class="jobs-search-results-list__subtitle"><span>${pages * 3} risultati</span></div>
    <div class="scaffold-layout__list"><ul id="list">${pageCards(startPage)}</ul></div>
    <div class="jobs-search-pagination"><span id="pgstatus">${status(startPage)}</span>
      <button class="artdeco-button jobs-search-pagination__button jobs-search-pagination__button--next" aria-label="Visualizza pagina successiva">Avanti</button></div>
    <button id="decoy" aria-label="Foto dell’azienda - Avanti">Avanti</button>`;
  const dom = new JSDOM(inFrame ? '<html><body><iframe data-testid="interop-iframe"></iframe></body></html>' : `<html><body><main>${listHtml}</main></body></html>`,
    { url: startUrl, runScripts: 'outside-only' });
  const inner = inFrame ? dom.window.document.querySelector('iframe').contentDocument : dom.window.document;
  if (inFrame) inner.body.innerHTML = listHtml;

  let page = startPage;
  const next = inner.querySelector('.jobs-search-pagination__button--next');
  next.addEventListener('click', () => {
    if (!works) return;
    page++;
    inner.getElementById('list').innerHTML = pageCards(page);
    inner.getElementById('pgstatus').textContent = status(page);
    if (page >= pages) next.disabled = true;
  });
  const decoy = { clicked: false };
  inner.getElementById('decoy').addEventListener('click', () => { decoy.clicked = true; });

  const t = wire(dom, { enrichHtml, profile });
  return { ...t, inner, decoy };
}

const FAST = { _timing: { scroll: 1, wait: 300, next: 50 }, _pause: [1, 5] };
const OPTS = { concurrency: 5, enrich: false, companyDetails: false, highlight: true, ...FAST };

const drivingTests = async () => {
  await test('guidata: 3 pagine → 9 annunci, ID, URL canonici, luogo/modalità separati, mai il pulsante esca', async () => {
    const b = boot();
    assert.equal(b.send({ type: 'PING' }).pageType, 'results');
    assert.equal(b.send({ type: 'SCRAPE', options: OPTS }).ok, true);
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    assert.deepEqual(Object.keys(b.store).sort(), ['profile', 'results:linkedin', 'scrapeState:linkedin']);
    const r = b.store['results:linkedin'];
    assert.equal(r.meta.siteId, 'linkedin');
    assert.equal(r.meta.siteLabel, 'LinkedIn');
    assert.equal(r.meta.totalResults, 9);
    assert.deepEqual(r.meta.pagesScraped, [1, 3]);
    assert.deepEqual(r.meta.pagesFailed, []);
    assert.equal(r.jobs.length, 9);
    assert.equal(new Set(r.jobs.map((j) => j.id)).size, 9);
    const j = r.jobs.find((x) => x.id === '4000011');
    assert.equal(j.title, 'Cloud Architect 1-1', 'titolo letto una sola volta (niente testo per screen reader)');
    assert.equal(j.company, 'Acme Spa');
    assert.equal(j.location, 'Roma, Lazio, Italia');
    assert.equal(j.remote, 'In sede');
    assert.equal(j.url, 'https://www.linkedin.com/jobs/view/4000011/');
    assert.equal(j.currency, '');
    assert.deepEqual(r.companies.map((c) => c.name).sort(), ['Acme Spa', 'Beta Srl']);
    assert.equal(b.fetched.length, 0, 'nessun fetch delle altre pagine');
    assert.equal(b.decoy.clicked, false, 'il pulsante "Foto dell\'azienda - Avanti" non va cliccato');
  });

  await test('guidata: corrispondenza col profilo e badge sulla pagina corrente (findCard), rimossi con CLEAR_HIGHLIGHT', async () => {
    const b = boot();
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.ok(r.jobs.every((j) => j.match && j.match.score != null));
    assert.ok(b.doc.querySelectorAll('li[data-occludable-job-id] .ss-match-badge').length >= 1);
    b.send({ type: 'CLEAR_HIGHLIGHT' });
    assert.equal(b.doc.querySelectorAll('.ss-match-badge').length, 0);
    assert.equal(b.doc.querySelectorAll('[data-ss-level]').length, 0);
  });

  await test('guidata nell\'iframe: lista letta dall\'iframe, badge con stili propri e rimossi', async () => {
    const b = boot({ inFrame: true });
    assert.equal(b.send({ type: 'PING' }).pageType, 'results');
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 9);
    assert.deepEqual(r.meta.pagesScraped, [1, 3]);
    assert.equal(b.doc.querySelectorAll('.ss-match-badge').length, 0, 'nessun badge nel documento esterno');
    assert.ok(b.inner.getElementById('ss-badge-style'), 'stili dei badge iniettati nell\'iframe');
    assert.ok(b.inner.querySelectorAll('li[data-occludable-job-id] .ss-match-badge').length >= 1);
    assert.equal(b.decoy.clicked, false);
    b.send({ type: 'CLEAR_HIGHLIGHT' });
    assert.equal(b.inner.querySelectorAll('.ss-match-badge').length, 0);
  });

  await test('guidata: pagina corrente e totale dal sito ("Pagina 2 di 4") → si parte dalla 2', async () => {
    const b = boot({ startPage: 2, pages: 4 });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.deepEqual(r.meta.pagesScraped, [2, 4]);
    assert.equal(r.jobs.length, 3 * 3);
  });

  await test('guidata: senza "Pagina N di M" si usa il parametro start (start=25 → pagina 2)', async () => {
    const b = boot({ noStatus: true, startUrl: SEARCH_URL + '&start=25', pages: 3 });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    assert.deepEqual(b.store['results:linkedin'].meta.pagesScraped, [2, 4]);
  });

  await test('guidata: "Avanti" che non cambia la lista → timeout segnalato, risultati parziali', async () => {
    const b = boot({ works: false });
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done');
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 3);
    assert.deepEqual(r.meta.pagesFailed, [2]);
    assert.match(r.meta.warnings.join(' '), /Pagina 2: la lista non è cambiata/);
  });

  await test('guidata: Ferma interrompe e mantiene quanto raccolto', async () => {
    const b = boot({ pages: 10 });
    b.send({ type: 'SCRAPE', options: { ...OPTS, _pause: [120, 120] } });
    await sleep(150);
    b.send({ type: 'CANCEL' });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.equal(r.meta.cancelled, true);
    assert.ok(r.jobs.length >= 3 && r.jobs.length < 30, String(r.jobs.length));
  });

  await test('guidata: tetto di pagine del sito (maxPages = 40)', async () => {
    const b = boot({ pages: 60 });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.equal(r.meta.pagesScraped[1], 40);
    assert.equal(r.jobs.length, 40 * 3);
    assert.match(r.meta.warnings.join(' '), /Lette 40 pagine/);
    assert.match(r.meta.warnings.join(' '), /Senza limite di pagine/, 'l\'avviso suggerisce l\'opzione');
    const last = b.states.filter((x) => x.status === 'running').pop();
    assert.match(last.text, /^Pagina 40 di 40 \(limite; la ricerca ne ha 60\)/);
  });

  await test('guidata «Senza limite di pagine»: oltre le 40 pagine fino all\'ultima, nessun avviso di limite', async () => {
    const b = boot({ pages: 60 });
    b.send({ type: 'SCRAPE', options: { ...OPTS, unlimited: true } });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.deepEqual(r.meta.pagesScraped, [1, 60]);
    assert.equal(r.jobs.length, 60 * 3);
    assert.doesNotMatch(r.meta.warnings.join(' '), /limite/);
  });

  await test('guidata «Senza limite di pagine»: resta il tetto tecnico (UNLIMITED_PAGES)', async () => {
    const b = boot({ pages: 30 });
    b.w.SSSites.UNLIMITED_PAGES = 12;
    b.send({ type: 'SCRAPE', options: { ...OPTS, unlimited: true } });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.equal(r.meta.pagesScraped[1], 12);
    assert.match(r.meta.warnings.join(' '), /Lette 12 pagine/);
    assert.doesNotMatch(r.meta.warnings.join(' '), /Attiva «Senza limite/);
  });

  await test('guidata: avanzamento "Pagina N di M · K annunci su ~T" col totale dichiarato dal sito', async () => {
    const b = boot({ pages: 3 });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const texts = b.states.filter((x) => x.status === 'running').map((x) => x.text);
    assert.deepEqual(texts, ['Pagina 1 di 3 · 0 annunci su ~9…', 'Pagina 2 di 3 · 3 annunci su ~9…', 'Pagina 3 di 3 · 6 annunci su ~9…']);
    const run = b.states.filter((x) => x.status === 'running');
    assert.deepEqual(run.map((x) => [x.done, x.total]), [[1, 3], [2, 3], [3, 3]]);
  });

  await test('senza lista nella pagina o su un dettaglio: SCRAPE rifiutato (NOT_RESULTS_PAGE)', async () => {
    const b = boot();
    b.doc.getElementById('list').innerHTML = '';
    assert.deepEqual(b.send({ type: 'SCRAPE', options: OPTS }), { ok: false, error: 'NOT_RESULTS_PAGE' });
    const d = boot({ startUrl: DETAIL_URL });
    assert.deepEqual(d.send({ type: 'SCRAPE', options: OPTS }), { ok: false, error: 'NOT_RESULTS_PAGE' });
  });

  if (fixturePath(FX.linkedin.resultFrame)) {
    await test('lista REALE, 2 pagine: segnaposto ignorati, "Avanti" giusto, totale 313 risultati', async () => {
      const dom = new JSDOM(readFixture(FX.linkedin.resultFrame), { url: SEARCH_URL, runScripts: 'outside-only' });
      const d = dom.window.document;
      const ul = d.querySelector('.scaffold-layout__list ul') || d.querySelector('li[data-occludable-job-id]').parentElement;
      const filled = [...ul.querySelectorAll('li[data-occludable-job-id]')].filter((l) => l.querySelector('.job-card-container'));
      const nextBtn = d.querySelector('.jobs-search-pagination button.jobs-search-pagination__button--next');
      const decoy = d.querySelector('button[aria-label*="Foto"]');
      let decoyClicked = false;
      if (decoy) decoy.addEventListener('click', () => { decoyClicked = true; });
      const setStatus = (p) => {
        const walker = d.createTreeWalker(d.querySelector('.jobs-search-pagination'), 4);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) t.nodeValue = t.nodeValue.replace(/Pagina \d+ di 13/, `Pagina ${p} di 13`);
      };
      nextBtn.addEventListener('click', () => {
        // pagina 2: le stesse card piene con ID diversi, senza segnaposto
        ul.innerHTML = '';
        for (const l of filled) {
          const c = l.cloneNode(true);
          const id = String(parseInt(l.getAttribute('data-occludable-job-id'), 10) + 1000);
          c.setAttribute('data-occludable-job-id', id);
          c.querySelectorAll('[data-job-id]').forEach((e) => e.setAttribute('data-job-id', id));
          c.querySelectorAll('a[href*="/jobs/view/"]').forEach((a) => a.setAttribute('href', `/jobs/view/${id}/`));
          ul.appendChild(c);
        }
        setStatus(2);
        nextBtn.disabled = true;
      });
      const b = wire(dom);
      assert.equal(b.send({ type: 'PING' }).pageType, 'results');
      assert.equal(b.send({ type: 'SCRAPE', options: OPTS }).ok, true);
      const st = await b.finished();
      assert.equal(st.status, 'done', st.text);
      const r = b.store['results:linkedin'];
      assert.equal(r.jobs.length, 20);
      assert.equal(new Set(r.jobs.map((j) => j.id)).size, 20);
      assert.deepEqual(r.meta.pagesScraped, [1, 2]);
      assert.equal(r.meta.totalResults, 313);
      assert.ok(r.meta.warnings.includes('15 card non ancora caricate (segnaposto) ignorate.'), r.meta.warnings.join(' | '));
      assert.ok(r.jobs.every((j) => j.title && j.company && j.location));
      assert.equal(decoyClicked, false);
    });
  } else skip(FX.linkedin.resultFrame + ' (test end-to-end sulla lista reale)');

  if (fixturePath(FX.linkedin.detail)) {
    await test('guidata + dati aziende: un dettaglio per azienda, in parallelo entro la concorrenza richiesta, link LinkedIn dell\'azienda', async () => {
      const b = boot({ pages: 1, enrichHtml: readFixture(FX.linkedin.detail) });
      b.send({ type: 'SCRAPE', options: { ...OPTS, companyDetails: true, concurrency: 10 } });
      const st = await b.finished();
      assert.equal(st.status, 'done', st.text);
      assert.equal(b.fetched.length, 2, 'due aziende (Acme, Beta) → due dettagli');
      assert.ok(b.maxInFlight() <= 10, 'in volo: ' + b.maxInFlight());
      assert.ok(b.fetched.every((u) => /^https:\/\/www\.linkedin\.com\/jobs\/view\/\d+\/$/.test(u)), b.fetched.join(' '));
      const r = b.store['results:linkedin'];
      const acme = r.companies.find((c) => c.name === 'Acme Spa');
      assert.equal(acme.linkedin, 'https://www.linkedin.com/company/bip-global/');
      assert.equal(acme.businessDesc, 'Consulenza e servizi aziendali');
      assert.equal(acme.country, 'Italia', 'dall\'ultima parte del luogo');
      assert.equal(acme.city, 'Roma');
    });
  }
};

// ---------------------------------------------------------------
// Nuova interfaccia SDUI (/jobs/search-results/): markup sintetico ricavato dall'analisi della pagina reale
// (componentkey, data-testid, titolo duplicato per screen reader, card senza link, paginazione data-testid).
// ---------------------------------------------------------------
const SDUI_URL = 'https://www.linkedin.com/jobs/search-results/?keywords=%22Cloud%20Engineer%22&geoId=105773754';

const VARIANTS = [
  { loc: 'Bucarest, Romania (In sede)', verified: true, meta: [['Pubblicata 2 settimane fa', '2 settimane fa'], ['·'], ['Candidatura semplice']] },
  { loc: 'Bucarest', verified: false, meta: [['Visualizzata']] },
  { loc: 'Cluj-Napoca, Romania (Ibrido)', verified: true, meta: [['Pubblicata 3 giorni fa', '3 giorni fa'], ['·'], ['Invia una delle prime candidature']] },
  { loc: 'Romania (Da remoto)', verified: false, meta: [['Promossa']] }
];
const sduiId = (p, k) => String(4484700000 + p * 100 + k);

/** Card SDUI: wrapper esterno role="button" + interno con lo stesso componentkey. `empty` = card non ancora disegnata. */
function sduiCard(id, k, { empty = false } = {}) {
  const key = `job-card-component-ref-${id}`;
  if (empty) return `<div role="button" tabindex="0" componentkey="${key}"><div componentkey="${key}"></div></div>`;
  const v = VARIANTS[k % VARIANTS.length];
  const title = `Cloud Engineer ${id}`;
  const sr = v.verified ? `${title} (offerta di lavoro verificata)` : title;
  const meta = v.meta.map((texts) => `<p>${texts.map((t, i) => `<span${i ? ' aria-hidden="true"' : ''}>${t}</span>`).join('')}</p>`).join('');
  return `<div role="button" tabindex="0" componentkey="${key}"><div componentkey="${key}" class="ifxkpo ifxjgs">` +
    `<figure aria-hidden="true"><svg></svg><img src="https://media.licdn.com/dms/image/company-logo_100_100/x.png"></figure>` +
    `<div><p><span class="a1b2">${sr}</span><span aria-hidden="true">${title}</span></p>` +
    `<p>${k % 2 ? 'ENGIE Romania' : 'ThunderSoft'}</p><p>${v.loc}</p>` +
    `<button aria-label="Ignora offerta di lavoro ${title}"><svg></svg></button></div>` +
    `<div>${meta}</div></div></div><div class="sep"></div>`;
}

const sduiCards = (p, n, from = 0) => Array.from({ length: n - from }, (_, i) => sduiCard(sduiId(p, from + i), from + i)).join('');

/** Pagina SDUI: conteggio, lista scrollabile, paginazione; "Avanti" decoy nel pannello di dettaglio. */
function sduiHtml({ total, cards, next = true, buttons = 2 }) {
  const ind = Array.from({ length: buttons }, (_, i) => `<li><button data-testid="pagination-indicator-${i}">${i + 1}</button></li>`).join('');
  return `<html><head><title>Ricerca | LinkedIn</title></head><body><main>
    <div class="x1"><div class="x2"><p>${total == null ? 'Ricerca' : total + ' risultati'}</p></div></div>
    <div componentkey="SearchResultsMainContent"><div data-testid="lazy-column">${cards}</div>
      <div><ul data-testid="pagination-controls-list">${ind}</ul>
        <button data-testid="pagination-controls-prev-button-hidden">Indietro</button>
        ${next ? '<button data-testid="pagination-controls-next-button-visible">Avanti</button>' : ''}</div></div>
    <div><div componentkey="JobMatchRef_${sduiId(1, 0)}"></div><button id="decoy" aria-label="Foto dell’azienda - Avanti">Avanti</button>
      <div data-testid="expandable-text-box"><p>Descrizione</p></div></div>
  </main></body></html>`;
}

const sduiParseTests = async () => {
  const doc = new JSDOM(sduiHtml({ total: 249, cards: sduiCards(1, 25) }), { url: SDUI_URL }).window.document;
  const li = Sites.byId('linkedin');

  await test('SDUI: riconosciuta come risultati; 25 annunci unici dai 50 nodi annidati, nessun avviso', () => {
    assert.equal(Content.detectPageType(doc, SDUI_URL), 'results');
    assert.equal(Content.activeSite().id, 'linkedin');
    assert.equal(doc.querySelectorAll('[componentkey^="job-card-component-ref-"]').length, 50);
    const w = [];
    const jobs = Content.parseResultCards(doc, SDUI_URL, w);
    assert.equal(jobs.length, 25);
    assert.equal(new Set(jobs.map((j) => j.id)).size, 25);
    assert.deepEqual(w, []);
  });

  await test('SDUI: titolo una sola volta e senza "verificata", azienda, luogo/modalità, data, badge, URL dall\'ID', () => {
    const jobs = Content.parseResultCards(doc, SDUI_URL, []);
    const [a, b, c, d] = jobs;
    assert.equal(a.id, sduiId(1, 0));
    assert.equal(a.title, `Cloud Engineer ${a.id}`);
    assert.equal(a.verified, true);
    assert.equal(a.company, 'ThunderSoft');
    assert.equal(a.location, 'Bucarest, Romania');
    assert.equal(a.remote, 'In sede');
    assert.equal(a.postedAt, '2 settimane fa');
    assert.deepEqual(a.badges, ['Candidatura semplice']);
    assert.equal(a.url, `https://www.linkedin.com/jobs/view/${a.id}/`);

    assert.equal(b.company, 'ENGIE Romania');
    assert.equal(b.location, 'Bucarest');
    assert.equal(b.remote, '');
    assert.equal(b.postedAt, '', '"Visualizzata" sostituisce la data');
    assert.deepEqual(b.badges, ['Visualizzata']);
    assert.equal(b.verified, undefined);

    assert.equal(c.remote, 'Ibrido');
    assert.equal(c.postedAt, '3 giorni fa');
    assert.deepEqual(c.badges, ['Tra i primi candidati']);
    assert.equal(d.location, 'Romania');
    assert.equal(d.remote, 'Da remoto');
    assert.deepEqual(d.badges, ['Promossa']);
    for (const j of jobs) {
      assert.doesNotMatch(j.title, /verificata|\n/);
      assert.doesNotMatch(j.location, /\(/);
    }
  });

  await test('SDUI: totale risultati dal testo di <main> ("249 risultati", "1.234 risultati", "1,000+ results")', () => {
    assert.equal(li.totalResults(doc), 249);
    const mk = (t) => new JSDOM(`<main><div><span>${t}</span></div><p>12 giorni fa</p></main>`).window.document;
    assert.equal(li.totalResults(mk('1.234 risultati')), 1234);
    assert.equal(li.totalResults(mk('1,000+ results')), 1000);
    assert.equal(li.totalResults(mk('Nessun conteggio')), null);
  });

  await test('SDUI: titolo dal solo testo per screen reader o dall\'aria-label di "Ignora"; card vuote ignorate con avviso', () => {
    const only = `<div role="button" componentkey="job-card-component-ref-111"><div componentkey="job-card-component-ref-111">` +
      `<p><span>Azure Specialist (offerta di lavoro verificata)</span></p><p>ENGIE Romania</p><p>Bucarest</p></div></div>`;
    const aria = `<div role="button" componentkey="job-card-component-ref-222"><div componentkey="job-card-component-ref-222">` +
      `<p><span> </span></p><p>Acme</p><p>Roma</p><button aria-label="Ignora offerta di lavoro DevOps Engineer"></button></div></div>`;
    const d2 = new JSDOM(sduiHtml({ total: 3, cards: only + aria + sduiCard('333', 0, { empty: true }) }), { url: SDUI_URL }).window.document;
    const w = [];
    const jobs = Content.parseResultCards(d2, SDUI_URL, w);
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].title, 'Azure Specialist');
    assert.equal(jobs[0].verified, true);
    assert.equal(jobs[1].title, 'DevOps Engineer');
    assert.deepEqual(w, ['1 card non ancora caricate (segnaposto) ignorate.']);
  });

  await test('SDUI: findCard → card esterna (role="button"); "Avanti" della paginazione, non quello del dettaglio', () => {
    const c = li.findCard(doc, sduiId(1, 3));
    assert.equal(c.getAttribute('role'), 'button');
    assert.equal(Content.nextButton(doc).getAttribute('data-testid'), 'pagination-controls-next-button-visible');
    assert.equal(Content.readPageInfo(doc), null, 'nessun "Pagina N di M": si usa ?start=');
  });
};

/**
 * Pagina SDUI viva: `sizes[i]` card alla pagina i+1. "Avanti" sostituisce la lista e sparisce sull'ultima pagina.
 * `lazy`: all'inizio la colonna ha solo 10 card, le altre arrivano scorrendo lo scroller in fondo.
 */
function bootSdui({ sizes = [25, 25, 10], startPage = 1, startUrl = SDUI_URL, lazy = false, enrichHtml = null, total, buttons, pinned = '', dropNextAt = 0 } = {}) {
  if (total === undefined) total = sizes.reduce((a, b) => a + b, 0) + (pinned ? 1 : 0); // null = nessun "N risultati"
  const n = (p) => sizes[p - 1];
  const pin = pinned ? sduiCard(pinned, 1) : ''; // `pinned`: annuncio promosso ripetuto in cima a ogni pagina
  const dom = new JSDOM(sduiHtml({ total, buttons, cards: pin + sduiCards(startPage, lazy ? 10 : n(startPage)), next: startPage < sizes.length }),
    { url: startUrl, runScripts: 'outside-only' });
  const d = dom.window.document;
  const col = d.querySelector('[data-testid="lazy-column"]');
  const sc = d.querySelector('[componentkey="SearchResultsMainContent"]');
  let page = startPage, scrolls = 0;
  if (lazy) {
    Object.defineProperty(sc, 'scrollHeight', { get: () => 5000 });
    Object.defineProperty(sc, 'scrollTop', {
      get: () => 0,
      set(v) { if (v > 0) { scrolls++; if (col.children.length / 2 < n(page)) col.insertAdjacentHTML('beforeend', sduiCards(page, n(page), col.children.length / 2)); } }
    });
  }
  // `dropNextAt`: da quella pagina "Avanti" sparisce anche se ci sono altre pagine (restano i pulsanti numerati)
  const btn = d.querySelector('[data-testid="pagination-controls-next-button-visible"]');
  const go = (p) => {
    page = p;
    col.innerHTML = pin + sduiCards(page, n(page));
    if (btn && (page >= sizes.length || (dropNextAt && page >= dropNextAt))) btn.remove();
  };
  if (btn) btn.addEventListener('click', () => go(page + 1));
  d.querySelectorAll('[data-testid^="pagination-indicator-"]').forEach((b) => b.addEventListener('click', () => go(parseInt(b.textContent, 10))));
  const decoy = { clicked: false };
  d.getElementById('decoy').addEventListener('click', () => { decoy.clicked = true; });
  const t = wire(dom, { enrichHtml });
  return { ...t, decoy, scrolls: () => scrolls };
}

const sduiDrivingTests = async () => {
  await test('SDUI guidata: 3 pagine (25+25+10) → 60 annunci, totale dal testo, "Avanti" via data-testid, nessun fetch', async () => {
    const b = bootSdui();
    assert.equal(b.send({ type: 'PING' }).pageType, 'results');
    assert.equal(b.send({ type: 'SCRAPE', options: OPTS }).ok, true);
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 60);
    assert.equal(new Set(r.jobs.map((j) => j.id)).size, 60);
    assert.equal(r.meta.totalResults, 60);
    assert.deepEqual(r.meta.pagesScraped, [1, 3]);
    assert.deepEqual(r.meta.pagesFailed, []);
    assert.deepEqual(r.meta.warnings, []);
    assert.ok(r.jobs.every((j) => j.title && j.company && j.location && /\/jobs\/view\/\d+\/$/.test(j.url)));
    assert.equal(b.fetched.length, 0);
    assert.equal(b.decoy.clicked, false);
    assert.ok(b.doc.querySelectorAll('div[role="button"] > .ss-match-badge').length >= 1, 'badge sulla card esterna');
    b.send({ type: 'CLEAR_HIGHLIGHT' });
    assert.equal(b.doc.querySelectorAll('.ss-match-badge').length, 0);
  });

  await test('SDUI guidata: pagine stimate dal conteggio e dalle card lette, aggiornate a ogni pagina', async () => {
    const b = bootSdui();
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const texts = b.states.filter((x) => x.status === 'running').map((x) => x.text);
    assert.deepEqual(texts, ['Pagina 1 di ~3 · 0 annunci su ~60…', 'Pagina 2 di ~3 · 25 annunci su ~60…', 'Pagina 3 di ~3 · 50 annunci su ~60…']);
  });

  await test('SDUI guidata: pagine con meno card del previsto → la stima cresce invece di restare bassa', async () => {
    // 7 card a pagina: con 25 fissi la stima sarebbe ceil(28/25) = 2, ma le pagine sono 4
    const b = bootSdui({ sizes: [7, 7, 7, 7] });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const texts = b.states.filter((x) => x.status === 'running').map((x) => x.text);
    assert.deepEqual(texts.slice(1), ['Pagina 2 di ~4 · 7 annunci su ~28…', 'Pagina 3 di ~4 · 14 annunci su ~28…', 'Pagina 4 di ~4 · 21 annunci su ~28…']);
    assert.equal(b.store['results:linkedin'].jobs.length, 28);
  });

  await test('SDUI guidata: senza conteggio si usano i pulsanti numerati; stima superata → totale ignoto, mai "N di N" con altre pagine', async () => {
    const b = bootSdui({ sizes: [25, 25, 25, 10], total: null, buttons: 2 });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const run = b.states.filter((x) => x.status === 'running');
    // sull'ultima pagina "Avanti" non c'è più: la pagina corrente è l'ultima
    assert.deepEqual(run.map((x) => x.text), ['Pagina 1 di ~2 · 0 annunci…', 'Pagina 2 · 25 annunci…', 'Pagina 3 · 50 annunci…', 'Pagina 4 di ~4 · 75 annunci…']);
    assert.deepEqual(run.slice(1).map((x) => x.total), [null, null, 4], 'barra senza percentuale finché il totale è ignoto');
    assert.equal(b.store['results:linkedin'].jobs.length, 85);
  });

  await test('SDUI guidata: più di ~1000 risultati → stima entro il tetto di LinkedIn e avviso finale con i filtri', async () => {
    const b = bootSdui({ total: '12.345' });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const first = b.states.find((x) => x.status === 'running');
    assert.equal(first.text, 'Pagina 1 di ~40 · 0 annunci su ~1.000 (tetto di LinkedIn)…');
    const w = b.store['results:linkedin'].meta.warnings.join(' ');
    assert.match(w, /dichiara 12\.345 risultati, ma LinkedIn ne mostra al massimo ~1\.000/);
    assert.match(w, /restringi i filtri.*Aggiungi ai risultati esistenti/);
  });

  await test('SDUI guidata: annuncio promosso ripetuto in cima a ogni pagina → il cambio pagina si vede lo stesso', async () => {
    const b = bootSdui({ pinned: '4999999999' });
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 61);
    assert.deepEqual(r.meta.pagesScraped, [1, 3]);
    assert.deepEqual(r.meta.warnings, []);
  });

  await test('SDUI guidata: "Avanti" sparisce prima della fine → pulsante numerato della pagina dopo', async () => {
    const sizes = [25, 25, 25, 25, 25, 25];
    const b = bootSdui({ sizes, dropNextAt: 4, buttons: 6 });
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 150);
    assert.deepEqual(r.meta.pagesScraped, [1, 6]);
    assert.deepEqual(r.meta.warnings, []);
  });

  await test('SDUI guidata: niente "Avanti" né pulsanti con altri annunci dichiarati → avviso, non uno stop muto', async () => {
    const b = bootSdui({ sizes: [25, 25, 25, 25, 25, 25], dropNextAt: 4, buttons: 2 });
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 100);
    assert.equal(r.meta.warnings.length, 1);
    assert.match(r.meta.warnings[0], /non mostra più «Avanti» dopo la pagina 4: letti 100 annunci su ~150.*pagina 5.*Aggiungi ai risultati esistenti/);
  });

  await test('Content.listChanged: prima card nuova, oppure almeno metà delle card nuove', () => {
    const before = new Set(['a', 'b', 'c', 'd']);
    assert.equal(Content.listChanged(before, []), false);
    assert.equal(Content.listChanged(before, ['a', 'b', 'c', 'd']), false);
    assert.equal(Content.listChanged(before, ['x', 'b', 'c', 'd']), true);
    assert.equal(Content.listChanged(before, ['a', 'b', 'x', 'y']), true, 'promosso in cima');
    assert.equal(Content.listChanged(before, ['a', 'b', 'c', 'x']), false);
  });

  await test('Content.maxPageButton: legge i numeri dei pulsanti, ignora "…" e i pulsanti senza numero', () => {
    const d = new JSDOM(`<div data-testid="pagination-controls-list"><button>1</button><button>2</button><button>…</button>
      <button aria-label="Pagina 40"><span>40</span></button><button>Avanti</button></div>`, { url: SDUI_URL }).window.document;
    Content.useSite(Sites.byId('linkedin'));
    assert.equal(Content.maxPageButton(d), 40);
  });

  // --- «Aggiungi ai risultati esistenti»
  const savedResults = (jobs, meta = {}) => ({
    jobs, companies: [],
    meta: { pageUrl: SDUI_URL, siteId: 'linkedin', siteLabel: 'LinkedIn', searchTitle: 'Ricerca vecchia', totalResults: 2,
      pagesScraped: [1, 1], pagesFailed: [], warnings: ['avviso vecchio'], scrapedAt: '2026-12-01T10:00:00.000Z', ...meta }
  });
  const oldJob = (id, extra = {}) => ({ id, title: 'Vecchio ' + id, company: 'Acme Spa', location: 'Roma', url: `https://www.linkedin.com/jobs/view/${id}/`, match: { score: 1, matchedSkills: [], missingSkills: [] }, ...extra });

  await test('«Aggiungi ai risultati esistenti»: unione senza doppioni, dati già letti conservati, storico delle estrazioni', async () => {
    const b = bootSdui({ sizes: [4] });
    const dup = sduiId(1, 0);
    b.store['results:linkedin'] = savedResults([
      oldJob(dup, { description: 'Descrizione già letta', contractType: 'Tempo pieno' }),
      oldJob('999')
    ]);
    b.send({ type: 'SCRAPE', options: { ...OPTS, append: true } });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    assert.equal(st.text, '5 annunci in tutto (3 nuovi su 4 letti), 3 aziende.');
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 5);
    assert.equal(new Set(r.jobs.map((j) => j.id)).size, 5);
    const d = r.jobs.find((j) => j.id === dup);
    assert.equal(d.title, `Cloud Engineer ${dup}`, 'i dati nuovi vincono');
    assert.equal(d.description, 'Descrizione già letta', 'ma quelli già letti restano');
    assert.equal(d.contractType, 'Tempo pieno');
    assert.ok(r.jobs.find((j) => j.id === '999'), 'annuncio non ritrovato: resta');
    assert.ok(r.jobs.every((j) => j.match.score != null && j.match.score !== 1 || j.id === '999'), 'tutti ricalcolati col profilo');
    assert.equal(r.meta.merged, true);
    assert.equal(r.meta.read, 4);
    assert.equal(r.meta.added, 3);
    assert.equal(r.meta.searches.length, 2, 'risultati di una versione precedente = una estrazione');
    assert.equal(r.meta.searches[0].searchTitle, 'Ricerca vecchia');
    assert.equal(r.meta.searches[0].added, 2);
    assert.equal(r.meta.searches[1].added, 3);
    assert.deepEqual(r.meta.warnings, [], 'avvisi della sola ultima estrazione');
    assert.deepEqual(r.companies.map((c) => c.name).sort(), ['Acme Spa', 'ENGIE Romania', 'ThunderSoft']);

    // seconda unione: lo storico continua
    const again = bootSdui({ sizes: [4] });
    again.store['results:linkedin'] = r;
    again.send({ type: 'SCRAPE', options: { ...OPTS, append: true } });
    await again.finished();
    const r2 = again.store['results:linkedin'];
    assert.equal(r2.jobs.length, 5);
    assert.equal(r2.meta.added, 0);
    assert.equal(r2.meta.searches.length, 3);
  });

  await test('senza «Aggiungi» i risultati salvati vengono sostituiti', async () => {
    const b = bootSdui({ sizes: [4] });
    b.store['results:linkedin'] = savedResults([oldJob('999')]);
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.text, '4 annunci, 2 aziende estratti.');
    const r = b.store['results:linkedin'];
    assert.equal(r.jobs.length, 4);
    assert.equal(r.meta.merged, false);
    assert.equal(r.meta.searches.length, 1);
    assert.equal(r.meta.added, 4);
  });

  const known = () => savedResults([
    oldJob(sduiId(1, 0), { company: 'ThunderSoft', description: 'già letta', companyInfo: { name: 'ThunderSoft', city: 'Bucarest', country: 'Romania' } }),
    oldJob('999', { company: 'ENGIE Romania', companyInfo: { name: 'ENGIE Romania', city: 'Cluj', country: 'Romania' } })
  ]);

  await test('«Aggiungi» + dettagli: si scaricano solo gli annunci non ancora arricchiti', async () => {
    const detail = '<html><head><title>X | LinkedIn</title></head><body><main><p>X</p></main></body></html>';
    const b = bootSdui({ sizes: [4], enrichHtml: detail });
    b.store['results:linkedin'] = known();
    b.send({ type: 'SCRAPE', options: { ...OPTS, append: true, enrich: true } });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    assert.equal(b.fetched.length, 3, 'dettagli solo dei 3 annunci nuovi');
    assert.ok(!b.fetched.some((u) => u.includes(sduiId(1, 0))));
  });

  await test('«Aggiungi» + dati aziende: le aziende già note non si riscaricano', async () => {
    const b = bootSdui({ sizes: [4] });
    b.store['results:linkedin'] = known();
    b.send({ type: 'SCRAPE', options: { ...OPTS, append: true, companyDetails: true } });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    assert.equal(b.fetched.length, 0, 'ThunderSoft ed ENGIE erano già note');
    const r = b.store['results:linkedin'];
    assert.ok(r.jobs.filter((j) => j.company === 'ThunderSoft').every((j) => j.companyInfo.city === 'Bucarest'));
    assert.ok(r.jobs.filter((j) => j.company === 'ENGIE Romania').every((j) => j.companyInfo.city === 'Cluj'));
  });

  await test('SDUI guidata: start=25 → si parte dalla pagina 2', async () => {
    const b = bootSdui({ startPage: 2, startUrl: SDUI_URL + '&start=25' });
    b.send({ type: 'SCRAPE', options: OPTS });
    await b.finished();
    const r = b.store['results:linkedin'];
    assert.deepEqual(r.meta.pagesScraped, [2, 3]);
    assert.equal(r.jobs.length, 35);
  });

  await test('SDUI guidata: colonna "lazy" che aggiunge card scorrendo in fondo → lette tutte e 25', async () => {
    const b = bootSdui({ sizes: [25], lazy: true });
    b.send({ type: 'SCRAPE', options: OPTS });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    assert.equal(b.store['results:linkedin'].jobs.length, 25);
    assert.ok(b.scrolls() >= 1);
  });

  await test('SDUI + arricchimento: la data delle card "Visualizzata" arriva dal dettaglio', async () => {
    const detail = '<html><head><title>Cloud Engineer | ThunderSoft | LinkedIn</title></head><body><main>' +
      '<p>Cloud Engineer</p><span>Bucarest, Romania</span><span>·</span><span>Ripubblicata 2 settimane fa</span><span>·</span><span>Più di 100 candidati</span>' +
      '</main></body></html>';
    const b = bootSdui({ sizes: [4], enrichHtml: detail });
    b.send({ type: 'SCRAPE', options: { ...OPTS, enrich: true } });
    const st = await b.finished();
    assert.equal(st.status, 'done', st.text);
    const r = b.store['results:linkedin'];
    assert.equal(b.fetched.length, 4);
    assert.equal(r.jobs.find((j) => j.id === sduiId(1, 1)).postedAt, 'Ripubblicata 2 settimane fa');
    assert.equal(r.jobs.find((j) => j.id === sduiId(1, 0)).postedAt, '2 settimane fa', 'la data della card resta');
  });

  if (fixturePath(FX.linkedin.searchResults)) {
    await test('SDUI reale (linkedin-search-results.html): card, ID unici, titoli puliti, totale', () => {
      const d = new JSDOM(readFixture(FX.linkedin.searchResults), { url: SDUI_URL }).window.document;
      assert.equal(Content.detectPageType(d, SDUI_URL), 'results');
      const jobs = Content.parseResultCards(d, SDUI_URL, []);
      assert.ok(jobs.length >= 1);
      assert.equal(new Set(jobs.map((j) => j.id)).size, jobs.length);
      for (const j of jobs) {
        assert.match(j.id, /^\d+$/);
        assert.ok(j.title && j.company && j.location, JSON.stringify(j));
        assert.doesNotMatch(j.title, /verificata|verified/i);
      }
      assert.ok(Sites.byId('linkedin').totalResults(d) > 0);
    });
  } else skip(FX.linkedin.searchResults);
};

const companyTests = async () => {
  await test('buildCompanies: LinkedIn usa il profilo LinkedIn e il paese dal luogo; gli altri siti no', () => {
    const jobs = [{ company: 'Acme', location: 'Roma, Lazio, Italia', companyInfo: { url: 'https://www.linkedin.com/company/acme/' } }];
    const li = Companies.buildCompanies(jobs, 'www.linkedin.com')[0];
    assert.equal(li.linkedin, 'https://www.linkedin.com/company/acme/');
    assert.equal(li.country, 'Italia');
    const tj = Companies.buildCompanies([{ company: 'Acme', location: 'Leeds' }], 'www.totaljobs.com')[0];
    assert.match(tj.linkedin, /search\/results\/companies/);
    assert.equal(tj.country, 'Regno Unito');
  });

  await test('registro: LinkedIn non cambia StepStone/TotalJobs (nessun gancio)', () => {
    for (const id of ['stepstone', 'totaljobs']) {
      const s = Sites.byId(id);
      for (const k of ['getRoot', 'parseDetail', 'detectPageType', 'jobIdFromCard', 'parseCard', 'totalResults', 'findCard', 'cleanTitle', 'canonicalUrl', 'splitLocation', 'countryFromLocation', 'isPlaceholder', 'maxConcurrency', 'pause', 'maxPages', 'note']) {
        assert.equal(s[k], undefined, id + '.' + k);
      }
    }
  });
};

(async () => {
  await detailTests();
  await searchPageTests();
  await frameTests();
  await drivingTests();
  await sduiParseTests();
  await sduiDrivingTests();
  await companyTests();
  console.log(`\n${n} test LinkedIn passati`);
})().catch((e) => { console.error(e); process.exit(1); });
