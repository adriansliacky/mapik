/* ------------------------------------------------------------------------- */
/* Builds every map of the site from open data.                              */
/*                                                                           */
/*   npm run fetch:maps                      download the sources once       */
/*   npm run build:maps                      rebuild all eight maps          */
/*   npm run build:maps -- --map=slovensko   rebuild one map                 */
/*                                                                           */
/* Outputs (all generated, never edit by hand):                              */
/*   data/maps/*.mef, assets/maps/*.svg, data/config.xml, data/maps.json,    */
/*   js/cities.js, js/map-scales.js, data/rivers.json,                       */
/*   assets/slovakia-map.svg, assets/slovakia-map-vuc.svg,                   */
/*   assets/thumbs/*.png                                                     */
/*                                                                           */
/* Sources and licences: DATA_SOURCES.md.                                    */
/* ------------------------------------------------------------------------- */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, writeFile } from './maps/common.mjs';
import { pathData } from './maps/geo.mjs';
import { GAME_MESSAGES, LEVELS } from './maps/messages.mjs';
import { renderThumbnail } from './maps/raster.mjs';
import { buildSlovakia } from './maps/slovakia.mjs';
import { STYLE } from './maps/style.mjs';
import { buildContinent, CONTINENTS } from './maps/continents.mjs';
import { buildWorld } from './maps/world.mjs';
import { configDocument, mefDocument, sceneDocument, sceneEntity, treeObjects } from './maps/write.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'data-src');
const BUILD = path.join(SRC, 'build');
const only = process.argv.find((arg) => arg.startsWith('--map='))?.slice(6);
const noThumbs = process.argv.includes('--no-thumbs');

/** Map order of the site (data/maps.json). */
const ORDER = ['slovensko', 'svet', 'europa', 'afrika', 'azia', 'severna_amerika', 'juzna_amerika', 'australia'];
const SYMBOLS = {
  slovensko: 'mc_map_Slovensko', svet: 'mc_map_svet', europa: 'mc_map_Europa', afrika: 'mc_map_Afrika',
  azia: 'mc_map_Azia', severna_amerika: 'mc_map_Severna_Amerika', juzna_amerika: 'mc_map_Juzna_Amerika', australia: 'mc_map_Australia',
};
/** mapName identifies a map in config.xml and in saved .mef files; label is what people see. */
const MAP_NAMES = {
  slovensko: { mapName: 'Slovensko', label: 'Slovensko' },
  svet: { mapName: 'svet', label: 'Svet' },
  europa: { mapName: 'Európa', label: 'Európa' },
  afrika: { mapName: 'Afrika', label: 'Afrika' },
  azia: { mapName: 'Ázia', label: 'Ázia' },
  severna_amerika: { mapName: 'Severná Amerika', label: 'Severná Amerika' },
  juzna_amerika: { mapName: 'Južná Amerika', label: 'Južná Amerika' },
  australia: { mapName: 'Austrália', label: 'Austrália' },
};
const SOURCES = {
  slovensko: '© OpenStreetMap contributors (ODbL); Wikidata (CC0)',
  default: 'Natural Earth (public domain); Wikidata (CC0)',
};

if (!fs.existsSync(path.join(SRC, 'ne'))) {
  console.error('No sources in data-src/. Run `npm run fetch:maps` first.');
  process.exit(1);
}

const builders = {
  slovensko: () => buildSlovakia(SRC),
  svet: () => buildWorld(SRC),
  ...Object.fromEntries(Object.keys(CONTINENTS).map((key) => [key, () => buildContinent(SRC, key)])),
};

const saved = new Date().toISOString().slice(0, 10);
const sizes = [];
const built = [];
for (const key of ORDER) {
  if (only && key !== only) continue;
  const started = Date.now();
  const map = builders[key]();
  built.push(map);
  const objects = treeObjects(map.tree);
  const entities = map.objects.slice().sort((a, b) => a.z - b.z).map((o) => sceneEntity({ entity: o.entity, mode: o.mode, body: o.body, hidden: o.nodeVisible !== 'visible' }));
  const mef = mefDocument({ mapName: map.mapName, mapSymbol: SYMBOLS[key], tree: map.tree, saved, sources: SOURCES[key] || SOURCES.default });
  const svg = sceneDocument({ key, width: map.width, height: map.height, entities, title: map.label });
  sizes.push([`data/maps/${key}.mef`, writeFile(ROOT, `data/maps/${key}.mef`, mef)]);
  sizes.push([`assets/maps/${key}.svg`, writeFile(ROOT, `assets/maps/${key}.svg`, svg)]);
  fs.mkdirSync(BUILD, { recursive: true });
  fs.writeFileSync(path.join(BUILD, `${key}.json`), JSON.stringify({
    key, mapName: map.mapName, label: map.label, width: map.width, height: map.height,
    entities: objects.length, km: map.km, config: map.config, missing: map.missing || [], counts: map.counts || {},
  }));
  if (!noThumbs) {
    const thumb = renderThumbnail(map, 520);
    fs.writeFileSync(path.join(ROOT, 'assets', 'thumbs', `${key}.png`), thumb.png);
    sizes.push([`assets/thumbs/${key}.png`, thumb.png.length]);
  }
  console.log(`${key}: ${objects.length} objects in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  if (map.missing?.length) console.log(`  left out: ${map.missing.join(', ')}`);

  if (key === 'slovensko') writeSlovakiaExtras(map);
}

/* --- config.xml, maps.json and the scale table cover all eight maps ------ */

const summaries = ORDER.map((key) => {
  const file = path.join(BUILD, `${key}.json`);
  return fs.existsSync(file) ? readJson(file) : null;
});
const previousConfig = fs.readFileSync(path.join(ROOT, 'data', 'config.xml'), 'utf8');
/** While some maps are not rebuilt yet, their config sections stay as they are. */
/** Layers shown in a game view: one list for all activities, or one per activity. */
const visibleFor = (visible, kind) => (Array.isArray(visible) ? visible : visible?.[kind] || []);
const keptBlock = (listName, mapName) => {
  const list = previousConfig.slice(previousConfig.indexOf(`<${listName}>`), previousConfig.indexOf(`</${listName}>`));
  const m = new RegExp(`<map\\b[^>]*mapName="${mapName}"[^>]*>[\\s\\S]*?</map>`).exec(list);
  return m ? `\t\t${m[0]}` : null;
};
{
  const maps = ORDER.map((key, i) => ({ key, ...MAP_NAMES[key], mapSymbol: SYMBOLS[key], summary: summaries[i] }));
  const entry = (m, kind) => (m.summary
    ? (m.summary.config[kind] ? { key: m.key, visible: visibleFor(m.summary.config.visible, kind), tests: m.summary.config[kind] } : null)
    : (keptBlock(`${kind === 'tests' ? 'test' : kind}MapList`, m.mapName) ? { key: m.key, raw: keptBlock(`${kind === 'tests' ? 'test' : kind}MapList`, m.mapName) } : null));
  const config = configDocument({
    messages: GAME_MESSAGES,
    levels: LEVELS,
    maps,
    tests: maps.map((m) => entry(m, 'tests')).filter(Boolean),
    distance: maps.map((m) => entry(m, 'distance')).filter(Boolean),
    puzzle: maps.map((m) => entry(m, 'puzzle')).filter(Boolean),
  });
  sizes.push(['data/config.xml', writeFile(ROOT, 'data/config.xml', config)]);

  const previous = readJson(path.join(ROOT, 'data', 'maps.json'));
  const mapsJson = maps.map((m) => {
    const old = previous.find((x) => x.key === m.key);
    if (!m.summary) return old;
    return {
      key: m.key,
      label: m.label,
      dataFileName: m.key,
      objectFileName: m.key,
      mapSymbol: SYMBOLS[m.key],
      width: m.summary.width,
      height: m.summary.height,
      thumb: `assets/thumbs/${m.key}.png`,
      thumbWidth: 520,
      thumbHeight: Math.round((520 * m.summary.height) / m.summary.width),
      entities: m.summary.entities,
    };
  });
  writeFile(ROOT, 'data/maps.json', `${JSON.stringify(mapsJson, null, 2)}\n`);

  if (summaries.every(Boolean)) {
    const scales = summaries.map((s) => `  ${s.key}: ${s.km.toFixed(4)},`).join('\n');
    writeFile(ROOT, 'js/map-scales.js', `// Generated by scripts/build-maps.mjs from each map's projection. Do not edit.\n// Kilometres represented by one map unit at the centre of each map.\nexport const MAP_KM_PER_UNIT = Object.freeze({\n${scales}\n});\n`);
  }
}

for (const [file, size] of sizes) console.log(`  ${file.padEnd(34)} ${(size / 1024).toFixed(0).padStart(6)} KB`);

/* --- Slovakia: blind map data, city atlas and its two base maps ---------- */

function writeSlovakiaExtras(map) {
  const { blind, cities } = map;
  sizes.push(['data/rivers.json', writeFile(ROOT, 'data/rivers.json', `${JSON.stringify(blind)}\n`)]);

  const levels = { 1: 0, 2: 0, 3: 0 };
  for (const c of cities) levels[c.level] += 1;
  writeFile(ROOT, 'js/cities.js', [
    '// Generated by scripts/build-maps.mjs. Do not edit.',
    '// Every okres seat plus the largest other towns, from Wikidata (CC0),',
    `// in the ${map.width} x ${map.height} space of the Slovakia map. Levels by population rank:`,
    '// the 12 largest towns are level 1, the next 37 level 2, the rest level 3.',
    `export const MAP_WIDTH = ${map.width};`,
    `export const MAP_HEIGHT = ${map.height};`,
    '',
    `export const CITIES = ${JSON.stringify(cities, null, 2)};`,
    '',
    'export const CITY_COUNT = CITIES.length;',
    `export const LEVEL_COUNTS = ${JSON.stringify(levels)};`,
    '',
  ].join('\n'));

  const border = `M${blind.border.map((p) => p.join(' ')).join('L')}Z`;
  const rivers = Object.values(blind.rivers).map((lines) => pathData(lines, false)).join('');
  const lakes = Object.values(blind.reservoirs).map((r) => pathData(r.shape, true)).join('');
  const base = (vuc) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${map.width} ${map.height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${vuc ? 'Mapa Slovenska s hranicami krajov a riekami' : 'Mapa Slovenska s hranicou a riekami'}">
  <title>Slovensko: hranica${vuc ? ', kraje' : ''} a rieky (© OpenStreetMap contributors)</title>
  <g id="layer-border" stroke-linecap="round" stroke-linejoin="round"><path d="${border}" fill="${STYLE.land}" stroke="${STYLE.slovakiaBorder.stroke}" stroke-width="1.4" stroke-dasharray="6 4"/></g>
${vuc ? `  <g id="layer-vuc" fill="none" stroke="${STYLE.kraj.stroke}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"><path d="${map.vucLines.join('')}"/></g>\n` : ''}  <g id="layer-rivers" fill="none" stroke="${STYLE.river}" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"><path d="${rivers}"/><path d="${lakes}" fill="${STYLE.reservoir.fill}" stroke="${STYLE.reservoir.stroke}" stroke-width="0.4"/></g>
</svg>
`;
  sizes.push(['assets/slovakia-map.svg', writeFile(ROOT, 'assets/slovakia-map.svg', base(false))]);
  sizes.push(['assets/slovakia-map-vuc.svg', writeFile(ROOT, 'assets/slovakia-map-vuc.svg', base(true))]);
}
