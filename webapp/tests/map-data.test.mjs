/* Checks the map datasets that scripts/build-maps.mjs generates from open data:
 * every object exists in both the .mef tree and the SVG scene, every test in
 * config.xml finds its objects, pins lie on the canvas and each category has
 * the size the build is meant to produce. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITIES } from '../js/cities.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const MAPS = JSON.parse(read('data/maps.json'));
const CONFIG = read('data/config.xml');

/** The canvas of every map, unchanged since the first version of the site. */
const CANVAS = {
  slovensko: [993, 520],
  svet: [991, 638],
  europa: [733, 662],
  afrika: [612, 653],
  azia: [730, 671],
  severna_amerika: [656, 651],
  juzna_amerika: [614, 659],
  australia: [843, 640],
};

/** Objects per category: exact for complete sets, a range for curated ones. */
const COUNTS = {
  slovensko: {
    'VÚC': 8, okresy: 79, NP: 9, CHKO: 14, rieky: 35, 'vodné nádrže': 16, 'mestá': 74, 'geomorfologické celky': [60, 90],
  },
  // Every sovereign state plus the territories drawn with them (level 0).
  svet: {
    'štáty': [190, 240], 'kontinenty, svetadiely': 7, 'oceány': 5, 'hlavné mestá': [60, 150], 'ostatné hlavné mestá': [40, 130],
    'ostatné mestá': [30, 60], rieky: [30, 50], 'jazerá': [10, 20], 'povrchové celky': [25, 60], moria: [30, 90],
  },
  // Continents: the countries of the continent (plus a few neighbours drawn with it).
  europa: { 'štáty': [44, 65], 'hlavné mestá': [40, 50], rieky: [10, 25], 'jazerá': [5, 15], 'povrchové celky': [8, 25], moria: [10, 40] },
  afrika: { 'štáty': [50, 60], 'mestá': [50, 70], rieky: [6, 15], 'jazerá': [4, 12], 'vodopády': 1, 'povrchové celky': [6, 20] },
  azia: { 'štáty': [45, 60], 'mestá': [50, 75], rieky: [10, 20], 'jazerá': [4, 12], 'povrchové celky': [8, 25], moria: [10, 40] },
  severna_amerika: { 'štáty': [30, 45], 'mestá': [25, 45], rieky: [8, 15], 'jazerá': [5, 15], 'vodopády': 1 },
  juzna_amerika: { 'štáty': [12, 20], 'mestá': [15, 30], rieky: [6, 15], 'vodopády': 2 },
  australia: { 'Austrálsky zväz': [8, 9], 'štáty': [25, 45], 'mestá': [10, 25] },
};

function attrs(text) {
  const out = {};
  for (const match of text.matchAll(/([a-zA-Z_:][\w:.-]*)="([^"]*)"/g)) out[match[1]] = match[2];
  return out;
}

/** A light .mef reader: nodes with their attributes, depth and parent labels. */
function mefNodes(key) {
  const text = read(`data/maps/${key}.mef`);
  const nodes = [];
  const stack = [];
  for (const match of text.matchAll(/<(\/?)(node|nodelist)\b([^>]*?)(\/?)>/g)) {
    const [, close, , body, self] = match;
    if (close) { stack.pop(); continue; }
    const node = { ...attrs(body), path: stack.map((n) => n.label) };
    nodes.push(node);
    if (!self) stack.push(node);
  }
  return { text, nodes, entities: nodes.filter((n) => n.entity) };
}

function sceneEntities(key) {
  const svg = read(`assets/maps/${key}.svg`);
  return { svg, entities: [...svg.matchAll(/<g class="map-entity" ([^>]*)>/g)].map((m) => attrs(m[1])) };
}

function section(xml, tag) {
  const start = xml.indexOf(`<${tag}>`);
  const end = xml.indexOf(`</${tag}>`, start);
  assert.ok(start >= 0 && end > start, `missing <${tag}>`);
  return xml.slice(start + tag.length + 2, end);
}

const mapsOf = (tag) => [...section(CONFIG, tag).matchAll(/<map\b([^>]*)>/g)].map((m) => attrs(m[1]));
const keyOf = (mapName) => mapsOf('globalMapList').find((m) => m.mapName === mapName)?.dataFileName;

test('all eight maps keep their keys and canvas sizes', () => {
  assert.deepEqual(MAPS.map((m) => m.key).sort(), Object.keys(CANVAS).sort());
  for (const def of MAPS) {
    assert.deepEqual([def.width, def.height], CANVAS[def.key], `${def.key}: canvas`);
    assert.ok(fs.existsSync(path.join(ROOT, def.thumb)), `${def.key}: missing thumbnail`);
    const viewBox = read(`assets/maps/${def.key}.svg`).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    assert.deepEqual([Number(viewBox[1]), Number(viewBox[2])], CANVAS[def.key], `${def.key}: viewBox`);
  }
});

test('every object is in both the .mef tree and the scene, once', () => {
  for (const def of MAPS) {
    const { entities } = mefNodes(def.key);
    const ids = entities.map((n) => n.entity);
    assert.equal(new Set(ids).size, ids.length, `${def.key}: duplicate entity in .mef`);
    assert.equal(def.entities, ids.length, `${def.key}: maps.json count`);
    const scene = sceneEntities(def.key).entities.map((e) => e['data-entity']);
    assert.equal(new Set(scene).size, scene.length, `${def.key}: duplicate entity in scene`);
    assert.deepEqual(scene.slice().sort(), ids.slice().sort(), `${def.key}: scene and .mef differ`);
  }
});

test('scene objects have the structure the renderer moves and recolours', () => {
  for (const def of MAPS) {
    const { svg } = sceneEntities(def.key);
    const blocks = svg.split('<g class="map-entity" ').slice(1);
    for (const block of blocks) {
      const id = /data-entity="([^"]+)"/.exec(block)[1];
      assert.match(block, /data-x="[\d.-]+" data-y="[\d.-]+"/, `${def.key}/${id}: position`);
      assert.match(block, /^[^>]*><g class="entity-position" transform="translate\([^)]*\)"><g class="entity-scale">/, `${def.key}/${id}: groups`);
      if (/data-color-mode="replace"/.test(block)) assert.match(block, /data-replace-fill=""/, `${def.key}/${id}: nothing to recolour`);
    }
  }
});

test('every pin lies on the canvas and every object has a level and a symbol', () => {
  for (const def of MAPS) {
    for (const node of mefNodes(def.key).entities) {
      const x = Number(node.markX);
      const y = Number(node.markY);
      assert.ok(x >= 0 && x <= def.width && y >= 0 && y <= def.height, `${def.key}/${node.entity}: pin at ${x},${y}`);
      assert.match(node.testLevel, /^[0-3]$/, `${def.key}/${node.entity}: testLevel`);
      assert.ok(node.markSymbol && node.label, `${def.key}/${node.entity}: symbol and label`);
      assert.match(node.nodeVisible, /^(visible|hidden)$/);
    }
  }
});

test('every .mef carries the Mapík signature', () => {
  for (const def of MAPS) {
    const { text } = mefNodes(def.key);
    assert.match(text, /<signature>\s*<id>mapik<\/id>\s*<name>Mapík<\/name>/, def.key);
    assert.match(text, /<copyright>[^<]*Adrian Sliacky[^<]*<\/copyright>/, def.key);
  }
});

test('category sizes match the selection rules', () => {
  for (const [key, expected] of Object.entries(COUNTS)) {
    const { nodes } = mefNodes(key);
    for (const [label, count] of Object.entries(expected)) {
      const group = nodes.find((n) => !n.entity && n.label === label);
      assert.ok(group, `${key}: no group ${label}`);
      const depth = group.path.length + 1;
      const inside = nodes.filter((n) => n.entity && n.path.length >= depth && n.path[depth - 1] === label);
      if (Array.isArray(count)) assert.ok(inside.length >= count[0] && inside.length <= count[1], `${key}/${label}: ${inside.length}`);
      else assert.equal(inside.length, count, `${key}/${label}`);
    }
  }
});

test('config.xml lists the eight maps and every test finds its objects', () => {
  const globals = mapsOf('globalMapList');
  assert.equal(globals.length, 8);
  assert.deepEqual(globals.map((m) => m.dataFileName).sort(), Object.keys(CANVAS).sort());
  const levels = [...section(CONFIG, 'defaultlevels').matchAll(/<level\b([^>]*)\/>/g)].map((m) => attrs(m[1]));
  assert.deepEqual(levels.map((l) => [l.maxLevel, l.numTargets]), [['1', '3'], ['2', '5'], ['3', '7']]);

  for (const listName of ['testMapList', 'distanceMapList', 'puzzleMapList']) {
    for (const block of section(CONFIG, listName).matchAll(/<map\b([^>]*)>([\s\S]*?)<\/map>/g)) {
      const map = attrs(block[1]);
      const key = keyOf(map.mapName);
      assert.ok(key, `${listName}: unknown map ${map.mapName}`);
      const { nodes } = mefNodes(key);
      const labels = new Set(nodes.map((n) => n.label));
      for (const match of block[2].matchAll(/<visibleNode\b([^>]*)\/>/g)) {
        assert.ok(labels.has(attrs(match[1]).label), `${listName}/${map.mapName}: no layer ${attrs(match[1]).label}`);
      }
      for (const testBlock of block[2].matchAll(/<test\b([^>]*)>([\s\S]*?)<\/test>/g)) {
        const testLabel = attrs(testBlock[1]).label;
        let easy = 0;
        for (const groupMatch of testBlock[2].matchAll(/<group\b([^>]*?)\/?>/g)) {
          const label = attrs(groupMatch[1]).label;
          const group = nodes.find((n) => n.label === label);
          assert.ok(group, `${listName}/${map.mapName}/${testLabel}: no group ${label}`);
          const depth = group.path.length + 1;
          const pool = nodes.filter((n) => n.entity && n !== group
            && (group.entity ? false : n.path.length >= depth && n.path[depth - 1] === label)
            && Number(n.testLevel) > 0
            && !(listName === 'puzzleMapList' && n.nopuzzle));
          assert.ok(pool.length > 0, `${listName}/${map.mapName}/${testLabel}/${label}: empty`);
          easy += pool.filter((n) => n.testLevel === '1').length;
        }
        assert.ok(easy >= 3, `${listName}/${map.mapName}/${testLabel}: only ${easy} easy objects`);
      }
    }
  }
});

test('each activity keeps its maps', () => {
  assert.equal(mapsOf('testMapList').length, 8);
  assert.deepEqual(mapsOf('distanceMapList').map((m) => keyOf(m.mapName)).sort(), Object.keys(CANVAS).filter((k) => k !== 'australia').sort());
  assert.deepEqual(mapsOf('puzzleMapList').map((m) => keyOf(m.mapName)).sort(), Object.keys(CANVAS).filter((k) => k !== 'slovensko').sort());
});

test('Traf sa! and Poskladaj! tests name their own question noun', () => {
  // These activities read ENTITYTYPE from <test question>, so a missing
  // attribute would put the test label ("skúšať všetko") into the question.
  for (const list of ['distanceMapList', 'puzzleMapList']) {
    const block = CONFIG.slice(CONFIG.indexOf(`<${list}>`), CONFIG.indexOf(`</${list}>`));
    const tests = block.match(/<test\b[^>]*>/g) || [];
    assert.ok(tests.length > 0, list);
    for (const t of tests) assert.match(t, /\squestion="/, `${list}: ${t}`);
  }
});

test('open water covers every map with seas, under the named seas, and is never asked', () => {
  // Natural Earth's marine polygons do not tile the sea; without the
  // underlay the page shows through their gaps and reads as land.
  for (const key of Object.keys(CANVAS).filter((k) => k !== 'slovensko')) {
    const { nodes } = mefNodes(key);
    const water = nodes.find((n) => n.entity === 'svetovy_ocean');
    assert.ok(water, `${key}: no open-water underlay`);
    assert.deepEqual(water.path.slice(-1), ['moria a oceány'], key);
    assert.equal(water.testLevel, '0', key);
    assert.equal(water.nopuzzle, 'true', key);
    const { svg, entities } = sceneEntities(key);
    assert.equal(entities[0]['data-entity'], 'svetovy_ocean', `${key}: the underlay is drawn first`);
    const body = svg.slice(svg.indexOf('data-entity="svetovy_ocean"'));
    const [w, h] = CANVAS[key];
    assert.match(body.slice(0, 200), new RegExp(`d="M0 0l${w} 0 0 ${h}-${w} 0 0-${h}z`), `${key}: the underlay spans the canvas`);
  }
});

test('ocean limits, the white margin and the extra seas are drawn but never asked', () => {
  const limited = ['svet', 'afrika', 'australia'];
  for (const key of Object.keys(CANVAS).filter((k) => k !== 'slovensko')) {
    const { nodes } = mefNodes(key);
    const limits = nodes.find((n) => n.entity === 'hranice_oceanov');
    if (limited.includes(key)) assert.ok(limits, `${key}: no ocean limits`);
    const margin = nodes.find((n) => n.entity === 'okraj_mapy');
    if (key !== 'svet') assert.ok(margin, `${key}: no white margin round the sea`);
    for (const n of [limits, margin].filter(Boolean)) {
      assert.deepEqual(n.path.slice(-1), ['moria a oceány'], `${key}: ${n.label}`);
      assert.equal(n.testLevel, '0', `${key}: ${n.label}`);
      assert.equal(n.nopuzzle, 'true', `${key}: ${n.label}`);
    }
    // Seas outside the default rule: a hidden top-level layer, never asked.
    for (const n of nodes.filter((x) => x.entity && x.path.includes('ostatné moria'))) {
      assert.equal(n.path.length, 2, `${key}: ${n.label} sits outside "moria a oceány"`);
      assert.equal(n.nodeVisible, 'hidden', `${key}: ${n.label}`);
      assert.equal(n.testLevel, '0', `${key}: ${n.label}`);
    }
  }
});

test('the Slovakia border is dashed on land and solid along the rivers, and listed last', () => {
  const { nodes } = mefNodes('slovensko');
  const top = nodes.filter((n) => n.path.length === 1);
  assert.deepEqual(top.slice(-2).map((n) => n.label), ['hranica SR', 'mierka mapy']);
  const { svg } = sceneEntities('slovensko');
  const start = svg.indexOf('data-entity="hranica_SR"');
  const body = svg.slice(start, svg.indexOf('</g>', start));
  assert.match(body, /stroke-dasharray=/, 'dashed land border');
  assert.match(body, /<path d="[^"]+" fill="none" stroke="[^"]+" stroke-width="[^"]+"\/>/, 'solid river border');
});

test('Australian states and territories are not asked as countries', () => {
  const { nodes } = mefNodes('australia');
  const aus = nodes.filter((n) => n.entity?.startsWith('Australsky_zvaz_'));
  assert.ok(aus.length >= 8);
  for (const n of aus) {
    assert.equal(n.path.includes('štáty'), false, n.label);
    assert.ok(n.path.includes('Austrálsky zväz'), n.label);
  }
  assert.ok(nodes.some((n) => n.label === 'Severné teritórium' && n.path.at(-1) === 'teritóriá'));
  assert.ok(nodes.some((n) => n.label === 'Queensland' && n.path.at(-1) === 'spolkové štáty'));
});

test('the city atlas matches the towns of the Slovakia map', () => {
  const { entities } = mefNodes('slovensko');
  const towns = new Map(entities.filter((n) => n.path.includes('mestá')).map((n) => [n.entity, n]));
  assert.equal(CITIES.length, 74);
  for (const city of CITIES) {
    const node = towns.get(city.entity);
    assert.ok(node, `${city.label}: not on the map`);
    assert.equal(node.label, city.label);
    assert.equal(Number(node.markX), city.x);
    assert.equal(Number(node.markY), city.y);
    assert.equal(node.testLevel, city.level);
  }
});

test('the build keeps downloads out of the published site', () => {
  assert.match(read('.assetsignore'), /^\/data-src$/m);
  assert.match(fs.readFileSync(path.join(ROOT, '..', '.gitignore'), 'utf8'), /^webapp\/data-src\/$/m);
  assert.ok(fs.existsSync(path.join(DATA, 'config.xml')));
});
