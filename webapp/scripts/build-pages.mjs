/* Builds the pages that search engines and people without a game in mind land
 * on: the rivers and reservoirs, the cities and the English start page. The
 * games live on one address, so without these pages there is nothing to find.
 *
 * Lists and maps come from the same data as the games. The script also writes
 * sitemap.xml, the address list in indexnow.json, llms.txt and the blind map
 * for printing.
 *
 * Run `npm run build:pages` after changing the texts below or the map data.
 * A test fails when the files in the repository are out of date.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CITIES } from '../js/cities.js';
import { RESERVOIRS, RIVERS, nearestReservoir, nearestRiver } from '../js/rivers-core.js';
import { linesOfKind, placeName } from '../js/rivers-map.js';
import { EN } from '../js/translations.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mapik.adriansliacky.sk/';
const BLIND_MAP = 'assets/slepa-mapa-slovenska-rieky.svg';
const HOME_UPDATED = '2026-12-15';

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const mapData = readJson('data/rivers.json');
const maps = readJson('data/maps.json');

const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const round = (value) => Number(value.toFixed(1));
const pathOf = (line) => `M${line.map((point) => point.map(round).join(' ')).join('L')}`;

/* --- maps ----------------------------------------------------------------- */

const VIEW_BOX = `-6 -6 ${mapData.width + 12} ${mapData.height + 12}`;
const land = `<path class="land" d="${pathOf(mapData.border)}Z"/>`;
const riverLines = RIVERS.map(({ id }) => `<path d="${mapData.rivers[id].map(pathOf).join('')}"/>`).join('');
const reservoirDots = RESERVOIRS.map(({ id }) => {
  const [x, y] = mapData.reservoirs[id].at;
  return `<circle cx="${x}" cy="${y}" r="4"/>`;
}).join('');

/** Every river and reservoir with its name, in the largest size that fits. */
function namedRivers() {
  const lines = { ...mapData.rivers, ...linesOfKind(mapData, 'reservoir') };
  const items = [...RIVERS, ...RESERVOIRS].sort((a, b) => lines[a.id].flat().length - lines[b.id].flat().length);
  const dots = RESERVOIRS.map(({ id }) => mapData.reservoirs[id].at);
  for (let size = 12; size >= 7; size -= 0.5) {
    const taken = [];
    const names = [];
    const complete = items.every((item) => {
      const reservoir = item.kind === 'reservoir';
      const place = placeName(lines[item.id], item.name, size, {
        taken: [...taken, ...dots.filter((dot) => dot !== mapData.reservoirs[item.id]?.at)],
        width: mapData.width,
        aside: 0.7,
        owns: ([x, y]) => (reservoir
          ? nearestReservoir({ x, y }, mapData.reservoirs, Infinity)
          : nearestRiver({ x, y }, mapData.rivers, Infinity)) === item.id,
      });
      taken.push(...place.points);
      const name = escape(item.name);
      const kind = reservoir ? ' class="dam"' : '';
      names.push(place.d
        ? `<path id="n-${item.id}" class="guide" d="${place.d}"/><text${kind}><textPath href="#n-${item.id}" startOffset="50%" text-anchor="middle">${name}</textPath></text>`
        : `<text${kind} x="${round(place.x)}" y="${round(place.y)}">${name}</text>`);
      return place.clear;
    });
    if (complete) return `<g class="names" font-size="${size}">${names.join('')}</g>`;
  }
  throw new Error('The names of the rivers do not fit on the map.');
}

/** City names beside their dots. Where there is no room, the dot stays alone. */
function namedCities() {
  const size = 10;
  const boxes = CITIES.map(({ x, y }) => [x - 4, y - 4, x + 4, y + 4]);
  const crosses = ([a, b, c, d]) => boxes.some(([e, f, g, h]) => a < g && c > e && b < h && d > f);
  const names = [];
  for (const { label, x, y } of [...CITIES].sort((a, b) => Number(a.level) - Number(b.level))) {
    const width = label.length * size * 0.5;
    const places = [[x + 6, y + 3.5], [x - 6 - width, y + 3.5], [x - width / 2, y - 6.5], [x - width / 2, y + 13.5], [x + 5, y - 4], [x + 5, y + 11], [x - 5 - width, y - 4], [x - 5 - width, y + 11]];
    const free = places.find(([left, base]) => left > 0 && left + width < mapData.width
      && !crosses([left, base - size * 0.75, left + width, base + size * 0.2]));
    if (!free) continue;
    boxes.push([free[0], free[1] - size * 0.75, free[0] + width, free[1] + size * 0.2]);
    names.push(`<text x="${round(free[0])}" y="${round(free[1])}">${escape(label)}</text>`);
  }
  const dots = CITIES.map(({ x, y, level }) => `<circle class="level-${level}" cx="${x}" cy="${y}" r="3.6"/>`).join('');
  return `<g>${dots}</g><g class="names is-city" font-size="${size}">${names.join('')}</g>`;
}

const inlineMap = (label, content) => `<div class="map-scroll" tabindex="0" role="group" aria-label="${escape(label)}"><svg class="page-map" viewBox="${VIEW_BOX}" role="img" aria-label="${escape(label)}">${land}${content}</svg></div>`;

const printMap = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW_BOX}" width="${mapData.width + 12}" height="${mapData.height + 12}">
<title>Slepá mapa Slovenska: rieky a vodné nádrže</title>
<desc>Mapové údaje © prispievatelia OpenStreetMap, licencia ODbL (openstreetmap.org/copyright)</desc>
<rect x="-6" y="-6" width="100%" height="100%" fill="#fff"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path stroke="#c4302b" stroke-width="1.8" stroke-dasharray="12 4 2 4" d="${pathOf(mapData.border)}Z"/>
<g stroke="#0a62a9" stroke-width="1.8">${riverLines}</g>
</g>
<g fill="#084c84">${reservoirDots}</g>
<text x="${mapData.width}" y="${mapData.height - 2}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="11" fill="#555">Mapové údaje © prispievatelia OpenStreetMap (ODbL)</text>
</svg>
`;

/* --- texts ---------------------------------------------------------------- */

const ENGLISH_NAMES = { dunaj: 'Danube', tisa: 'Tisza' };

const itemList = (items, lang) => `<ol class="names-list" start="${items[0].no}">
${items.map((item) => `<li id="${item.id}"><b>${escape(item.name)}</b>${lang === 'en' && ENGLISH_NAMES[item.id] ? ` (${ENGLISH_NAMES[item.id]})` : ''} <span>${escape(item[lang])}</span></li>`).join('\n')}
</ol>`;

const cityList = (level) => `<ul class="names-list is-short">
${CITIES.filter((city) => city.level === level).map(({ label }) => `<li>${escape(label)}</li>`).join('\n')}
</ul>`;
const cityCount = (level) => CITIES.filter((city) => city.level === level).length;

/**
 * Objects on a map that are places. Graticule lines, the scale bar and the
 * border are legend items (markSymbol="legend"), so they are left out.
 */
export function placeCount(mef) {
  return [...String(mef).matchAll(/<node\b[^>]*>/g)]
    .filter(([tag]) => /\smarkX="/.test(tag) && !/\smarkSymbol="legend"/.test(tag))
    .length;
}

const MAP_ORDER = ['slovensko', 'europa', 'svet', 'afrika', 'azia', 'australia', 'severna_amerika', 'juzna_amerika'];
const mapPlaces = (key) => placeCount(fs.readFileSync(path.join(ROOT, 'data/maps', `${key}.mef`), 'utf8'));
const mapList = () => `<ul class="names-list is-short">
${MAP_ORDER.map((key) => maps.find((map) => map.key === key)).map((map) => `<li><a href="{app}mode=test&amp;map=${map.key}">${escape(EN[map.label] || map.label)}</a> <span>${mapPlaces(map.key)} places</span></li>`).join('\n')}
</ul>`;

const questions = (list) => list.map(([question, answer]) => `<h3>${question}</h3>\n<p>${answer}</p>`).join('\n');

/* `{app}` is the address of the games in the language of the page, up to the
 * first parameter. `{root}` is the way back to the site root. */
const PAGES = [
  {
    path: 'slepa-mapa-slovenska/',
    lang: 'sk',
    pair: 'en/slovakia-rivers-map-quiz/',
    updated: '2026-12-15',
    image: 'assets/share/rieky.png',
    name: 'Rieky a vodné nádrže',
    title: 'Slepá mapa Slovenska: rieky a vodné nádrže online',
    description: 'Precvič si slepú mapu 35 riek a 16 vodných nádrží Slovenska. Skúška nanečisto, mapa s názvami, zoznam s popisom a slepá mapa na vytlačenie. Zadarmo.',
    lead: 'Na tejto slepej mape sa naučíš 35 riek a 16 vodných nádrží Slovenska. Hľadáš ich na mape, pomenúvaš ich a nakoniec si vyskúšaš celú skúšku nanečisto. Zadarmo a bez registrácie, na telefóne aj na počítači.',
    actions: [['{app}mode=rivers', 'Začať trénovať'], ['{app}mode=rivers&amp;format=exam', 'Skúška nanečisto']],
    about: ['Rieky na Slovensku', 'Vodné nádrže na Slovensku', 'Geografia Slovenska'],
    body: () => `
<section>
<h2>Mapa riek Slovenska s názvami</h2>
${inlineMap('Mapa Slovenska s názvami 35 riek a 16 vodných nádrží', `<g class="rivers">${riverLines}</g><g class="dams">${reservoirDots}</g>${namedRivers()}`)}
<p class="caption">Rieky sú modré čiary, vodné nádrže sú body s tučným názvom. <a href="{app}mode=rivers&amp;format=learn">Otvoriť mapu, ktorá sa dá priblížiť</a></p>
</section>
<section>
<h2>Rieky Slovenska: zoznam 35 riek</h2>
${itemList(RIVERS, 'sk')}
</section>
<section>
<h2>Vodné nádrže Slovenska: zoznam 16 nádrží</h2>
${itemList(RESERVOIRS, 'sk')}
</section>
<section>
<h2>Slepá mapa na vytlačenie</h2>
<p>Tá istá mapa bez názvov. Otvor ju, vytlač naležato a dopíš rieky a nádrže rukou.</p>
<a class="print-map" href="{root}${BLIND_MAP}"><img src="{root}${BLIND_MAP}" alt="Slepá mapa riek a vodných nádrží Slovenska bez názvov" width="1005" height="532" loading="lazy"><span>Otvoriť slepú mapu na vytlačenie</span></a>
</section>
<section>
<h2>Ako sa slepú mapu naučiť</h2>
<ol class="steps">
<li><a href="{app}mode=rivers&amp;format=learn">Prezri si mapu s názvami</a> a všimni si, do ktorej rieky sa ktorá vlieva.</li>
<li>Začni <a href="{app}mode=rivers&amp;format=find&amp;set=main">hlavnými riekami</a>, potom pridaj <a href="{app}mode=rivers&amp;format=find&amp;set=small">ďalšie rieky</a> a <a href="{app}mode=rivers&amp;format=find&amp;set=reservoirs">vodné nádrže</a>.</li>
<li>Zopakuj si len to, v čom si spravil chybu. Hra si to pamätá.</li>
<li>Na záver skús <a href="{app}mode=rivers&amp;format=exam">skúšku nanečisto</a>: pomenuješ všetkých 51 riek a nádrží a vyhodnotenie dostaneš na konci.</li>
</ol>
</section>
<section class="questions">
<h2>Otázky a odpovede</h2>
${questions([
    ['Ktorá rieka je na Slovensku najdlhšia?', 'Váh. Vzniká sútokom Bieleho a Čierneho Váhu, preteká cez Žilinu, Trenčín a Piešťany a v Komárne sa vlieva do Dunaja.'],
    ['Ktoré slovenské rieky patria k úmoriu Baltského mora?', 'Zo zoznamu Poprad a Dunajec. Ostatné rieky odtekajú do Čierneho mora.'],
    ['Ktoré rieky tvoria hranicu Slovenska?', 'Časť štátnej hranice tvoria napríklad Dunaj a Ipeľ s Maďarskom, Morava s Českom a Rakúskom a Dunajec s Poľskom.'],
    ['Prečo je Orava v zozname dvakrát?', 'Orava je rieka aj vodná nádrž. Rieka z nádrže vyteká, preto má v zozname čísla 13 a 41.'],
  ])}
</section>`,
  },
  {
    path: 'mesta-slovenska/',
    lang: 'sk',
    pair: 'en/slovakia-cities-map-quiz/',
    updated: '2026-12-15',
    image: 'assets/share/mesta.png',
    name: 'Mestá Slovenska',
    title: 'Mestá Slovenska na slepej mape: 74 miest online',
    description: 'Nájdeš na slepej mape Žilinu, Levice aj Sninu? Precvič si 74 slovenských miest v troch obtiažnostiach. Mapa s názvami, zoznam miest a hra zadarmo.',
    lead: 'Dostaneš názov mesta a klikneš na mapu tam, kde podľa teba leží. Hra ti ukáže správne miesto aj to, o koľko kilometrov si vedľa. V mape je 74 slovenských miest. Zadarmo a bez registrácie.',
    actions: [['{app}mode=distance&amp;map=slovensko', 'Hrať Traf sa!'], ['{app}view=atlas', 'Otvoriť atlas miest']],
    about: ['Mestá na Slovensku', 'Geografia Slovenska'],
    body: () => `
<section>
<h2>Mapa miest Slovenska s názvami</h2>
${inlineMap('Mapa Slovenska so 74 mestami', `<g class="rivers is-faint">${riverLines}</g>${namedCities()}`)}
<p class="caption"><span class="key level-1">ľahká</span> <span class="key level-2">stredná</span> <span class="key level-3">ťažká obtiažnosť</span> <a href="{app}view=atlas">Vyhľadať mesto v atlase</a></p>
</section>
<section>
<h2>Ľahká obtiažnosť: ${cityCount('1')} miest</h2>
${cityList('1')}
</section>
<section>
<h2>Stredná obtiažnosť: ďalších ${cityCount('2')} miest</h2>
${cityList('2')}
</section>
<section>
<h2>Ťažká obtiažnosť: ďalších ${cityCount('3')} miest</h2>
${cityList('3')}
</section>
<section>
<h2>Ako si mestá precvičiť</h2>
<ol class="steps">
<li>Pozri si mestá v <a href="{app}view=atlas">atlase</a>. Po kliknutí na mesto uvidíš, kde leží.</li>
<li>V hre <a href="{app}mode=test&amp;map=slovensko">Vyskúšaj sa!</a> vyberáš správnu značku z niekoľkých možností.</li>
<li>V hre <a href="{app}mode=distance&amp;map=slovensko">Traf sa!</a> už značky nie sú a polohu určíš naspamäť.</li>
</ol>
</section>`,
  },
  {
    path: 'en/',
    lang: 'en',
    pair: '',
    updated: '2026-12-15',
    image: 'assets/share/rieky.png',
    name: 'Mapik',
    title: 'Slovakia Map Quiz and Geography Games | Mapik',
    description: 'Mapik replaces Editor máp 2 (2010) in your browser: map quizzes of Slovakia, Europe and the world on eight maps, a mock exam and a map editor. Free.',
    lead: 'Mapik is a free set of map games. Learn the rivers, reservoirs and cities of Slovakia on a blind map, or play on maps of Europe, the world and five more continents. It runs in the browser on a phone, tablet or computer, with no account.',
    actions: [['{app}mode=rivers', 'Play the rivers quiz'], ['{root}?lang=en', 'See all games']],
    about: ['Geography of Slovakia', 'Geography'],
    body: () => `
<section>
<h2>Learn the map of Slovakia</h2>
<ul class="page-links">
<li><a href="slovakia-rivers-map-quiz/">Rivers and reservoirs of Slovakia</a> <span>35 rivers and 16 reservoirs with a labelled map, a printable blind map and a mock exam.</span></li>
<li><a href="slovakia-cities-map-quiz/">Cities of Slovakia</a> <span>74 cities in three levels, with a labelled map.</span></li>
</ul>
</section>
<section>
<h2>Games</h2>
<ul class="page-links">
<li><a href="{app}mode=distance">Aim!</a> <span>You get a name and click where it is. The closer you are, the more points you get.</span></li>
<li><a href="{app}mode=test">Test yourself!</a> <span>Several markers are on the map. Choose the one that belongs to the name.</span></li>
<li><a href="{app}mode=puzzle">Assemble!</a> <span>Drag a country, region or lake to its place on the map.</span></li>
<li><a href="{app}editor=1">Map editor</a> <span>Change layers and colours, add your own markers, draw, then save, export or print the map.</span></li>
</ul>
</section>
<section>
<h2>Eight maps</h2>
${mapList()}
</section>
<section>
<h2>About Mapik</h2>
<p>Mapik replaces Editor máp 2, a Slovak school program from 2010, right in your browser, with the same eight maps, the activities Test yourself!, Aim! and Assemble!, the map editor, and the same controls and rules. It adds the blind map of rivers and reservoirs, and the interface is in Slovak and English.</p>
<p>Mapik is an independent project by <a href="https://adriansliacky.sk/">Adrian Sliacky</a>. It is not affiliated with Editor máp 2 or its authors.</p>
</section>`,
  },
  {
    path: 'en/slovakia-rivers-map-quiz/',
    lang: 'en',
    pair: 'slepa-mapa-slovenska/',
    updated: '2026-12-15',
    image: 'assets/share/rieky.png',
    name: 'Rivers and reservoirs',
    title: 'Slovakia Rivers Map Quiz: 35 Rivers, 16 Reservoirs',
    description: 'Learn the rivers of Slovakia on a blind map: a free quiz with 35 rivers and 16 reservoirs, a labelled map, a full list and a printable blank map.',
    lead: 'Learn 35 rivers and 16 reservoirs of Slovakia on a blind map. Find them, name them, then sit the whole mock exam. Free, with no sign-up, on a phone or a computer.',
    actions: [['{app}mode=rivers', 'Start practising'], ['{app}mode=rivers&amp;format=exam', 'Mock exam']],
    about: ['Rivers of Slovakia', 'Reservoirs of Slovakia', 'Geography of Slovakia'],
    body: () => `
<section>
<h2>Map of Slovak rivers with names</h2>
${inlineMap('Map of Slovakia with the names of 35 rivers and 16 reservoirs', `<g class="rivers">${riverLines}</g><g class="dams">${reservoirDots}</g>${namedRivers()}`)}
<p class="caption">Rivers are blue lines, reservoirs are dots with a bold name. Names are in Slovak. <a href="{app}mode=rivers&amp;format=learn">Open the map you can zoom</a></p>
</section>
<section>
<h2>List of 35 rivers in Slovakia</h2>
${itemList(RIVERS, 'en')}
</section>
<section>
<h2>List of 16 reservoirs in Slovakia</h2>
${itemList(RESERVOIRS, 'en')}
</section>
<section>
<h2>Printable blank map</h2>
<p>The same map without names. Open it, print it in landscape and write the names in by hand.</p>
<a class="print-map" href="{root}${BLIND_MAP}"><img src="{root}${BLIND_MAP}" alt="Blank map of the rivers and reservoirs of Slovakia" width="1005" height="532" loading="lazy"><span>Open the blank map for printing</span></a>
</section>
<section class="questions">
<h2>Questions and answers</h2>
${questions([
    ['What is the longest river in Slovakia?', 'The Váh. It forms where the Biely Váh and the Čierny Váh meet, flows through Žilina, Trenčín and Piešťany and joins the Danube in Komárno.'],
    ['Which Slovak rivers drain to the Baltic Sea?', 'On this list, the Poprad and the Dunajec. The others drain to the Black Sea.'],
    ['Which rivers form the border of Slovakia?', 'Parts of the border follow the Danube and the Ipeľ (Hungary), the Morava (Czechia and Austria) and the Dunajec (Poland).'],
  ])}
</section>`,
  },
  {
    path: 'en/slovakia-cities-map-quiz/',
    lang: 'en',
    pair: 'mesta-slovenska/',
    updated: '2026-12-15',
    image: 'assets/share/mesta.png',
    name: 'Cities of Slovakia',
    title: 'Slovakia Cities Map Quiz: 74 Cities on a Blank Map',
    description: 'Can you find Žilina, Levice and Snina on a blank map? Practise 74 cities of Slovakia in three levels, with a labelled map and a full list. Free.',
    lead: 'You get the name of a city and click where you think it is. The game shows the right place and how many kilometres you missed by. There are 74 Slovak cities on the map. Free, with no sign-up.',
    actions: [['{app}mode=distance&amp;map=slovensko', 'Play Aim!'], ['{app}view=atlas', 'Open the city atlas']],
    about: ['Cities and towns of Slovakia', 'Geography of Slovakia'],
    body: () => `
<section>
<h2>Map of Slovak cities with names</h2>
${inlineMap('Map of Slovakia with 74 cities', `<g class="rivers is-faint">${riverLines}</g>${namedCities()}`)}
<p class="caption"><span class="key level-1">easy</span> <span class="key level-2">medium</span> <span class="key level-3">hard level</span> <a href="{app}view=atlas">Search for a city in the atlas</a></p>
</section>
<section>
<h2>Easy level: ${cityCount('1')} cities</h2>
${cityList('1')}
</section>
<section>
<h2>Medium level: ${cityCount('2')} more cities</h2>
${cityList('2')}
</section>
<section>
<h2>Hard level: ${cityCount('3')} more cities</h2>
${cityList('3')}
</section>`,
  },
];

const WORDS = {
  sk: {
    home: 'Mapík',
    nav: 'Stránky',
    games: 'Všetky hry',
    other: 'English',
    credit: 'Mapík nahrádza program Editor máp 2 (2010) priamo v&nbsp;prehliadači. Je to nezávislý projekt a&nbsp;s&nbsp;pôvodným programom ani jeho autormi nesúvisí. Autor: <a href="https://adriansliacky.sk/sk/">Adrian Sliacky</a>.',
    maps: 'Mapové podklady: © prispievatelia OpenStreetMap (ODbL), Natural Earth a Wikidata.',
  },
  en: {
    home: 'Mapik',
    nav: 'Pages',
    games: 'All games',
    other: 'Slovensky',
    credit: 'Mapik replaces Editor máp 2 (2010) right in your browser. It is an independent project, not affiliated with the original program or its authors. Made by <a href="https://adriansliacky.sk/">Adrian Sliacky</a>.',
    maps: 'Map data: © OpenStreetMap contributors (ODbL), Natural Earth and Wikidata.',
  },
};

/* --- page ----------------------------------------------------------------- */

function structuredData(page) {
  const url = SITE + page.path;
  const isStart = page.path === 'en/';
  const trail = [
    { name: WORDS[page.lang].home, item: page.lang === 'en' ? `${SITE}en/` : SITE },
    ...(isStart ? [] : [{ name: page.name, item: url }]),
  ];
  const graph = [{
    '@type': isStart ? 'WebPage' : ['WebPage', 'LearningResource'],
    '@id': `${url}#page`,
    url,
    name: page.title,
    description: page.description,
    inLanguage: page.lang,
    dateModified: page.updated,
    isAccessibleForFree: true,
    isPartOf: { '@id': `${SITE}#website` },
    primaryImageOfPage: { '@type': 'ImageObject', url: SITE + page.image, width: 1200, height: 630 },
    about: page.about.map((name) => ({ '@type': 'Thing', name })),
    author: { '@type': 'Person', '@id': 'https://adriansliacky.sk/#me', name: 'Adrian Sliacky', url: page.lang === 'en' ? 'https://adriansliacky.sk/' : 'https://adriansliacky.sk/sk/' },
    ...(isStart ? {} : { learningResourceType: page.lang === 'en' ? ['Quiz', 'Map'] : ['Kvíz', 'Mapa'] }),
  }];
  if (!isStart) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: trail.map((step, i) => ({ '@type': 'ListItem', position: i + 1, ...step })),
    });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1).replace(/</g, '\\u003c');
}

const alternates = (sk, en) => [['sk', sk], ['en', en], ['x-default', sk]];

function render(page) {
  const root = '../'.repeat(page.path.split('/').length - 1);
  const words = WORDS[page.lang];
  const url = SITE + page.path;
  const [sk, en] = page.lang === 'sk' ? [page.path, page.pair] : [page.pair, page.path];
  const siblings = PAGES.filter((other) => other.lang === page.lang && other !== page && other.path !== 'en/');
  const home = page.lang === 'en' && page.path !== 'en/' ? `${root}en/` : root;
  const fill = (html) => html.replaceAll('{app}', `${root}?lang=${page.lang}&amp;`).replaceAll('{root}', root);

  return fill(`<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#0c1b26" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#dfebf0" media="(prefers-color-scheme: light)">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<meta name="author" content="Adrian Sliacky">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<link rel="canonical" href="${url}">
${alternates(sk, en).map(([lang, target]) => `<link rel="alternate" hreflang="${lang}" href="${SITE}${target}">`).join('\n')}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${words.home}">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}${page.image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${page.lang === 'sk' ? 'sk_SK' : 'en_GB'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="{root}assets/icon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="{root}assets/icon-192.png">
<link rel="apple-touch-icon" href="{root}assets/apple-touch-icon.png">
<link rel="preload" href="{root}assets/fonts/alegreya-sans-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{root}assets/fonts/alegreya-sans-extrabold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{root}assets/fonts/alegreya-sans-bold.woff2" as="font" type="font/woff2" crossorigin>
<script src="{root}js/theme.js"></script>
<link rel="stylesheet" href="{root}css/base.css">
<link rel="stylesheet" href="{root}css/page.css">
<script type="application/ld+json">
${structuredData(page)}
</script>
</head>
<body class="page">
<header class="page-header">
<a class="page-brand" href="${home}"><img src="{root}assets/icon.svg" alt="" width="40" height="40">${words.home}</a>
<nav aria-label="${words.nav}">
${siblings.map((other) => `<a href="{root}${other.path}">${escape(other.name)}</a>`).join('\n')}
<a href="{root}?lang=${page.lang}">${words.games}</a>
<a href="{root}${page.pair}" lang="${page.lang === 'sk' ? 'en' : 'sk'}" hreflang="${page.lang === 'sk' ? 'en' : 'sk'}">${words.other}</a>
</nav>
</header>
<main>
<div class="page-intro">
<h1>${escape(page.title.replace(/ \|.*| online$/g, ''))}</h1>
<p class="page-lead">${page.lead}</p>
<p class="page-actions">${page.actions.map(([href, label], i) => `<a class="${i ? 'btn-soft' : 'btn-primary'} btn-large" href="${href}">${label}</a>`).join(' ')}</p>
</div>${page.body()}
</main>
<footer class="page-footer">
<p>${words.credit}</p>
<p>${words.maps}</p>
</footer>
<script type="module" src="{root}js/moved.js"></script>
</body>
</html>
`);
}

/* --- files for crawlers --------------------------------------------------- */

const ADDRESSES = [
  { path: '', lang: 'sk', pair: 'en/', updated: HOME_UPDATED, image: 'assets/share/rieky.png' },
  ...PAGES,
];

const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${ADDRESSES.map(({ path: target, lang, pair, updated }) => `  <url>
    <loc>${SITE}${target}</loc>
    <lastmod>${updated}</lastmod>
${alternates(...(lang === 'sk' ? [target, pair] : [pair, target])).map(([code, other]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${SITE}${other}"/>`).join('\n')}
  </url>`).join('\n')}
</urlset>
`;

const llms = () => `# Mapik

> Free browser map games for learning the geography of Slovakia and the world, in Slovak and English. Blind map of 35 Slovak rivers and 16 reservoirs with a mock exam, 74 Slovak cities, three games on eight maps and a map editor. No account, no ads, no tracking.

Mapik (Slovak: Mapík) is an independent browser replacement for the Slovak school program Editor máp 2 (2010): the same eight maps, the activities Test yourself!, Aim! and Assemble!, and a map editor. It is not affiliated with that program or its authors. Made by Adrian Sliacky (https://adriansliacky.sk/).

Map data: © OpenStreetMap contributors (ODbL), Natural Earth and Wikidata.

## Pages

- [Home and all games](${SITE}): the games themselves; needs JavaScript
${PAGES.map((page) => `- [${page.title}](${SITE}${page.path}): ${page.description}`).join('\n')}

## Open a game directly

Add \`lang=en\` or \`lang=sk\` to choose the language.

- [Rivers and reservoirs quiz](${SITE}?lang=en&mode=rivers)
- [Mock exam](${SITE}?lang=en&mode=rivers&format=exam)
- [Aim! on the map of Slovakia](${SITE}?lang=en&mode=distance&map=slovensko)
- [Test yourself! on the map of Europe](${SITE}?lang=en&mode=test&map=europa)
- [Assemble! on the map of the world](${SITE}?lang=en&mode=puzzle&map=svet)
- [Atlas of 74 Slovak cities](${SITE}?lang=en&view=atlas)
- [Map editor](${SITE}?lang=en&editor=1)

## Contact

- [Adrian Sliacky](https://adriansliacky.sk/)
`;

/** Every generated file: path from the site root → content. */
export function buildFiles() {
  return {
    ...Object.fromEntries(PAGES.map((page) => [`${page.path}index.html`, render(page)])),
    [BLIND_MAP]: printMap(),
    'sitemap.xml': sitemap(),
    'llms.txt': llms(),
    'indexnow.json': `${JSON.stringify({ ...readJson('indexnow.json'), urls: ADDRESSES.map((page) => SITE + page.path) }, null, 2)}\n`,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [file, content] of Object.entries(buildFiles())) {
    const target = path.join(ROOT, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    console.log(`${file} (${Math.round(Buffer.byteLength(content) / 1024)} kB)`);
  }
}
