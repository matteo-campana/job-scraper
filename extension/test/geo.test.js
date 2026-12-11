// Test di geo.js (puro, senza jsdom): coordinate locali, alias, merge tra siti, spirale, tabella.
// Uso: cd extension/test && node geo.test.js
const assert = require('node:assert/strict');
const path = require('node:path');
const EXT = path.join(__dirname, '..');
const G = require(path.join(EXT, 'geo.js'));
const C = require(path.join(EXT, 'companies.js'));
const TABLE = require(path.join(EXT, 'cities.json'));

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✓', name); };

test('città esatta → coordinate, approx false', () => {
  const p = G.locate('Berlin', 'Germania', TABLE);
  assert.deepEqual(p, { lat: 52.52, lon: 13.405, approx: false });
});

test('maiuscole, diacritici e alias (MÜNCHEN, Munich, Koln, Cologne)', () => {
  const muc = G.locate('Munich', '', TABLE);
  assert.equal(G.locate('MÜNCHEN', '', TABLE).lat, muc.lat);
  assert.equal(G.locate('München', '', TABLE).lat, muc.lat);
  assert.equal(G.locate('Koln', '', TABLE).lat, G.locate('Cologne', '', TABLE).lat);
  assert.equal(G.locate('Cologne', '', TABLE).approx, false);
});

test('suffisso "bei …" e tra parentesi → città base', () => {
  assert.equal(G.locate('Garching bei München', '', TABLE).approx, false);
  assert.equal(G.locate('Alba (Cuneo)', '', TABLE).approx, false);
  assert.equal(G.locate('Roma, Lazio', '', TABLE).approx, false);
});

test('città sconosciuta → centro del Paese con approx true', () => {
  const p = G.locate('Atlantis', 'Germania', TABLE);
  assert.equal(p.approx, true);
  assert.ok(isNum(p.lat) && isNum(p.lon));
});

test('città sconosciuta e Paese sconosciuto → null', () => {
  assert.equal(G.locate('Atlantis', 'Narnia', TABLE), null);
  assert.equal(G.locate('', '', TABLE), null);
});

test('"città" che è in realtà un Paese → centroide', () => {
  assert.equal(G.locate('Germania', '', TABLE).approx, true);
});

test('normKey: minuscolo, senza diacritici, ß → ss', () => {
  assert.equal(G.normKey('  Düsseldorf  Süd '), 'dusseldorf sud');
  assert.equal(G.normKey('Straße'), 'strasse');
});

test('spirale: k=1 invariato, k>1 spostato di poco e sempre distinto', () => {
  assert.deepEqual(G.spiral(45, 9, 1), [45, 9]);
  const pts = [2, 3, 4, 5].map((k) => G.spiral(45, 9, k));
  for (const [la, lo] of pts) {
    assert.ok(Math.abs(la - 45) < 0.01 && Math.abs(lo - 9) < 0.02);
  }
  assert.equal(new Set(pts.map((p) => p.join(','))).size, pts.length);
});

test('place: "Città, Paese", solo Paese se città vuota o uguale', () => {
  assert.equal(G.place({ city: 'Berlin', country: 'Germania' }), 'Berlin, Germania');
  assert.equal(G.place({ city: '', country: 'Germania' }), 'Germania');
  assert.equal(G.place({ city: 'Germania', country: 'Germania' }), 'Germania');
});

const stepstone = { id: 'stepstone', label: 'StepStone' };
const linkedin = { id: 'linkedin', label: 'LinkedIn' };
const job = (company, extra = {}) => ({
  company, title: 'Dev ' + company, location: 'Berlin', url: 'https://x.test/' + company, match: { score: 60 }, ...extra
});

test('merge: stessa azienda su StepStone e LinkedIn → una riga, due fonti, annunci sommati', () => {
  const rows = G.mergeSites([
    { site: stepstone, host: 'www.stepstone.de', jobs: [
      job('Bechtle AG', { companyId: '111', match: { score: 70 } }),
      job('Bechtle AG', { companyId: '111', match: { score: 40 } })
    ] },
    { site: linkedin, host: 'www.linkedin.com', jobs: [
      job('Bechtle AG', { companyId: '', match: { score: 85 }, companyUrl: 'https://www.linkedin.com/company/bechtle/' })
    ] }
  ]);
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.deepEqual(r.sources, ['StepStone', 'LinkedIn']);
  assert.equal(r.jobs, 3);
  assert.equal(r.maxScore, 85);
  assert.equal(r.jobList.length, 3);
  assert.equal(r.linkedin, 'https://www.linkedin.com/company/bechtle/');
});

test('merge: aziende diverse restano separate e ordinate per nome', () => {
  const rows = G.mergeSites([{ site: stepstone, host: 'www.stepstone.de', jobs: [job('Zeta GmbH'), job('Alpha SE')] }]);
  assert.deepEqual(rows.map((r) => r.name), ['Alpha SE', 'Zeta GmbH']);
  assert.deepEqual(rows[0].sources, ['StepStone']);
});

test('addressQuery: indirizzo + Paese; vuoto senza indirizzo o se è solo la città', () => {
  assert.equal(G.addressQuery({ address: 'HDI-Platz 1,  Hannover', city: 'Hannover', country: 'Germania' }), 'HDI-Platz 1, Hannover, Germania');
  assert.equal(G.addressQuery({ address: 'Via Roma 1, Torino, Italia', city: 'Torino', country: 'Italia' }), 'Via Roma 1, Torino, Italia');
  assert.equal(G.addressQuery({ address: 'London', city: 'London', country: 'Regno Unito' }), '');
  assert.equal(G.addressQuery({ address: '', city: 'Berlin', country: 'Germania' }), '');
});

test('geocodeUrl e parseGeocode (risposta Nominatim)', () => {
  const u = new URL(G.geocodeUrl('HDI-Platz 1, Hannover'));
  assert.equal(u.origin + u.pathname, G.GEOCODER_URL);
  assert.equal(u.searchParams.get('q'), 'HDI-Platz 1, Hannover');
  assert.equal(u.searchParams.get('limit'), '1');
  assert.deepEqual(G.parseGeocode([{ lat: '52.3795', lon: '9.8125' }]), [52.3795, 9.8125]);
  assert.equal(G.parseGeocode([]), null);
  assert.equal(G.parseGeocode([{ lat: 'x', lon: '1' }]), null);
  assert.equal(G.parseGeocode({ error: 'x' }), null);
});

test('resolve: indirizzo in cache → posizione esatta; senza cache o lontano dalla città → città', () => {
  const c = { address: 'HDI-Platz 1, Hannover', city: 'Hannover', country: 'Germania' };
  const q = G.addressQuery(c);
  const byCity = G.locate('Hannover', 'Germania', TABLE);
  assert.deepEqual(G.resolve(c, TABLE, null), byCity);
  assert.deepEqual(G.resolve(c, TABLE, {}), byCity);
  assert.deepEqual(G.resolve(c, TABLE, { [q]: null }), byCity);
  assert.deepEqual(G.resolve(c, TABLE, { [q]: [52.3795, 9.8125] }), { lat: 52.3795, lon: 9.8125, approx: false, exact: true });
  // omonimo in un altro Paese: scartato
  assert.deepEqual(G.resolve(c, TABLE, { [q]: [40.7, -74] }), byCity);
  // città non in tabella (solo Paese, approx): l'indirizzo vince
  const far = { address: 'Hauptstr. 3, 99999 Kleinstadt', city: 'Kleinstadt', country: 'Germania' };
  assert.equal(G.resolve(far, TABLE, { [G.addressQuery(far)]: [50.1, 10.2] }).exact, true);
  assert.ok(G.distanceKm([52.52, 13.405], [48.137, 11.575]) > 480 && G.distanceKm([52.52, 13.405], [48.137, 11.575]) < 520);
});

test('merge: l\'indirizzo passa dalle righe aziende alla mappa', () => {
  const rows = G.mergeSites([{ site: stepstone, host: 'www.stepstone.de', jobs: [
    job('HDI AG', { companyId: '9', companyInfo: { id: '9', address: 'HDI-Platz 1, Hannover', city: 'Hannover', country: 'DE', industries: [] } })
  ] }]);
  assert.equal(rows[0].address, 'HDI-Platz 1, Hannover');
});

test('Regno Unito, Spagna e Polonia: nomi locali, italiani e inglesi; ł → l; aree metropolitane di LinkedIn', () => {
  const same = (a, b) => {
    const pa = G.locate(a, '', TABLE), pb = G.locate(b, '', TABLE);
    assert.ok(pa && pb && !pa.approx && !pb.approx, `${a} / ${b} non trovate`);
    assert.deepEqual([pa.lat, pa.lon], [pb.lat, pb.lon], `${a} ≠ ${b}`);
  };
  same('Varsavia', 'Warszawa');
  same('Warsaw', 'Warszawa');
  same('Kraków', 'Cracovia');
  same('Wrocław', 'Breslavia');
  same('Gdańsk', 'Danzica');
  same('Łódź', 'Lodz');
  same('Edimburgo', 'Edinburgh');
  same('Area metropolitana di Londra', 'London');
  same('Greater Manchester Area', 'Manchester');
  same('Warsaw Metropolitan Area', 'Warszawa');
  same('Siviglia', 'Sevilla');
  same('Barcellona', 'Barcelona');
  same('A Coruña', 'La Coruña');
  same('Palma de Mallorca', 'Palma');
  assert.equal(G.normKey('Łódź'), 'lodz');
  assert.equal(G.locate('Leeds, England, United Kingdom', 'Regno Unito', TABLE).approx, false);
  assert.equal(G.locate('Paesino', 'España', TABLE).approx, true, 'Paese in spagnolo → centroide');
  assert.equal(G.locate('Paesino', 'Scozia', TABLE).approx, true);
});

test('Francia, Paesi Bassi e Belgio: nomi italiani, inglesi, francesi e olandesi; regioni metropolitane', () => {
  const same = (a, b) => {
    const pa = G.locate(a, '', TABLE), pb = G.locate(b, '', TABLE);
    assert.ok(pa && pb && !pa.approx && !pb.approx, `${a} / ${b} non trovate`);
    assert.deepEqual([pa.lat, pa.lon], [pb.lat, pb.lon], `${a} ≠ ${b}`);
  };
  same('Marsiglia', 'Marseille');
  same('Lione', 'Lyon');
  same('Tolosa', 'Toulouse');
  same('Saint-Étienne', 'Saint Etienne');
  same('Paris La Défense', 'La Défense');
  same('Greater Paris Metropolitan Region', 'Paris');
  same('Area metropolitana di Parigi', 'Paris');
  same("L'Aia", 'Den Haag');
  same('The Hague', "'s-Gravenhage");
  same('Den Bosch', "'s-Hertogenbosch");
  same('Anversa', 'Antwerpen');
  same('Anvers', 'Antwerp');
  same('Liegi', 'Liège');
  same('Luik', 'Lüttich');
  same('Gand', 'Ghent');
  same('Lovanio', 'Leuven');
  for (const [c, k] of [['Paesino', 'Nederland'], ['Paesino', 'Belgique'], ['Paesino', 'België'], ['Dorf', 'Frankreich']]) {
    assert.equal(G.locate(c, k, TABLE).approx, true, k);
  }
});

test('Svizzera, Austria e Portogallo: nomi italiani, francesi, tedeschi e inglesi; omonimi lasciati al Paese', () => {
  const same = (a, b) => {
    const pa = G.locate(a, '', TABLE), pb = G.locate(b, '', TABLE);
    assert.ok(pa && pb && !pa.approx && !pb.approx, `${a} / ${b} non trovate`);
    assert.deepEqual([pa.lat, pa.lon], [pb.lat, pb.lon], `${a} ≠ ${b}`);
  };
  same('Ginevra', 'Genève');
  same('Geneva', 'Genf');
  same('Losanna', 'Lausanne');
  same('Lucerna', 'Luzern');
  same('St. Gallen', 'San Gallo');
  same('Zug', 'Zugo');
  same('Biel/Bienne', 'Biel');
  same('Greater Zurich Area', 'Zürich');
  same('Salisburgo', 'Salzburg');
  same('Klagenfurt am Wörthersee', 'Klagenfurt');
  same('St. Pölten', 'Sankt Pölten');
  same('Lisbona', 'Lisboa');
  same('Lisbon', 'Area metropolitana di Lisbona');
  same('Oporto', 'Porto');
  assert.equal(G.locate('Guimarães', '', TABLE).approx, false);
  // "Baden" (Argovia o Bassa Austria) e "Cham" (Zugo o Baviera) sono ambigui: solo il centro del Paese indicato
  assert.equal(G.locate('Baden, Aargau', 'Svizzera', TABLE).approx, true);
  assert.equal(G.locate('Cham', 'Germania', TABLE).approx, true);
  for (const k of ['Österreich', 'Suisse', 'Portugal']) assert.equal(G.locate('Dorf', k, TABLE).approx, true, k);
});

test('Irlanda, Danimarca e Svezia: ø, æ, å e nomi italiani/inglesi', () => {
  const same = (a, b) => {
    const pa = G.locate(a, '', TABLE), pb = G.locate(b, '', TABLE);
    assert.ok(pa && pb && !pa.approx && !pb.approx, `${a} / ${b} non trovate`);
    assert.deepEqual([pa.lat, pa.lon], [pb.lat, pb.lon], `${a} ≠ ${b}`);
  };
  same('Dublino', 'Dublin, County Dublin, Ireland');
  same('Baile Átha Cliath', 'Dublin');
  same('Dún Laoghaire', 'Dun Laoghaire');
  same('København', 'Copenaghen');
  same('Greater Copenhagen', 'Copenhagen');
  same('Århus', 'Aarhus');
  same('Ålborg', 'Aalborg');
  same('Næstved', 'Naestved');
  same('Helsingør', 'Elsinore');
  same('Lyngby', 'Kongens Lyngby');
  same('Stoccolma', 'Greater Stockholm Metropolitan Area');
  same('Göteborg', 'Gothenburg');
  same('Malmö', 'Malmoe');
  same('Linköping', 'Linkoping');
  assert.equal(G.normKey('Bagsværd'), 'bagsvaerd');
  assert.equal(G.locate('Umeå', '', TABLE).approx, false);
  for (const k of ['Éire', 'Danmark', 'Dänemark', 'Sverige', 'Suède']) assert.equal(G.locate('Byn', k, TABLE).approx, true, k);
});

test('resto d\'Europa: nomi locali, italiani e inglesi; lettere speciali; Monaco decisa dal Paese', () => {
  const same = (a, b) => {
    const pa = G.locate(a, '', TABLE), pb = G.locate(b, '', TABLE);
    assert.ok(pa && pb && !pa.approx && !pb.approx, `${a} / ${b} non trovate`);
    assert.deepEqual([pa.lat, pa.lon], [pb.lat, pb.lon], `${a} ≠ ${b}`);
  };
  same('Praga', 'Praha');
  same('Prague', 'Praha 4');
  same('Bucarest', 'București');
  same('Cluj', 'Cluj-Napoca');
  same('Atene', 'Athens');
  same('Salonicco', 'Thessaloniki');
  same('Lubiana', 'Ljubljana');
  same('Zagabria', 'Zagreb');
  same('Belgrado', 'Beograd');
  same('Tiranë', 'Tirana');
  same('Prishtinë', 'Priština');
  same('Kiev', 'Kyiv');
  same('Leopoli', 'Lviv');
  same('Helsingfors', 'Greater Helsinki');
  same('Mosca', 'Moscow');
  same('San Pietroburgo', 'Sankt-Peterburg');
  same('Lussemburgo', 'Luxembourg');
  same("St. Julian's", 'San Ġiljan');
  same('Chișinău', 'Kishinev');
  same('İstanbul', 'Istanbul');
  for (const c of ['Reykjavík', 'Garðabær', 'Ħamrun', 'Diyarbakır', 'Győr', 'Tallinn', 'Rīga', 'Kaunas', 'Bratislava', 'Sofia', 'Nicosia', 'Vaduz', 'Andorra la Vella', 'San Marino', 'Città del Vaticano', 'Sarajevo', 'Podgorica', 'Skopje', 'Oslo', 'Tórshavn']) {
    assert.equal(G.locate(c, '', TABLE).approx, false, c);
  }
  assert.equal(G.normKey('Đakovo Þorlákshöfn'), 'dakovo thorlakshofn');
  // «Monaco» da sola resta Monaco di Baviera; con il Paese del Principato è Monte-Carlo
  same('Monaco', 'München');
  same('Monaco di Baviera', 'München');
  const mc = G.locate('Monaco', C.countryName('MC'), TABLE);
  assert.deepEqual([mc.lat, mc.lon], [G.locate('Monte Carlo', '', TABLE).lat, G.locate('Monte Carlo', '', TABLE).lon]);
  // ogni codice paese europeo (paese della sede su LinkedIn) ha almeno il centro del Paese
  const codes = 'DE AT CH IT NL BE FR LU ES PT GB IE PL CZ DK SE NO FI IS EE LV LT SK HU SI HR RO BG GR CY MT LI AD SM MC VA RS BA ME MK AL XK MD UA BY TR RU GI JE GG IM FO'.split(' ');
  for (const c of codes) assert.ok(G.locate('Paesino ignoto', C.countryName(c), TABLE), c);
  for (const k of ['Česko', 'Magyarország', 'Hrvatska', 'Shqipëria', 'Türkiye', 'Ísland', 'Bosnia ed Erzegovina', 'Ucraina', 'Bielorussia']) {
    assert.equal(G.locate('Paesino ignoto', k, TABLE).approx, true, k);
  }
});

test('cities.json: chiavi già normalizzate e coordinate valide', () => {
  for (const group of ['cities', 'countries']) {
    for (const [k, p] of Object.entries(TABLE[group])) {
      assert.equal(G.normKey(k), k, `chiave non normalizzata: ${k}`);
      assert.ok(Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]), `coordinate invalide: ${k}`);
      assert.ok(Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180, `fuori range: ${k}`);
    }
  }
  assert.ok(Object.keys(TABLE.cities).length > 100);
});

test('groupByCity: una città, totali di aziende e annunci; alias nello stesso gruppo; più annunci prima', () => {
  const co = (name, city, country, jobs, extra = {}) => {
    const c = { name, city, country, jobs, ...extra };
    c.geo = extra.geo || G.resolve(c, TABLE, null);
    return c;
  };
  const list = [
    co('Acme', 'Roma', 'Italia', 3),
    co('Beta', 'Rome', 'Italia', 10),       // alias: stessa città
    co('Gamma', 'Milano', 'Italia', 2),
    co('Delta', 'Roma, Lazio', 'Italia', 1),
    co('Senza posizione', 'Atlantis', 'Narnia', 5),
    co('Ignota 1', 'Paesino', 'Germania', 1),
    co('Ignota 2', 'Altrove', 'Germania', 2)
  ];
  const groups = G.groupByCity(list, TABLE);
  assert.equal(groups.length, 3, 'Roma, Milano e "Germania" (approssimate); quella senza posizione è esclusa');
  const [roma, de, mi] = groups;
  assert.equal(roma.label, 'Roma, Italia', 'etichetta dalla città');
  assert.deepEqual(roma.companies.map((c) => c.name), ['Beta', 'Acme', 'Delta']);
  assert.equal(roma.jobs, 14);
  assert.equal(roma.approx, false);
  assert.deepEqual([roma.lat, roma.lon], [list[0].geo.lat, list[0].geo.lon]);
  assert.equal(de.label, 'Germania');
  assert.equal(de.approx, true);
  assert.equal(de.jobs, 3);
  assert.deepEqual(de.companies.map((c) => c.name), ['Ignota 2', 'Ignota 1']);
  assert.equal(mi.jobs, 2);
  assert.deepEqual(G.groupByCity([], TABLE), []);
});

test('groupByCity: con «Indirizzi esatti» una sede geocodificata resta nella sua città', () => {
  const roma = G.locate('Roma', 'Italia', TABLE);
  const a = { name: 'A', city: 'Roma', country: 'Italia', jobs: 2, geo: { lat: roma.lat + 0.03, lon: roma.lon - 0.02, approx: false, exact: true } };
  const b = { name: 'B', city: 'Roma', country: 'Italia', jobs: 1, geo: { ...roma } };
  const groups = G.groupByCity([a, b], TABLE);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].jobs, 3);
  assert.deepEqual([groups[0].lat, groups[0].lon], [roma.lat, roma.lon], 'la bolla sta sul centro della città');
});

console.log(`geo.test.js: ${n} test OK`);
