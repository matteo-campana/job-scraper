/**
 * map.js — pagina "Mappa aziende": legge i risultati di tutti i siti da chrome.storage.local,
 * li unisce per azienda (geo.js), li mette sulla mappa Leaflet e applica i filtri.
 * Tooltip e scheda sono costruiti con nodi DOM (textContent): i dati vengono dalle pagine scrapate.
 * Con «Indirizzi esatti» (opzionale, spento di default) gli indirizzi delle sedi vengono geocodificati
 * con Nominatim, una richiesta al secondo, e i risultati restano in cache (chiave GEO_CACHE_KEY).
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const DEFAULT_VIEW = [48, 10], DEFAULT_ZOOM = 4;
  /** Sotto questo zoom le aziende di una città diventano una bolla con i totali; da qui in su, un punto per azienda. */
  const CITY_ZOOM = 11;
  const INK = '#202124', WHITE = '#fff';
  /** Colore di una fonte dai token di map.css (--src-<id>), usato per i marker del canvas. */
  const srcColors = {};
  const sourceColor = (id) => {
    if (!(id in srcColors)) srcColors[id] = getComputedStyle(document.documentElement).getPropertyValue('--src-' + id).trim() || INK;
    return srcColors[id];
  };
  const GEO_CACHE_KEY = 'geocache', MAP_OPTIONS_KEY = 'mapOptions';
  const GEOCODE_GAP_MS = 1100; // policy di Nominatim: al massimo 1 richiesta al secondo

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
  const link = (href, label) => {
    const a = el('a', '', label);
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    return a;
  };
  const plural = (n, one, many) => (n === 1 ? one : many);
  const nJobs = (n) => `${n} ${plural(n, 'annuncio', 'annunci')}`;
  const nCompanies = (n) => `${n} ${plural(n, 'azienda', 'aziende')}`;

  // ---------------------------------------------------------------
  // Stato
  // ---------------------------------------------------------------
  let table = null;          // cities.json
  let companies = [];        // righe unite per azienda, con .geo
  let visible = [];          // righe filtrate e localizzate (sono sulla mappa)
  let groupOf = new Map();   // azienda → gruppo della sua città (SSGeo.groupByCity), con i filtri attivi
  let mode = '';             // 'cities' (bolle per città) | 'companies' (un punto per azienda)
  const f = { country: '', sector: '', source: '', search: '' };
  let exact = false;         // «Indirizzi esatti» attivo
  let geocache = {};         // query indirizzo → [lat, lon] | null (non trovato)

  // ---------------------------------------------------------------
  // Mappa
  // ---------------------------------------------------------------
  const map = L.map('map', { worldCopyJump: true, minZoom: 2, maxZoom: 16, preferCanvas: true })
    .setView(DEFAULT_VIEW, DEFAULT_ZOOM);
  const tiles = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/';
  L.tileLayer(tiles + 'World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 16, attribution: '© OpenStreetMap contributors · Tiles © Esri'
  }).addTo(map);
  L.tileLayer(tiles + 'World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(map);

  const renderer = L.canvas({ padding: 0.5, tolerance: 4 });
  const layer = L.layerGroup().addTo(map);

  function tooltipNode(c) {
    const box = el('div', 'tipbox');
    box.append(el('div', 'tn', c.name), el('div', 'sub', SSGeo.place(c)));
    const sector = [c.business, c.businessDesc].filter(Boolean).join(' · ');
    if (sector) box.append(el('div', 'sub', sector));
    const n = c.jobs;
    if (n) box.append(el('div', 'hits', nJobs(n)));
    const g = groupOf.get(c);
    if (g && g.companies.length > 1) box.append(el('div', 'city', `${g.label}: ${nCompanies(g.companies.length)} · ${nJobs(g.jobs)}`));
    return box;
  }

  /** Tooltip di una città: totali e aziende con più annunci. */
  function cityTooltipNode(g) {
    const box = el('div', 'tipbox');
    box.append(el('div', 'tn', g.label), el('div', 'hits', `${nCompanies(g.companies.length)} · ${nJobs(g.jobs)}`));
    const top = el('ul', 'top');
    for (const c of g.companies.slice(0, 5)) {
      const li = el('li');
      li.append(el('span', '', c.name), el('b', '', String(c.jobs || 0)));
      top.append(li);
    }
    box.append(top);
    if (g.companies.length > 5) box.append(el('div', 'sub', `+${g.companies.length - 5} altre`));
    if (g.approx) box.append(el('div', 'sub approx', 'Città non riconosciuta: centro del Paese'));
    box.append(el('div', 'sub hint', 'Clic per ingrandire sulla città'));
    return box;
  }

  /** Bolla di una città: dimensione secondo gli annunci, numero degli annunci al centro. */
  function cityIcon(g) {
    const size = Math.round(Math.min(56, 26 + Math.sqrt(g.jobs) * 3));
    const label = g.jobs > 999 ? Math.round(g.jobs / 100) / 10 + 'k' : String(g.jobs);
    return L.divIcon({
      className: 'city-bubble' + (g.approx ? ' approx' : ''),
      html: `<span>${label}</span>`, // solo cifre: nessun dato delle pagine nell'HTML
      iconSize: [size, size],
      // città non riconosciuta = centro del Paese, che spesso coincide con una città vera (Italia ≈ Roma):
      // la bolla sta in basso a destra del punto, così non copre quella della città
      iconAnchor: g.approx ? [-8, -8] : [size / 2, size / 2]
    });
  }
  function popupNode(c) {
    const card = el('div', 'card');
    card.append(el('div', 'k', (c.sources || []).join(' · ')), el('div', 'n', c.name));
    if (c.address) card.append(el('div', 'm', c.address));
    card.append(el('div', 'm', SSGeo.place(c)));
    const g = groupOf.get(c);
    if (g && g.companies.length > 1) card.append(el('div', 'm city', `In città: ${nCompanies(g.companies.length)} · ${nJobs(g.jobs)}`));
    const sector = [c.business, c.businessDesc].filter(Boolean).join(' — ');
    if (sector) card.append(el('div', 'm', sector));

    const list = c.jobList || [];
    if (list.length) {
      const rows = el('div', 'jobs');
      for (const j of list.slice(0, 5)) {
        const row = el('div', 'job');
        row.append(el('strong', '', j.title || 'Ruolo n/d'));
        const meta = [j.location, j.salary, j.score != null ? j.score + '%' : ''].filter(Boolean).join(' · ');
        if (meta) row.append(el('br'), meta);
        const u = safeUrl(j.url);
        if (u) { row.append(' · '); row.append(link(u, 'annuncio')); }
        rows.append(row);
      }
      card.append(rows);
      if (list.length > 5) card.append(el('div', 'more', `+${list.length - 5} altri`));
    }
    if (c.geo && c.geo.approx) card.append(el('div', 'm approx', 'Posizione approssimata'));
    else if (exact && c.geo && !c.geo.exact) card.append(el('div', 'm approx', 'Posizione della città'));

    const links = el('div', 'links');
    const site = safeUrl(c.url), li = safeUrl(c.linkedin);
    if (site) links.append(link(site, 'Profilo azienda →'));
    if (li) links.append(link(li, 'LinkedIn →'));
    if (links.childNodes.length) card.append(links);
    return card;
  }

  /**
   * Ridisegna i marker in base ai filtri e allo zoom.
   *   zoom < CITY_ZOOM: una bolla per città con il numero di annunci (una sola azienda → il suo punto)
   *   zoom ≥ CITY_ZOOM: un punto per azienda; aziende nello stesso punto → spirale (SSGeo.spiral)
   * Il tooltip di ogni azienda riporta comunque i totali della sua città.
   */
  function render() {
    layer.clearLayers();
    visible = [];
    const shown = companies.filter((c) => c.geo && matches(c)); // senza posizione: solo nel conteggio
    const groups = SSGeo.groupByCity(shown, table);
    groupOf = new Map();
    for (const g of groups) for (const c of g.companies) groupOf.set(c, g);
    mode = map.getZoom() < CITY_ZOOM ? 'cities' : 'companies';

    const pos = new Map(); // azienda → [lat, lon] sulla spirale
    const seen = new Map();
    for (const c of shown) {
      const key = SSGeo.pointKey(c.geo.lat, c.geo.lon);
      const k = (seen.get(key) || 0) + 1;
      seen.set(key, k);
      const ll = SSGeo.spiral(c.geo.lat, c.geo.lon, k);
      pos.set(c, ll);
      visible.push(ll);
    }

    for (const g of groups) {
      if (mode === 'cities' && g.companies.length > 1) layer.addLayer(cityMarker(g, pos));
      else for (const c of g.companies) layer.addLayer(companyMarker(c, pos.get(c)));
    }
    updateCounts(groups.length);
  }

  function companyMarker(c, ll) {
    const m = L.circleMarker(ll, { renderer, radius: 6, weight: 2, color: WHITE, fillColor: sourceColor((c.sourceIds || [])[0]), fillOpacity: 0.95 });
    m.bindTooltip(() => tooltipNode(c), { className: 'tip', direction: 'top', offset: [0, -8], opacity: 1 });
    m.bindPopup(() => popupNode(c), { maxWidth: 300, autoPanPadding: [24, 24] });
    m.on('mouseover', () => { m.setRadius(9); m.setStyle({ color: INK }); if (m.isPopupOpen()) m.closeTooltip(); });
    m.on('mouseout', () => { m.setRadius(6); m.setStyle({ color: WHITE }); });
    m.on('popupopen', () => { m.closeTooltip(); m.getTooltip().setOpacity(0); });
    m.on('popupclose', () => m.getTooltip().setOpacity(1));
    return m;
  }

  /** Bolla della città: clic → zoom sulle sue aziende, almeno fino a CITY_ZOOM (dove compaiono i punti). */
  function cityMarker(g, pos) {
    // le città piccole sopra le grandi; quelle approssimate sotto tutte
    const m = L.marker([g.lat, g.lon], { icon: cityIcon(g), keyboard: true, riseOnHover: true, zIndexOffset: g.approx ? -1e6 : -g.jobs });
    m.on('add', () => {
      const e = m.getElement();
      e.setAttribute('role', 'button');
      e.setAttribute('aria-label', `${g.label}: ${nCompanies(g.companies.length)}, ${nJobs(g.jobs)}`);
    });
    m.bindTooltip(() => cityTooltipNode(g), { className: 'tip', direction: 'top', offset: g.approx ? [0, 0] : [0, -12], opacity: 1 });
    m.on('click', () => {
      const b = L.latLngBounds(g.companies.map((c) => pos.get(c)));
      const z = Math.max(CITY_ZOOM, Math.min(13, map.getBoundsZoom(b.pad(0.2))));
      map.setView(b.getCenter(), z);
    });
    return m;
  }

  function fit() {
    if (visible.length) map.fitBounds(L.latLngBounds(visible), { padding: [40, 40], maxZoom: 12 });
    else map.setView(DEFAULT_VIEW, DEFAULT_ZOOM);
  }

  // ---------------------------------------------------------------
  // Filtri
  // ---------------------------------------------------------------
  const sectorOf = (c) => c.business || c.businessDesc || '';

  function matches(c) {
    return (!f.country || c.country === f.country) &&
      (!f.sector || sectorOf(c) === f.sector) &&
      (!f.source || (c.sourceIds || []).includes(f.source)) &&
      (!f.search || (c.name || '').toLowerCase().includes(f.search));
  }

  /** Riempie un <select> mantenendo il valore scelto, se ancora presente. */
  function fillSelect(id, options, placeholder) {
    const s = $(id), prev = s.value;
    s.textContent = '';
    s.append(new Option(placeholder, ''));
    for (const [value, label] of options) s.append(new Option(label, value));
    s.value = options.some(([v]) => v === prev) ? prev : '';
    f[id.slice(2)] = s.value;
  }

  function sortIt(list) { return list.sort((a, b) => a[1].localeCompare(b[1], 'it')); }

  function refreshSelects() {
    const countries = [...new Set(companies.map((c) => c.country).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const sectors = [...new Set(companies.map(sectorOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    const sources = sortIt(Object.entries(sourceLabels));
    fillSelect('f-country', countries.map((v) => [v, v]), 'Tutti i paesi');
    fillSelect('f-sector', sectors.map((v) => [v, v]), 'Tutti i settori');
    fillSelect('f-source', sources, 'Tutte le fonti');
  }

  // ---------------------------------------------------------------
  // Dati
  // ---------------------------------------------------------------
  let sourceLabels = {}; // id sito → etichetta, solo per siti con risultati

  function updateCounts(cities) {
    const located = companies.filter((c) => c.geo).length;
    const jobs = companies.reduce((n, c) => n + (c.geo && matches(c) ? c.jobs || 0 : 0), 0);
    $('count').textContent = `${visible.length} / ${located} ${plural(located, 'azienda', 'aziende')} · ${nJobs(jobs)} · ${cities} città`;
    const missing = companies.length - located;
    $('noPos').hidden = missing === 0;
    $('noPos').textContent = `${missing} senza posizione`;
  }

  /** Legge i risultati di tutti i siti e ricostruisce righe, select e vista. `keepView` non rifa il fit. */
  async function load(keepView) {
    const keys = SSSites.SITES.map((s) => SSSites.resultsKey(s));
    const stored = await chrome.storage.local.get(keys);
    const entries = [];
    sourceLabels = {};
    for (const s of SSSites.SITES) {
      const r = stored[SSSites.resultsKey(s)];
      if (!r || !(r.jobs || []).length) continue;
      sourceLabels[s.id] = s.label;
      let host = '';
      try { host = new URL(r.meta.pageUrl).hostname; } catch (e) { /* noop */ }
      entries.push({ site: s, jobs: r.jobs, host });
    }

    const merged = SSGeo.mergeSites(entries);
    companies = merged.map((c) => ({ ...c, geo: null }));
    relocate();
    refreshSelects();
    render();
    if (exact) geocodeQueue();

    const hasAny = companies.length > 0;
    $('map').hidden = !hasAny;
    $('empty').hidden = hasAny;
    $('legend').hidden = !hasAny;
    if (hasAny && !keepView) fit();
    updateLegend();
  }

  /** Ricalcola le posizioni: indirizzo geocodificato (solo con «Indirizzi esatti») o città. */
  function relocate() {
    for (const c of companies) c.geo = SSGeo.resolve(c, table, exact ? geocache : null);
  }

  // ---------------------------------------------------------------
  // Geocodifica degli indirizzi (opzionale)
  // ---------------------------------------------------------------
  let geoRun = 0; // incrementato per interrompere un giro in corso (toggle spento, nuovo load)

  function geoStatus(text, warn) {
    const s = $('geoStatus');
    s.hidden = !text;
    s.textContent = text || '';
    s.classList.toggle('warn', !!warn);
  }

  /** Indirizzi non ancora in cache, uno alla volta; la mappa si aggiorna a ogni risultato senza spostare la vista. */
  async function geocodeQueue() {
    const run = ++geoRun;
    const todo = [...new Set(companies.map(SSGeo.addressQuery).filter((q) => q && !(q in geocache)))];
    if (!todo.length) { geoStatus(''); return; }
    for (let i = 0; i < todo.length; i++) {
      if (run !== geoRun) return;
      geoStatus(`Indirizzi ${i + 1}/${todo.length}…`);
      const t0 = Date.now();
      try {
        const res = await fetch(SSGeo.geocodeUrl(todo[i]), { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        geocache[todo[i]] = SSGeo.parseGeocode(await res.json());
      } catch (e) {
        if (run === geoRun) geoStatus('Indirizzi: servizio non raggiungibile, uso le città', true);
        return;
      }
      if (run !== geoRun) return;
      await chrome.storage.local.set({ [GEO_CACHE_KEY]: geocache });
      relocate();
      render();
      const wait = GEOCODE_GAP_MS - (Date.now() - t0);
      if (wait > 0 && i < todo.length - 1) await new Promise((r) => setTimeout(r, wait));
    }
    if (run === geoRun) geoStatus('');
  }

  function updateLegend() {
    const legend = $('legend');
    legend.textContent = '';
    for (const s of SSSites.SITES) {
      if (!sourceLabels[s.id]) continue;
      const row = el('div', 'row');
      row.append(el('span', 'lg-dot src-' + s.id), sourceLabels[s.id]);
      legend.append(row);
    }
    const city = el('div', 'row');
    city.append(el('span', 'lg-city', '12'), 'Città: n. di annunci');
    legend.append(city);
    legend.append(el('div', 'hint', 'Passa sopra per i totali · clic sulla città per ingrandire, sull\'azienda per i link'));
  }

  // ---------------------------------------------------------------
  // Eventi
  // ---------------------------------------------------------------
  const bind = (id, key, ev, fitAfter) => $(id).addEventListener(ev, (e) => {
    f[key] = key === 'search' ? e.target.value.trim().toLowerCase() : e.target.value;
    render();
    if (fitAfter) fit();
  });
  bind('f-country', 'country', 'change', true);
  bind('f-sector', 'sector', 'change', true);
  bind('f-source', 'source', 'change', true);
  bind('f-search', 'search', 'input', false);

  $('reset').addEventListener('click', () => {
    Object.keys(f).forEach((k) => { f[k] = ''; });
    ['f-country', 'f-sector', 'f-source', 'f-search'].forEach((id) => { $(id).value = ''; });
    map.closePopup();
    render();
    fit();
  });
  $('fit').addEventListener('click', fit);

  $('f-exact').addEventListener('change', (e) => {
    exact = e.target.checked;
    chrome.storage.local.set({ [MAP_OPTIONS_KEY]: { exact } });
    geoRun++;
    geoStatus('');
    relocate();
    render();
    if (exact) geocodeQueue();
  });

  // Bolle per città da lontano, punti per azienda da vicino: si ridisegna solo quando si passa la soglia
  map.on('zoomend', () => {
    if ((map.getZoom() < CITY_ZOOM ? 'cities' : 'companies') !== mode) render();
  });

  // Vista iniziale solo quando il contenitore ha dimensioni reali (prima il fit sbaglia zoom)
  let fitted = false;
  new ResizeObserver(([en]) => {
    map.invalidateSize();
    if (!fitted && en.contentRect.width > 0 && en.contentRect.height > 0) {
      fitted = true;
      if (companies.length) fit();
    }
  }).observe($('map'));

  // Aggiornamento live: un'estrazione in un'altra scheda aggiorna la mappa, senza spostare la vista
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (Object.keys(changes).some((k) => k.startsWith('results:'))) load(true);
  });

  (async function init() {
    await SSSites.migrateFlatKeys(chrome.storage.local).catch(() => { /* ritenta alla prossima apertura */ });
    table = await fetch(chrome.runtime.getURL('cities.json')).then((r) => r.json());
    const saved = await chrome.storage.local.get([GEO_CACHE_KEY, MAP_OPTIONS_KEY]);
    geocache = saved[GEO_CACHE_KEY] || {};
    exact = !!(saved[MAP_OPTIONS_KEY] && saved[MAP_OPTIONS_KEY].exact);
    $('f-exact').checked = exact;
    await load(false);
  })();
})();
