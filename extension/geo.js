/**
 * geo.js — dalle aziende ai punti sulla mappa.
 * Puro (nessun accesso a DOM/chrome): condiviso da map.js e test.
 *
 * Le coordinate vengono dalla tabella locale cities.json ({ cities, countries }): città sconosciuta →
 * centro del Paese (approx), altrimenti niente punto. Solo se l'utente attiva «Indirizzi esatti» nella
 * mappa, l'indirizzo della sede viene geocodificato in rete (Nominatim/OpenStreetMap, vedi map.js):
 * qui ci sono solo le parti pure (query, URL, lettura della risposta, controllo di plausibilità).
 */
(function (root) {
  const Companies = root.SSCompanies || (typeof require !== 'undefined' ? require('./companies.js') : null);

  /** Chiave di ricerca: minuscolo, senza diacritici ("München" → "munchen"), spazi compressi. */
  function normKey(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe')
      .replace(/\s+/g, ' ').trim(); // "Łódź" → "lodz", "København" → "kobenhavn", "Næstved" → "naestved": ł, ø, æ non si scompongono
  }

  // ================================================================
  //  ALIAS — modificabili. Nome alternativo (già normalizzato) → chiave di cities.json.
  //  Servono solo per i nomi che la tabella non contiene già (lì ci sono es. "colonia", "vienna").
  // ================================================================
  const ALIASES = {
    munich: 'munchen', muenchen: 'munchen', monaco: 'munchen',
    cologne: 'koln', koeln: 'koln',
    nuremberg: 'nurnberg', nuernberg: 'nurnberg',
    hanover: 'hannover', francoforte: 'frankfurt',
    zuerich: 'zurich', berna: 'bern', berne: 'bern', basle: 'basel',
    milan: 'milano', rome: 'roma', turin: 'torino', genoa: 'genova',
    brussels: 'bruxelles', brussel: 'bruxelles',
    copenhagen: 'copenaghen', kobenhavn: 'copenaghen', kopenhagen: 'copenaghen',
    parigi: 'paris', bangalore: 'bengaluru',
    naples: 'napoli', florence: 'firenze', venice: 'venezia', padua: 'padova', mantua: 'mantova', syracuse: 'siracusa',
    "reggio nell'emilia": 'reggio emilia', 'reggio di calabria': 'reggio calabria',
    // Regno Unito (nomi italiani usati da LinkedIn in italiano, varianti inglesi)
    edimburgo: 'edinburgh', 'greater london': 'london', 'greater manchester': 'manchester', newcastle: 'newcastle upon tyne',
    'kingston upon hull': 'hull', derry: 'londonderry', 'st. albans': 'st albans', 'saint albans': 'st albans',
    // Spagna
    barcellona: 'barcelona', siviglia: 'sevilla', seville: 'sevilla', saragozza: 'zaragoza', saragossa: 'zaragoza',
    cordova: 'cordoba', 'la coruna': 'a coruna', corunna: 'a coruna', 'palma de mallorca': 'palma', 'palma di maiorca': 'palma',
    'las palmas': 'las palmas de gran canaria', donostia: 'san sebastian', 'donostia-san sebastian': 'san sebastian',
    vitoria: 'vitoria-gasteiz', castellon: 'castellon de la plana', 'las rozas': 'las rozas de madrid', pozuelo: 'pozuelo de alarcon',
    // Polonia
    varsavia: 'warszawa', warsaw: 'warszawa', cracovia: 'krakow', cracow: 'krakow', breslavia: 'wroclaw',
    danzica: 'gdansk', posnania: 'poznan', stettino: 'szczecin',
    // Francia
    marsiglia: 'marseille', lione: 'lyon', lyons: 'lyon', tolosa: 'toulouse', nizza: 'nice', strasburgo: 'strasbourg',
    lilla: 'lille', digione: 'dijon', tolone: 'toulon', avignone: 'avignon', besanzone: 'besancon', 'saint etienne': 'saint-etienne',
    'st-etienne': 'saint-etienne', 'paris la defense': 'la defense', 'sophia-antipolis': 'sophia antipolis', valbonne: 'sophia antipolis',
    'cergy-pontoise': 'cergy', 'evry-courcouronnes': 'evry', 'ile-de-france': 'paris',
    // Paesi Bassi
    "l'aia": 'den haag', 'the hague': 'den haag', "'s-gravenhage": 'den haag', 's-gravenhage': 'den haag', 'la haye': 'den haag',
    'den bosch': "'s-hertogenbosch", 's-hertogenbosch': "'s-hertogenbosch", 'bois-le-duc': "'s-hertogenbosch",
    groninga: 'groningen', nimega: 'nijmegen', 'amsterdam-zuidoost': 'amsterdam',
    // Belgio
    anversa: 'antwerpen', anvers: 'antwerpen', antwerp: 'antwerpen', gand: 'gent', ghent: 'gent', bruges: 'brugge', bruggia: 'brugge',
    liegi: 'liege', luik: 'liege', luttich: 'liege', lovanio: 'leuven', louvain: 'leuven', malines: 'mechelen', namen: 'namur',
    ostenda: 'oostende', ostende: 'oostende', ostend: 'oostende', courtrai: 'kortrijk', alost: 'aalst',
    'regione di bruxelles-capitale': 'bruxelles', 'brussels region': 'bruxelles', 'bruxelles-capitale': 'bruxelles',
    // Svizzera
    ginevra: 'geneve', geneva: 'geneve', genf: 'geneve', losanna: 'lausanne', lucerna: 'luzern', lucerne: 'luzern',
    'st. gallen': 'st gallen', 'sankt gallen': 'st gallen', 'san gallo': 'st gallen', zug: 'zugo', bienne: 'biel',
    'biel/bienne': 'biel', sciaffusa: 'schaffhausen', soletta: 'solothurn', neuenburg: 'neuchatel', sitten: 'sion',
    coira: 'chur', rapperswil: 'rapperswil-jona', yverdon: 'yverdon-les-bains', 'zurich airport': 'kloten',
    // Austria
    salisburgo: 'salzburg', vienne: 'wien', 'klagenfurt am worthersee': 'klagenfurt', 'st. polten': 'sankt polten',
    'st polten': 'sankt polten', krems: 'krems an der donau', 'wiener neudorf bei wien': 'wiener neudorf',
    // Portogallo
    lisbona: 'lisboa', lisbon: 'lisboa', lisbonne: 'lisboa', oporto: 'porto', gaia: 'vila nova de gaia',
    // Irlanda
    dublino: 'dublin', 'baile atha cliath': 'dublin', 'county dublin': 'dublin', 'contea di dublino': 'dublin', corcaigh: 'cork',
    'county cork': 'cork', 'contea di cork': 'cork', luimneach: 'limerick', gaillimh: 'galway',
    // Danimarca
    arhus: 'aarhus', alborg: 'aalborg', lyngby: 'kongens lyngby', 'lyngby-taarbaek': 'kongens lyngby', elsinore: 'helsingor',
    elsinor: 'helsingor', 'greater copenhagen': 'copenaghen',
    // Svezia
    stoccolma: 'stockholm', gothenburg: 'goteborg', gotheborg: 'goteborg', gotenburg: 'goteborg', malmoe: 'malmo', upsala: 'uppsala'
  };

  /** Varianti da provare, dalla più precisa: "Garching bei München" → anche "garching"; "Alba (Cuneo)" → "alba"; "Area metropolitana di Londra" → "londra". */
  function candidates(city) {
    const full = normKey(city);
    const out = [full];
    // LinkedIn: "Area metropolitana di Londra", "Greater Manchester Area", "Warsaw Metropolitan Area", "Greater Paris Metropolitan Region"
    const metro = full.replace(/^(?:area metropolitana di|greater)\s+/, '').replace(/\s+(?:metropolitan\s+)?(?:area|region)$/, '').trim();
    if (metro && !out.includes(metro)) out.push(metro);
    for (const re of [/\s*\(.*$/, /\s*[,/|].*$/, /\s+bei\s.*$/]) {
      const cut = full.replace(re, '').trim();
      if (cut && !out.includes(cut)) out.push(cut);
    }
    return out;
  }

  const valid = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);

  /**
   * @param {string} city
   * @param {string} country  nome come in companies.js (italiano) o come lo scrive il sito
   * @param {{cities: object, countries: object}} table  contenuto di cities.json
   * @returns {{lat: number, lon: number, approx: boolean}|null}
   */
  function locate(city, country, table) {
    const cities = (table && table.cities) || {};
    const countries = (table && table.countries) || {};
    for (const c of candidates(city)) {
      if (!c) continue;
      const p = cities[c] || cities[ALIASES[c]];
      if (valid(p)) return { lat: p[0], lon: p[1], approx: false };
    }
    // la "città" a volte è già il Paese (annunci con solo "Germania")
    const p = countries[normKey(country)] || countries[normKey(city)];
    return valid(p) ? { lat: p[0], lon: p[1], approx: true } : null;
  }

  // ================================================================
  //  GEOCODIFICA DELL'INDIRIZZO (opzionale, attivata dalla mappa)
  // ================================================================
  const GEOCODER_URL = 'https://nominatim.openstreetmap.org/search';
  /** Oltre questa distanza dalla città nota il risultato è considerato un omonimo e scartato. */
  const MAX_KM_FROM_CITY = 60;

  /**
   * Testo da geocodificare: l'indirizzo della sede più il Paese se non c'è già.
   * Vuoto se manca l'indirizzo o se è solo la città (lì la tabella locale basta).
   */
  function addressQuery(c) {
    const addr = String((c && c.address) || '').replace(/\s+/g, ' ').trim();
    if (!addr || normKey(addr) === normKey(c.city) || normKey(addr) === normKey(c.country)) return '';
    const country = String(c.country || '').trim();
    return country && !normKey(addr).includes(normKey(country)) ? addr + ', ' + country : addr;
  }

  /** URL di ricerca Nominatim: un solo risultato, nomi in italiano. */
  function geocodeUrl(query) {
    return GEOCODER_URL + '?format=jsonv2&limit=1&accept-language=it&q=' + encodeURIComponent(query);
  }

  /** Primo risultato di Nominatim → [lat, lon], oppure null. */
  function parseGeocode(json) {
    const r = Array.isArray(json) ? json[0] : null;
    const p = r ? [parseFloat(r.lat), parseFloat(r.lon)] : null;
    return valid(p) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 ? p : null;
  }

  /** Distanza in km (haversine). */
  function distanceKm(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  /**
   * Posizione di un'azienda: indirizzo geocodificato se è in `cache` (query → [lat, lon] | null)
   * e plausibile rispetto alla città nota, altrimenti locate().
   * @returns {{lat: number, lon: number, approx: boolean, exact?: boolean}|null}
   */
  function resolve(c, table, cache) {
    const byCity = locate(c.city, c.country, table);
    const q = cache ? addressQuery(c) : '';
    const p = q ? cache[q] : null;
    if (!valid(p)) return byCity;
    if (byCity && !byCity.approx && distanceKm(p, [byCity.lat, byCity.lon]) > MAX_KM_FROM_CITY) return byCity;
    return { lat: p[0], lon: p[1], approx: false, exact: true };
  }

  /** Aziende nello stesso punto: la k-esima (da 1) si sposta su una spirale ad angolo aureo, così restano cliccabili. */
  function spiral(lat, lon, k) {
    if (k <= 1) return [lat, lon];
    const a = k * 2.39996, r = 0.0025 * Math.sqrt(k);
    const la = lat + Math.sin(a) * r;
    return [la, lon + Math.cos(a) * r / Math.cos(la * Math.PI / 180)];
  }

  /** "Città, Paese"; solo il Paese se la città manca o coincide. */
  function place(c) {
    if (!c.city || c.city === c.country) return c.country || c.city || '';
    return c.country ? c.city + ', ' + c.country : c.city;
  }

  /** Chiave di un punto: stesse coordinate (a 4 decimali, ~10 m) → stesso punto. */
  const pointKey = (lat, lon) => lat.toFixed(4) + ',' + lon.toFixed(4);

  /**
   * Aziende raggruppate per città, con i totali: una bolla per città sulla mappa vista da lontano.
   * La città è il punto della tabella locale (lo stesso per "Munich" e "München"); con «Indirizzi esatti»
   * una sede geocodificata resta nella sua città. Le aziende con posizione approssimata (centro del Paese)
   * formano un gruppo a parte, etichettato col solo Paese.
   * @param {object[]} list   aziende con .geo (quelle senza vengono ignorate), già filtrate
   * @param {object} table    cities.json
   * @returns {{key: string, label: string, lat: number, lon: number, approx: boolean, companies: object[], jobs: number}[]}
   *          per numero di annunci decrescente; dentro ogni gruppo le aziende con più annunci prima
   */
  function groupByCity(list, table) {
    const groups = new Map();
    for (const c of list || []) {
      if (!c || !c.geo) continue;
      const centre = c.geo.exact ? (locate(c.city, c.country, table) || c.geo) : c.geo;
      const key = (centre.approx ? '~' : '') + pointKey(centre.lat, centre.lon);
      let g = groups.get(key);
      if (!g) {
        g = { key, label: centre.approx ? (c.country || place(c)) : place(c), lat: centre.lat, lon: centre.lon, approx: !!centre.approx, companies: [], jobs: 0 };
        groups.set(key, g);
      }
      g.companies.push(c);
      g.jobs += c.jobs || 0;
    }
    const byJobs = (a, b) => (b.jobs || 0) - (a.jobs || 0);
    for (const g of groups.values()) g.companies.sort((a, b) => byJobs(a, b) || String(a.name).localeCompare(String(b.name), 'it'));
    return Array.from(groups.values()).sort((a, b) => byJobs(a, b) || a.label.localeCompare(b.label, 'it'));
  }

  /** Stessa azienda su siti diversi: gli ID sono per-sito, quindi si unisce per nome normalizzato. */
  const nameKey = (name) => Companies.companyKey({ company: name });

  const isProfile = (u) => /linkedin\.com\/company\//i.test(u || '');

  /**
   * Aziende di tutti i siti in un'unica lista.
   * @param {{site: {id: string, label: string}, jobs: object[], host: string}[]} entries
   * @returns {object[]} righe di buildCompanies più: sources[], sourceIds[], jobList[] (jobs = somma, maxScore = massimo)
   */
  function mergeSites(entries) {
    const merged = new Map();
    for (const { site, jobs, host } of entries) {
      const byName = new Map();
      for (const j of jobs || []) {
        if (!j.company) continue;
        const k = nameKey(j.company);
        if (!byName.has(k)) byName.set(k, []);
        byName.get(k).push({
          title: j.title || '', location: j.location || '', salary: j.salary || '',
          score: j.match && j.match.score != null ? j.match.score : null, url: j.url || ''
        });
      }
      const seen = new Set(); // più ID con lo stesso nome nello stesso sito: gli annunci si attaccano una volta sola
      for (const row of Companies.buildCompanies(jobs || [], host)) {
        const k = nameKey(row.name);
        const list = seen.has(k) ? [] : (byName.get(k) || []);
        seen.add(k);
        const cur = merged.get(k);
        if (!cur) {
          merged.set(k, { ...row, sources: [site.label], sourceIds: [site.id], jobList: list.slice() });
          continue;
        }
        if (!cur.sourceIds.includes(site.id)) { cur.sources.push(site.label); cur.sourceIds.push(site.id); }
        cur.jobs += row.jobs;
        cur.jobList.push(...list);
        if (row.maxScore != null) cur.maxScore = cur.maxScore == null ? row.maxScore : Math.max(cur.maxScore, row.maxScore);
        for (const f of ['url', 'business', 'businessDesc', 'country', 'city', 'address', 'employees']) if (!cur[f]) cur[f] = row[f];
        // il profilo vero (da LinkedIn) vince sulla ricerca per nome generata
        if (isProfile(row.linkedin) && !isProfile(cur.linkedin)) cur.linkedin = row.linkedin;
      }
    }
    return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  }

  const api = {
    ALIASES, GEOCODER_URL, MAX_KM_FROM_CITY, normKey, candidates, locate, spiral, place, mergeSites, pointKey, groupByCity,
    addressQuery, geocodeUrl, parseGeocode, distanceKm, resolve
  };
  root.SSGeo = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
