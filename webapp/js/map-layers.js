/* ------------------------------------------------------------------------- */
/* Map layers for classic games                                              */
/*                                                                           */
/* By default every game uses the exact layers defined in config.xml         */
/* (classic 2010 view). Players can switch to a richer "detailed" preset in  */
/* Settings or toggle individual layers per map directly during a game.      */
/* ------------------------------------------------------------------------- */

import { t } from './i18n.js';

export const LAYERS_KEY = 'mapik.mapLayers.v1';
export const PRESETS = ['classic', 'detailed'];

/**
 * Geographic context layers added in the "detailed" preset whenever the map
 * provides them and the current puzzle round does not lock that layer.
 */
export const DETAILED_LAYERS = new Set([
  'hranica SR',
  'pobrežie',
  'kontinenty, svetadiely',
  'štáty',
  'Austrálsky zväz',
  'VÚC',
  'rieky',
  'jazerá',
  'vodné nádrže',
  'moria a oceány',
  'hranica svetadiela',
  'zemepisná sieť',
  'mierka mapy',
]);

function defaultPrefs() {
  return { preset: 'classic', overrides: {} };
}

function cleanStringList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function normalizeLayerPrefs(raw) {
  if (!raw || typeof raw !== 'object') return defaultPrefs();
  const preset = PRESETS.includes(raw.preset) ? raw.preset : 'classic';
  const overrides = {};
  if (raw.overrides && typeof raw.overrides === 'object') {
    for (const [mapKey, entry] of Object.entries(raw.overrides)) {
      if (typeof mapKey !== 'string' || !mapKey || !entry || typeof entry !== 'object') continue;
      const add = cleanStringList(entry.add);
      const remove = cleanStringList(entry.remove);
      if (add.length || remove.length) overrides[mapKey] = { add, remove };
    }
  }
  return { preset, overrides };
}

export function loadLayerPrefs(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return defaultPrefs();
  try {
    return normalizeLayerPrefs(JSON.parse(storage.getItem(LAYERS_KEY) || 'null'));
  } catch {
    return defaultPrefs();
  }
}

export function saveLayerPrefs(prefs, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = normalizeLayerPrefs(prefs);
  if (storage) {
    try {
      storage.setItem(LAYERS_KEY, JSON.stringify(clean));
    } catch {
      // Storage blocked: keep in-memory behavior without breaking the game.
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('maplayers:change', { detail: clean }));
  }
  return clean;
}

export function getLayerPreset(storage) {
  return loadLayerPrefs(storage).preset;
}

export function setLayerPreset(preset, { clearOverrides = false, storage } = {}) {
  const prefs = loadLayerPrefs(storage);
  prefs.preset = PRESETS.includes(preset) ? preset : 'classic';
  if (clearOverrides) prefs.overrides = {};
  return saveLayerPrefs(prefs, storage);
}

export function clearMapOverrides(mapKey, storage) {
  const prefs = loadLayerPrefs(storage);
  if (mapKey) delete prefs.overrides[mapKey];
  else prefs.overrides = {};
  return saveLayerPrefs(prefs, storage);
}

/**
 * Top-level layer labels of a loaded .mef document, in display order.
 * Each direct child <node label="..."> under <nodelist> is one map layer.
 */
export function mapLayerChoices(mapDoc) {
  const root = mapDoc?.documentElement;
  if (!root) return [];
  let nodelist = null;
  for (const child of root.children || []) {
    if (child.tagName === 'nodelist') {
      nodelist = child;
      break;
    }
  }
  if (!nodelist) return [];
  const seen = new Set();
  const labels = [];
  for (const child of nodelist.children || []) {
    if (child.tagName !== 'node') continue;
    const label = child.getAttribute('label');
    if (!label || seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}

/**
 * Compute the effective visible layer labels for a map and question.
 *
 * - Starts from `baseLabels` (the classic config.xml defaults for this map/test/group).
 * - If preset is "detailed", adds any available layer from DETAILED_LAYERS that is not blocked.
 * - Applies per-map overrides (`add` / `remove`), still respecting `blockedLabels`.
 */
export function resolveLayerLabels(mapKey, baseLabels, availableLabels, prefs = defaultPrefs(), blockedLabels = []) {
  const clean = normalizeLayerPrefs(prefs);
  const blocked = new Set(blockedLabels || []);
  const available = new Set(availableLabels || []);
  const defaultSet = new Set((baseLabels || []).filter((label) => !blocked.has(label)));
  const active = new Set(defaultSet);

  if (clean.preset === 'detailed') {
    for (const label of availableLabels || []) {
      if (DETAILED_LAYERS.has(label) && !blocked.has(label)) active.add(label);
    }
  }

  const override = mapKey ? clean.overrides[mapKey] : null;
  if (override) {
    for (const label of override.add) {
      if ((available.size === 0 || available.has(label)) && !blocked.has(label)) active.add(label);
    }
    for (const label of override.remove) {
      active.delete(label);
    }
  }

  const ordered = [];
  const seen = new Set();
  for (const label of availableLabels || []) {
    if (active.has(label) && !seen.has(label)) {
      ordered.push(label);
      seen.add(label);
    }
  }
  // Preserve any nested config.xml visibleNode labels that are not top-level branches.
  for (const label of baseLabels || []) {
    if (active.has(label) && !seen.has(label)) {
      ordered.push(label);
      seen.add(label);
    }
  }

  const differsFromClassic = ordered.length !== defaultSet.size
    || ordered.some((label) => !defaultSet.has(label));

  return {
    labels: ordered,
    activeSet: active,
    defaultSet,
    hasOverride: Boolean(override && (override.add.length || override.remove.length)),
    differsFromClassic,
  };
}

/**
 * Toggle a single layer for `mapKey` relative to the current preset + baseLabels.
 */
export function toggleMapLayer(mapKey, label, baseLabels, availableLabels, blockedLabels = [], storage) {
  if (!mapKey || !label || (blockedLabels && blockedLabels.includes(label))) {
    return loadLayerPrefs(storage);
  }
  const prefs = loadLayerPrefs(storage);
  const withoutOverride = { preset: prefs.preset, overrides: {} };
  const baseline = resolveLayerLabels(mapKey, baseLabels, availableLabels, withoutOverride, blockedLabels).activeSet;
  const current = resolveLayerLabels(mapKey, baseLabels, availableLabels, prefs, blockedLabels).activeSet;
  const nextOn = !current.has(label);

  const entry = prefs.overrides[mapKey]
    ? { add: [...prefs.overrides[mapKey].add], remove: [...prefs.overrides[mapKey].remove] }
    : { add: [], remove: [] };

  entry.add = entry.add.filter((item) => item !== label);
  entry.remove = entry.remove.filter((item) => item !== label);

  if (nextOn && !baseline.has(label)) entry.add.push(label);
  else if (!nextOn && baseline.has(label)) entry.remove.push(label);

  if (entry.add.length || entry.remove.length) prefs.overrides[mapKey] = entry;
  else delete prefs.overrides[mapKey];

  return saveLayerPrefs(prefs, storage);
}

/** Wire the preset buttons inside the Settings dialog (#settingsOverlay). */
export function initLayerSettings() {
  if (typeof document === 'undefined') return;
  const buttons = [...document.querySelectorAll('[data-layer-preset]')];
  if (!buttons.length) return;
  const hint = document.querySelector('#settingsLayersHint');
  const resetBtn = document.querySelector('#settingsLayersReset');

  const sync = () => {
    const prefs = loadLayerPrefs();
    for (const button of buttons) {
      const active = button.dataset.layerPreset === prefs.preset;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (hint) {
      hint.textContent = t(prefs.preset === 'detailed'
        ? 'Pridá k mapám hranice, vodstvo, moria a zemepisnú sieť. Vlastný výber nastavíš priamo v hre.'
        : 'Predvolené vrstvy ako v Editore máp 2. Počas hry ich môžeš kedykoľvek upraviť.');
    }
    if (resetBtn) {
      resetBtn.hidden = Object.keys(prefs.overrides).length === 0;
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      setLayerPreset(button.dataset.layerPreset);
    });
  }
  resetBtn?.addEventListener('click', () => {
    clearMapOverrides(null);
  });

  window.addEventListener('maplayers:change', sync);
  window.addEventListener('i18n:change', sync);
  sync();
}
