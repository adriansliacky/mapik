/* ------------------------------------------------------------------------- */
/* Downloads the open data that scripts/build-maps.mjs turns into the maps.   */
/*                                                                           */
/*   npm run fetch:maps            fetch what is missing                     */
/*   npm run fetch:maps -- --force fetch everything again                    */
/*                                                                           */
/* Everything lands in data-src/ (git-ignored, never published). Downloads   */
/* are treated as untrusted data: they are only ever read with JSON.parse.   */
/*                                                                           */
/* Sources: Natural Earth (public domain), OpenStreetMap via Overpass (ODbL),*/
/* Wikidata (CC0). See DATA_SOURCES.md.                                      */
/* ------------------------------------------------------------------------- */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NATURAL_EARTH, SLOVAKIA } from './maps/catalog.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'data-src');
const FORCE = process.argv.includes('--force');
// A generic client name; no personal details go to the services.
const USER_AGENT = 'mapik-map-build/1.0 (open-data school map build)';
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function target(...parts) {
  const file = path.join(SRC, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return file;
}

function have(file) {
  return !FORCE && fs.existsSync(file) && fs.statSync(file).size > 0;
}

/** Save JSON only after it parses, so a half download never counts as done. */
function saveJson(file, text) {
  JSON.parse(text);
  fs.writeFileSync(file, text);
}

async function naturalEarth() {
  for (const name of NATURAL_EARTH.files) {
    const file = target('ne', `${name}.geojson`);
    if (have(file)) continue;
    const url = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH.commit}/geojson/${name}.geojson`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    saveJson(file, await res.text());
    console.log(`ne/${name}.geojson`);
  }
}

async function overpass(name, query) {
  const file = target('osm', `${name}.json`);
  if (have(file)) return;
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const url = OVERPASS[attempt % OVERPASS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(400_000),
      });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith('{')) {
        const data = JSON.parse(text);
        if (data.remark && /error|timed out/i.test(data.remark)) throw new Error(data.remark);
        saveJson(file, text);
        console.log(`osm/${name}.json (${(text.length / 1e6).toFixed(1)} MB)`);
        return;
      }
      console.warn(`  ${name}: HTTP ${res.status} from ${new URL(url).host}, retrying`);
    } catch (error) {
      console.warn(`  ${name}: ${error.message} (${new URL(url).host}), retrying`);
    }
    await sleep(10_000 + attempt * 10_000);
  }
  throw new Error(`Overpass query ${name} failed`);
}

async function sparql(query) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const res = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `query=${encodeURIComponent(query)}`,
    });
    if (res.ok) return JSON.parse(await res.text()).results.bindings;
    console.warn(`  Wikidata: HTTP ${res.status}, retrying`);
    await sleep(5_000 + attempt * 10_000);
  }
  throw new Error('Wikidata query failed');
}

const qid = (value) => String(value).split('/').pop();

async function wikidata(name, build) {
  const file = target('wikidata', `${name}.json`);
  if (have(file)) return;
  const rows = await build();
  saveJson(file, JSON.stringify(rows));
  console.log(`wikidata/${name}.json (${rows.length} rows)`);
}

/** Population statements with their dates; the build keeps the latest one. */
const POPULATION = 'OPTIONAL { ?x p:P1082 ?ps. ?ps ps:P1082 ?pop. OPTIONAL { ?ps pq:P585 ?popDate. } }';

function rowsOf(bindings, fields) {
  return bindings.map((b) => Object.fromEntries(fields.map((f) => [f, b[f] ? b[f].value : null])));
}

async function slovakia() {
  const [s, w, n, e] = SLOVAKIA.bbox;
  const wide = `${s - 0.3},${w - 0.3},${n + 0.3},${e + 0.3}`;
  const full = 'out body;>;out skel qt;';
  await overpass('slovakia-admin', `[out:json][timeout:300];rel(id:${[SLOVAKIA.border, ...SLOVAKIA.kraje].join(',')});${full}`);
  // Kraje list their okresy (and Bratislava/Košice, which list theirs) as subareas.
  await overpass('slovakia-okresy', `[out:json][timeout:300];rel(id:${SLOVAKIA.kraje.join(',')})->.k;rel(r.k:"subarea")->.a;rel(r.a:"subarea")->.b;(.a;.b;)->.all;rel.all[boundary=administrative][admin_level=6][name~"^okres "];${full}`);
  await overpass('slovakia-protected', `[out:json][timeout:300];rel(id:${[...SLOVAKIA.nationalParks, ...SLOVAKIA.landscapeAreas].join(',')});${full}`);
  const rivers = Object.values(SLOVAKIA.rivers).flat();
  await overpass('slovakia-rivers', `[out:json][timeout:300];rel(id:${rivers.join(',')})->.r;.r out body;way(r.r)(${wide})->.w;.w out body;node(w.w);out skel qt;`);
  const res = Object.values(SLOVAKIA.reservoirs);
  const rels = res.filter(([type]) => type === 'relation').map(([, id]) => id);
  const ways = res.filter(([type]) => type === 'way').map(([, id]) => id);
  await overpass('slovakia-reservoirs', `[out:json][timeout:300];(rel(id:${rels.join(',')});way(id:${ways.join(',')}););${full}`);

  // Okres seats, then every municipality over 8 000 people (two queries; one is too slow).
  await wikidata('slovakia-towns', async () => {
    const fields = ['x', 'name', 'coord', 'pop', 'popDate', 'seatOf'];
    const seats = rowsOf(await sparql(`
      SELECT ?x ?name ?coord ?pop ?popDate ?seatOf WHERE {
        ?seatOf wdt:P31 wd:Q2264478; wdt:P36 ?x.
        ?x wdt:P625 ?coord.
        ?x rdfs:label ?name. FILTER(LANG(?name) = "sk")
        ${POPULATION}
      }`), fields);
    const large = rowsOf(await sparql(`
      SELECT ?x ?name ?coord ?pop ?popDate WHERE {
        ?x wdt:P31 wd:Q6784672; wdt:P1082 ?anyPop. FILTER(?anyPop > 8000)
        ?x wdt:P625 ?coord.
        ?x rdfs:label ?name. FILTER(LANG(?name) = "sk")
        ?x p:P1082 ?ps. ?ps ps:P1082 ?pop. OPTIONAL { ?ps pq:P585 ?popDate. }
      }`), fields);
    return [...seats, ...large].map((r) => ({ ...r, x: qid(r.x), seatOf: r.seatOf && qid(r.seatOf) }));
  });

  await wikidata('slovakia-units', async () => {
    const values = SLOVAKIA.units.map(([, , id]) => `wd:${id}`).join(' ');
    return rowsOf(await sparql(`
      SELECT ?x ?name ?coord WHERE {
        VALUES ?x { ${values} }
        ?x wdt:P625 ?coord.
        OPTIONAL { ?x rdfs:label ?name. FILTER(LANG(?name) = "sk") }
      }`), ['x', 'name', 'coord']).map((r) => ({ ...r, x: qid(r.x) }));
  });
}

/** Slovak labels for every Natural Earth feature that names its Wikidata item. */
async function labels() {
  const ids = new Set();
  for (const name of NATURAL_EARTH.files) {
    const file = path.join(SRC, 'ne', `${name}.geojson`);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const feature of data.features) {
      const p = feature.properties || {};
      const id = p.wikidataid || p.WIKIDATAID;
      if (id && /^Q\d+$/.test(id)) ids.add(id);
    }
  }
  await wikidata('labels', async () => {
    const list = [...ids].sort();
    const rows = [];
    for (let i = 0; i < list.length; i += 400) {
      const values = list.slice(i, i + 400).map((id) => `wd:${id}`).join(' ');
      rows.push(...rowsOf(await sparql(`
        SELECT ?x ?sk ?cs WHERE {
          VALUES ?x { ${values} }
          OPTIONAL { ?x rdfs:label ?sk. FILTER(LANG(?sk) = "sk") }
          OPTIONAL { ?x rdfs:label ?cs. FILTER(LANG(?cs) = "cs") }
        }`), ['x', 'sk', 'cs']).map((r) => ({ ...r, x: qid(r.x) })));
      await sleep(1000);
    }
    return rows;
  });
}

/**
 * Long rivers with their English and Slovak names and a point on their course.
 * Natural Earth's river lines carry no Wikidata id, so the build matches them
 * to these items by English name and distance.
 */
async function worldRivers() {
  await wikidata('rivers', async () => {
    const rows = [];
    for (const [min, max] of [[400, 800], [800, 1500], [1500, 100000]]) {
      rows.push(...rowsOf(await sparql(`
        SELECT ?x ?en ?sk ?length ?coord WHERE {
          ?x wdt:P31 wd:Q4022; wdt:P2043 ?length.
          FILTER(?length >= ${min} && ?length < ${max})
          ?x rdfs:label ?en. FILTER(LANG(?en) = "en")
          OPTIONAL { ?x rdfs:label ?sk. FILTER(LANG(?sk) = "sk") }
          OPTIONAL { ?x wdt:P625 ?coord }
        }`), ['x', 'en', 'sk', 'length', 'coord']).map((r) => ({ ...r, x: qid(r.x) })));
      await sleep(1000);
    }
    return rows;
  });
}

const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7);
if (!only || only === 'ne') await naturalEarth();
if (!only || only === 'slovakia') await slovakia();
if (!only || only === 'labels') await labels();
if (!only || only === 'rivers') await worldRivers();
console.log('Map sources are in data-src/.');
