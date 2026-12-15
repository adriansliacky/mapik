import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LAYERS_KEY,
  clearMapOverrides,
  loadLayerPrefs,
  resolveLayerLabels,
  setLayerPreset,
  toggleMapLayer,
} from '../js/map-layers.js';
import { translateCore } from '../js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

const EUROPA_LAYERS = [
  'štáty',
  'mestá',
  'jazerá',
  'rieky',
  'povrchové celky',
  'ostrovy, polostrovy',
  'moria a oceány',
  'ostatné moria',
  'hranica svetadiela',
  'pobrežie',
  'zemepisná sieť',
  'mierka mapy',
];

test('classic preset reproduces config.xml defaults exactly', () => {
  const base = ['pobrežie', 'rieky'];
  const res = resolveLayerLabels('europa', base, EUROPA_LAYERS, { preset: 'classic', overrides: {} });
  assert.deepEqual(res.labels, ['rieky', 'pobrežie']);
  assert.equal(res.differsFromClassic, false);
  assert.equal(res.hasOverride, false);
});

test('detailed preset adds context layers without spoiling blocked puzzle layers', () => {
  const base = ['pobrežie', 'rieky'];
  const normal = resolveLayerLabels('europa', base, EUROPA_LAYERS, { preset: 'detailed', overrides: {} });
  assert.equal(normal.differsFromClassic, true);
  assert.ok(normal.activeSet.has('štáty'));
  assert.ok(normal.activeSet.has('moria a oceány'));
  assert.ok(normal.activeSet.has('zemepisná sieť'));
  assert.ok(!normal.activeSet.has('mestá'));
  assert.ok(!normal.activeSet.has('ostatné moria'));

  const puzzle = resolveLayerLabels('europa', base, EUROPA_LAYERS, { preset: 'detailed', overrides: {} }, ['štáty']);
  assert.ok(!puzzle.activeSet.has('štáty'));
  assert.ok(puzzle.activeSet.has('moria a oceány'));
});

test('per-map toggles persist cleanly and ignore blocked layers', () => {
  const storage = memoryStorage();
  const base = ['pobrežie', 'rieky'];
  toggleMapLayer('europa', 'zemepisná sieť', base, EUROPA_LAYERS, [], storage);
  toggleMapLayer('europa', 'rieky', base, EUROPA_LAYERS, [], storage);
  const res = resolveLayerLabels('europa', base, EUROPA_LAYERS, loadLayerPrefs(storage));
  assert.ok(res.activeSet.has('zemepisná sieť'));
  assert.ok(!res.activeSet.has('rieky'));
  assert.equal(res.hasOverride, true);
  assert.equal(res.differsFromClassic, true);

  // Toggling a blocked layer does nothing.
  toggleMapLayer('europa', 'štáty', base, EUROPA_LAYERS, ['štáty'], storage);
  const afterBlocked = resolveLayerLabels('europa', base, EUROPA_LAYERS, loadLayerPrefs(storage), ['štáty']);
  assert.ok(!afterBlocked.activeSet.has('štáty'));

  // Clearing overrides restores classic defaults.
  clearMapOverrides('europa', storage);
  const reset = resolveLayerLabels('europa', base, EUROPA_LAYERS, loadLayerPrefs(storage));
  assert.equal(reset.hasOverride, false);
  assert.equal(reset.differsFromClassic, false);

  // Preset switch persists cleanly.
  setLayerPreset('detailed', { storage });
  assert.equal(loadLayerPrefs(storage).preset, 'detailed');
});

test('corrupt or blocked storage falls back to classic safely', () => {
  const corrupt = memoryStorage({ [LAYERS_KEY]: '{not json' });
  assert.deepEqual(loadLayerPrefs(corrupt), { preset: 'classic', overrides: {} });
  const blocked = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
  };
  assert.deepEqual(loadLayerPrefs(blocked), { preset: 'classic', overrides: {} });
});

test('every top-level layer across all eight maps has an English translation', () => {
  const mapsDir = path.join(ROOT, 'data', 'maps');
  const seen = new Set();
  for (const file of fs.readdirSync(mapsDir).filter((name) => name.endsWith('.mef'))) {
    const xml = fs.readFileSync(path.join(mapsDir, file), 'utf8');
    for (const match of xml.matchAll(/^ {4}<node\s+label="([^"]+)"/gm)) {
      seen.add(match[1]);
    }
  }
  assert.ok(seen.size >= 15);
  for (const label of seen) {
    const en = translateCore(label, 'en');
    assert.ok(en && (en !== label || label === 'VÚC'), `missing English translation for layer "${label}"`);
  }
});
