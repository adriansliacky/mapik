/* ------------------------------------------------------------------------- */
/* The world map from Natural Earth, with Slovak names from Wikidata.        */
/*                                                                           */
/* Projection and framing follow the world map the site has always shown:   */
/* Gall stereographic, 20° graticule, the strip from about 178° W to 193° E  */
/* (so Chukotka and the Bering Strait appear on the right edge as well).     */
/* Every line is drawn from the open data.                                   */
/* ------------------------------------------------------------------------- */

import path from 'node:path';
import { capitalDot, graticule, object, oceanUnderlay, readJson, scaleBar, uniqueEntities, unsharedOutlines } from './common.mjs';
import { clipRing, lineMidpoint, pathData, pointInRing } from './geo.mjs';
import {
  cleanName, densify, geoArea, geoLength, haversine, linesOf, loadFeatures, loadLabels, polygonsOf, processAreas, processLines, prop,
} from './ne.mjs';
import { isMarginalSea } from './seas.mjs';
import { BASE_COLOR, STYLE, hexValue } from './style.mjs';
import { oceanLimits, waterBand } from './water.mjs';
import { areaPath, linePath } from './write.mjs';

const RAD = Math.PI / 180;
const sk = new Intl.Collator('sk');

/* --- world projection ----------------------------------------------------- */

export const WORLD = { width: 991, height: 638 };
// Gall stereographic: x = R·λ/√2, y = R·(1 + √2/2)·tan(φ/2), R = 216.6 map units.
const R = 216.6;
const X0 = 476.1; // the prime meridian
const Y0 = 323.1; // the equator
const worldProject = ([lon, lat]) => [X0 + (R * lon * RAD) / Math.SQRT2, Y0 - R * (1 + Math.SQRT2 / 2) * Math.tan((lat * RAD) / 2)];
/** Longitude of the right edge; shapes west of it minus 360° are drawn there again. */
const RIGHT_EDGE_LON = ((WORLD.width - X0) * Math.SQRT2) / (R * RAD) - 360;

/* --- shared data -------------------------------------------------------- */

/** Merged into another country, or left out of the country list. */
const MERGE = { Somaliland: 'Somalia', 'Northern Cyprus': 'Cyprus', Aland: 'Finland', 'Hong Kong S.A.R.': 'China', 'Macao S.A.R': 'China' };
const NOT_TESTED = new Set(['Kosovo', 'Palestine', 'Western Sahara', 'Antarctica']);
const NEIGHBOURS = new Set(['Slovakia', 'Czechia', 'Poland', 'Hungary', 'Austria', 'Ukraine']);

function isSovereign(p) {
  if (p.ADMIN === 'Israel') return true;
  if (p.TYPE === 'Sovereign country' || p.TYPE === 'Sovereignty') return true;
  return p.TYPE === 'Country' && p.ADMIN === p.SOVEREIGNT;
}

/** Countries and territories as { key, name, polygons, sovereign, continent, pop, area }. */
export function loadCountries(src, labels) {
  const byAdmin = new Map();
  const features = loadFeatures(src, 'ne_50m_admin_0_countries');
  for (const f of features) {
    const p = f.properties;
    const admin = MERGE[p.ADMIN] || p.ADMIN;
    let c = byAdmin.get(admin);
    if (!c) {
      const main = MERGE[p.ADMIN] ? features.find((g) => g.properties.ADMIN === admin).properties : p;
      const name = labels.get(main.WIKIDATAID);
      c = {
        key: main.ADM0_A3,
        admin,
        name,
        polygons: [],
        sovereign: isSovereign(main) && !NOT_TESTED.has(admin),
        territory: !isSovereign(main) || NOT_TESTED.has(admin),
        continent: main.CONTINENT,
        pop: main.POP_EST || 0,
        a3: new Set(),
      };
      byAdmin.set(admin, c);
    }
    c.a3.add(p.ADM0_A3);
    c.polygons.push(...polygonsOf(f.geometry));
  }
  for (const c of byAdmin.values()) c.area = c.polygons.reduce((s, poly) => s + geoArea(poly[0]) - poly.slice(1).reduce((h, r) => h + geoArea(r), 0), 0);
  return [...byAdmin.values()];
}

/** Rank-based levels: the first `a` items level 1, the next `b` level 2, the rest 3. */
export function rankLevels(list, score, a, b) {
  const order = [...list].sort((x, y) => score(y) - score(x));
  return new Map(order.map((item, i) => [item, i < a ? 1 : i < a + b ? 2 : 3]));
}

/** Country levels from area and population ranks. */
export function countryLevels(states, { area: [a1, a2], pop: [p1, p2] }) {
  const byArea = rankLevels(states, (s) => s.area, a1, a2);
  const byPop = rankLevels(states, (s) => s.pop, p1, p2);
  return new Map(states.map((s) => [s, Math.min(byArea.get(s), byPop.get(s), NEIGHBOURS.has(s.admin) ? 1 : 3)]));
}

/* --- rivers: Natural Earth lines named through Wikidata ------------------- */

const ALIASES = { amazonas: 'amazon', huang: 'yellow', yenisey: 'yenisei', ertis: 'irtysh', olenek: 'olenyok', 'chang jiang': 'yangtze' };
/** Slovak names for long rivers that Wikidata does not list with a length. */
const FALLBACK_SK = { amazon: 'Amazonka', yellow: 'Chuang-che', zambezi: 'Zambezi', yenisei: 'Jenisej' };
/** Wikidata gives some rivers only their English name in Slovak. */
const SK_NAMES = { 'Orange River': 'Oranžská rieka' };
const norm = (s) => {
  const k = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(river|rio|riviere|fleuve)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
  return ALIASES[k] || k;
};
const parsePoint = (wkt) => (wkt ? wkt.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi).slice(0, 2).map(Number) : null);

/** Every river of Natural Earth grouped by its Wikidata item: { id, name, length, lines, scalerank }. */
export function loadRivers(src) {
  const items = readJson(path.join(src, 'wikidata', 'rivers.json'));
  const byName = new Map();
  for (const w of items) {
    const key = norm(w.en);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push({ ...w, point: parsePoint(w.coord) });
  }
  const groups = new Map();
  for (const f of loadFeatures(src, 'ne_10m_rivers_lake_centerlines')) {
    const p = f.properties;
    const key = p.rivernum ?? p.name;
    if (!groups.has(key)) groups.set(key, { names: new Set(), lines: [], scalerank: 99 });
    const g = groups.get(key);
    if (p.name) g.names.add(p.name_en || p.name);
    g.scalerank = Math.min(g.scalerank, p.scalerank);
    g.lines.push(...linesOf(f.geometry));
  }
  const rivers = new Map();
  for (const g of groups.values()) {
    const points = g.lines.flat();
    let best = null;
    for (const name of g.names) {
      for (const w of byName.get(norm(name)) || []) {
        let d = 1400;
        if (w.point) {
          d = Infinity;
          for (let i = 0; i < points.length; i += 4) d = Math.min(d, haversine(w.point, points[i]));
        }
        if (d < 1500 && (!best || d < best.d)) best = { w, d };
      }
    }
    let id;
    let name;
    let length;
    const skName = best?.w.sk && (SK_NAMES[best.w.sk] || (/\bRiver\b/.test(best.w.sk) ? null : cleanName(best.w.sk)));
    if (skName) {
      id = best.w.x;
      name = skName;
      length = Number(best.w.length);
    } else {
      const key = [...g.names].map(norm).find((n) => FALLBACK_SK[n]);
      if (!key) continue;
      id = `ne:${key}`;
      name = FALLBACK_SK[key];
      length = g.lines.reduce((s, l) => s + geoLength(l), 0);
    }
    if (!rivers.has(id)) rivers.set(id, { id, name, length, lines: [], scalerank: 99, drawn: 0 });
    const r = rivers.get(id);
    r.lines.push(...g.lines);
    r.scalerank = Math.min(r.scalerank, g.scalerank);
    r.drawn += g.lines.reduce((s, l) => s + geoLength(l), 0);
    r.length = Math.max(r.length, length);
  }
  return [...rivers.values()];
}

/* --- regions, seas, lakes ----------------------------------------------- */

/** Surface units by kind: mountains and plateaus tan, lowlands green, deserts olive. */
export const SURFACE = {
  'Range/mtn': 'mountains', Foothills: 'mountains', Plateau: 'mountains',
  Plain: 'lowlands', Lowland: 'lowlands', Basin: 'lowlands', Depression: 'lowlands', Delta: 'lowlands', Wetlands: 'lowlands', Tundra: 'lowlands',
  Desert: 'highlands',
};
/** A desert as large as the Sahara would cover its whole region, so it is left out. */
export const isSurface = (r) => SURFACE[r.cla] && !(r.cla === 'Desert' && r.polygons.reduce((s, poly) => s + geoArea(poly[0]), 0) > 4e6);
export const ISLANDS = new Set(['Island', 'Island group', 'Peninsula', 'Pen/cape']);

export function loadRegions(src, labels) {
  return loadFeatures(src, 'ne_10m_geography_regions_polys').map((f) => {
    const p = f.properties;
    return { id: p.WIKIDATAID, name: labels.get(p.WIKIDATAID), en: p.NAME, cla: p.FEATURECLA, scalerank: p.SCALERANK, region: p.REGION, polygons: polygonsOf(f.geometry) };
  }).filter((r) => r.name && r.polygons.length);
}

export function loadMarine(src, labels) {
  const byName = new Map();
  for (const f of loadFeatures(src, 'ne_10m_geography_marine_polys')) {
    const p = f.properties;
    const name = labels.get(p.wikidataid);
    if (!name) continue;
    if (!byName.has(name)) byName.set(name, { name, cla: p.featurecla, scalerank: p.scalerank, polygons: [] });
    const m = byName.get(name);
    m.scalerank = Math.min(m.scalerank, p.scalerank);
    m.polygons.push(...polygonsOf(f.geometry));
  }
  return [...byName.values()];
}

export function loadLakes(src, labels) {
  const byId = new Map();
  for (const f of loadFeatures(src, 'ne_10m_lakes')) {
    const p = f.properties;
    if (!/Lake/.test(p.featurecla)) continue;
    const name = labels.get(p.wikidataid);
    if (!name) continue;
    if (!byId.has(p.wikidataid)) byId.set(p.wikidataid, { id: p.wikidataid, name, scalerank: p.scalerank, polygons: [] });
    const l = byId.get(p.wikidataid);
    l.polygons.push(...polygonsOf(f.geometry));
  }
  for (const l of byId.values()) l.area = l.polygons.reduce((s, poly) => s + geoArea(poly[0]), 0);
  return [...byId.values()];
}

export function loadPlaces(src, labels) {
  return loadFeatures(src, 'ne_50m_populated_places').map((f) => {
    const p = f.properties;
    return {
      name: labels.get(p.WIKIDATAID) || p.NAME,
      capital: p.FEATURECLA === 'Admin-0 capital',
      a3: p.ADM0_A3,
      pop: p.POP_MAX || 0,
      at: [p.LONGITUDE, p.LATITUDE],
    };
  });
}

/* --- the world map ------------------------------------------------------- */

const CONTINENT_SK = {
  Europe: 'Európa', Asia: 'Ázia', Africa: 'Afrika', 'North America': 'Severná Amerika', 'South America': 'Južná Amerika', Oceania: 'Austrália a Oceánia', Antarctica: 'Antarktída',
};

/** Europe ends at the Ural (60° E) and the Ural river (about 51.5° E south of 51° N). */
function splitRussia(polygons) {
  const europe = [];
  const asia = [];
  const clip = (boxes, out) => {
    for (const poly of polygons) {
      for (const box of boxes) {
        const ring = clipRing(densify(poly[0], 0.5), box);
        if (ring.length > 3) out.push([ring]);
      }
    }
  };
  clip([{ x0: 0, y0: 51, x1: 60, y1: 90 }, { x0: 0, y0: 0, x1: 51.5, y1: 51 }], europe);
  clip([{ x0: 60, y0: 0, x1: 180, y1: 90 }, { x0: 51.5, y0: 0, x1: 60, y1: 51 }, { x0: -180, y0: 0, x1: -160, y1: 90 }], asia);
  return { europe, asia };
}

/* --- the Europe–Asia border ------------------------------------------------ */

/**
 * The Kuma–Manych depression from the mouth of the Kuma to the Don delta,
 * as conventional waypoints (lon, lat). Natural Earth has neither river.
 */
const KUMA_MANYCH = [
  [46.95, 44.75], [45.9, 44.95], [45.0, 45.3], [44.3, 45.8], [43.6, 46.15], [42.6, 46.4],
  [41.7, 46.65], [40.9, 47.0], [40.3, 47.25], [39.7, 47.2], [39.25, 47.1],
];

/**
 * The conventional border: the crest of the Ural (the middle of Natural
 * Earth's Ural range at each latitude) and then the Ural river to the
 * Caspian; with manych, on along the Kuma–Manych depression to the Sea of Azov.
 */
export function continentBorder(regions, rivers, { manych = false } = {}) {
  const ural = regions.find((r) => r.cla === 'Range/mtn' && /^Ural/i.test(r.en || ''));
  const line = [];
  if (ural) {
    const rings = ural.polygons.map((p) => p[0]);
    for (let lat = 68.5; lat >= 51.6; lat -= 0.25) {
      const xs = [];
      for (const ring of rings) {
        for (let i = 1; i < ring.length; i += 1) {
          const [ax, ay] = ring[i - 1];
          const [bx, by] = ring[i];
          if ((ay - lat) * (by - lat) <= 0 && ay !== by) xs.push(ax + ((bx - ax) * (lat - ay)) / (by - ay));
        }
      }
      if (xs.length >= 2) line.push([(Math.min(...xs) + Math.max(...xs)) / 2, lat]);
    }
  }
  const uralRiver = rivers.find((r) => r.name === 'Ural');
  const parts = [line];
  if (uralRiver) parts.push(...uralRiver.lines);
  if (manych) parts.push(KUMA_MANYCH);
  return parts.filter((l) => l.length > 1);
}

export function buildWorld(src) {
  const { width, height } = WORLD;
  const project = worldProject;
  const labels = loadLabels(src);
  const offsets = (item) => {
    const minLon = Math.min(...item.polygons.map((poly) => Math.min(...poly[0].map((p) => p[0]))));
    return minLon < RIGHT_EDGE_LON ? [0, 360] : [0];
  };
  const common = { project, width, height, offsets };

  /* countries ------------------------------------------------------------- */
  const countries = loadCountries(src, labels).filter((c) => c.name || c.admin === 'Antarctica');
  const states = countries.filter((c) => c.sovereign);
  const level = countryLevels(states, { area: [40, 60], pop: [30, 60] });
  const countryShapes = processAreas(countries.map((c) => ({ key: c.key, polygons: c.polygons })), { ...common, tolerance: 0.35, minArea: 0.25 });
  const countryObjects = [];
  for (const c of countries) {
    const shape = countryShapes.get(c.key);
    if (!shape.mark || c.admin === 'Antarctica') continue;
    countryObjects.push(object({
      group: 'štáty',
      label: c.name,
      mark: shape.mark,
      testLevel: c.sovereign ? level.get(c) : 0,
      markSymbol: 'region',
      nodeColor: BASE_COLOR,
      visible: true,
      mode: 'replace',
      body: areaPath(pathData(shape.fill, true), STYLE.invisibleFill) + linePath(pathData(shape.outline, false), STYLE.stateBorder),
      z: 12,
      nopuzzle: !c.sovereign || Math.max(...shape.outer.map((r) => r.length)) < 6,
      extra: { country: c },
    }));
  }

  /* base: ocean and land ------------------------------ */
  const land = [];
  for (const c of countries) land.push(...countryShapes.get(c.key).fill);
  const base = object({
    group: 'pobrežie',
    label: 'pobrežie',
    entity: 'pobrezie',
    mark: [width / 2, height - 20],
    markSymbol: 'legend',
    nodeColor: BASE_COLOR,
    visible: true,
    mode: null,
    body: `<rect x="0" y="0" width="${width}" height="${height}" fill="${STYLE.ocean}"/>`
      + `<path d="${pathData(land, true)}" fill="${STYLE.land}"/>`,
    z: 1,
    nopuzzle: true,
  });

  /* continents -------------------------------------------------------------- */
  // Fills reuse the country rings, so a highlighted continent matches its
  // coastline. The coastline is every border stretch that only one country has.
  const segmentKey = (p, q) => {
    const a = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    const b = `${q[0].toFixed(2)},${q[1].toFixed(2)}`;
    return a < b ? `${a} ${b}` : `${b} ${a}`;
  };
  const segmentCount = new Map();
  for (const c of countries) {
    for (const line of countryShapes.get(c.key).outline) {
      for (let i = 1; i < line.length; i += 1) {
        const k = segmentKey(line[i - 1], line[i]);
        segmentCount.set(k, (segmentCount.get(k) || 0) + 1);
      }
    }
  }
  // Europe ends at the Ural (60° E) and the Ural river (about 51.5° E south of 51° N).
  const [xUral] = project([60, 0]);
  const [xUralRiver] = project([51.5, 0]);
  const [, y51] = project([0, 51]);
  const [xAtlantic] = project([-30, 0]);
  const europeBoxes = [{ x0: xAtlantic, y0: -1, x1: xUral, y1: y51 }, { x0: xAtlantic, y0: y51, x1: xUralRiver, y1: height + 1 }];
  const asiaBoxes = [{ x0: xUral, y0: -1, x1: width + 1, y1: height + 1 }, { x0: xUralRiver, y0: y51, x1: xUral, y1: height + 1 }, { x0: -1, y0: -1, x1: xAtlantic, y1: height + 1 }];
  const inBoxes = ([x, y], boxes) => boxes.some((b) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1);
  const continentFill = new Map();
  const continentCoast = new Map();
  const add = (map, key, items) => map.set(key, [...(map.get(key) || []), ...items]);
  for (const c of countries) {
    if (!CONTINENT_SK[c.continent]) continue;
    const shape = countryShapes.get(c.key);
    const coast = [];
    for (const line of shape.outline) {
      let current = null;
      for (let i = 1; i < line.length; i += 1) {
        if (segmentCount.get(segmentKey(line[i - 1], line[i])) === 1) {
          if (!current) { current = [line[i - 1]]; coast.push(current); }
          current.push(line[i]);
        } else current = null;
      }
    }
    if (c.admin === 'Russia') {
      for (const [key, boxes] of [['Europe', europeBoxes], ['Asia', asiaBoxes]]) {
        add(continentFill, key, shape.fill.flatMap((ring) => boxes.map((box) => clipRing(ring, box)).filter((r) => r.length > 2)));
        add(continentCoast, key, coast.filter((line) => inBoxes(line[Math.floor(line.length / 2)], boxes)));
      }
      continue;
    }
    add(continentFill, c.continent, shape.fill);
    add(continentCoast, c.continent, coast);
  }
  const continentPolygons = new Map();
  for (const c of countries) {
    if (!CONTINENT_SK[c.continent] || c.admin === 'Russia') continue;
    add(continentPolygons, c.continent, c.polygons);
  }
  const russia = splitRussia(countries.find((c) => c.admin === 'Russia').polygons);
  add(continentPolygons, 'Europe', russia.europe);
  add(continentPolygons, 'Asia', russia.asia);
  // Pins only: the pole of inaccessibility of each whole continent.
  const continentPins = processAreas([...continentPolygons].map(([key, polygons]) => ({ key, polygons })), { ...common, tolerance: 1, minArea: 4 });
  // The Europe–Asia border runs through Russia; both continents draw it.
  const border = processLines(continentBorder(loadRegions(src, labels), loadRivers(src)).map((l) => densify(l, 0.5)), { ...common, tolerance: 0.3 });
  add(continentCoast, 'Europe', border);
  add(continentCoast, 'Asia', border);
  const continents = [...continentFill.keys()].map((key) => object({
    group: 'kontinenty, svetadiely',
    label: CONTINENT_SK[key],
    mark: continentPins.get(key).mark,
    testLevel: key === 'Antarctica' ? 2 : 1,
    markSymbol: 'island',
    nodeColor: BASE_COLOR,
    visible: true,
    mode: 'replace',
    body: areaPath(pathData(continentFill.get(key), true), STYLE.invisibleFill) + linePath(pathData(continentCoast.get(key), false), STYLE.stateBorder),
    z: 10,
  }));

  /* capitals and cities ----------------------------------------------------- */
  const places = loadPlaces(src, labels);
  const stateOf = new Map();
  for (const s of states) for (const a3 of s.a3) stateOf.set(a3, s);
  const capitals = new Map();
  for (const p of places.filter((x) => x.capital)) {
    const s = stateOf.get(p.a3);
    if (!s) continue;
    if (!capitals.has(s) || capitals.get(s).pop < p.pop) capitals.set(s, p);
  }
  const placeAt = (p) => project(p.at[0] < RIGHT_EDGE_LON ? [p.at[0] + 360, p.at[1]] : p.at);
  const onMap = ([x, y]) => x >= 2 && x <= width - 2 && y >= 2 && y <= height - 2;
  const town = (p, group, testLevel, color) => {
    let at = project(p.at);
    if (!onMap(at)) at = placeAt(p);
    return object({
      group,
      label: p.name,
      mark: at,
      testLevel,
      markSymbol: 'town',
      nodeColor: hexValue(color),
      visible: true,
      mode: 'override',
      body: capitalDot(at, color, 2.8),
      z: 80,
    });
  };
  const mainCapitals = [];
  const otherCapitals = [];
  for (const [s, p] of capitals) {
    const l = level.get(s);
    (l <= 2 ? mainCapitals : otherCapitals).push(town(p, l <= 2 ? 'hlavné mestá' : 'ostatné hlavné mestá', l, STYLE.capital));
  }
  const taken = [...mainCapitals, ...otherCapitals].map((o) => o.mark);
  const bigCities = [];
  for (const p of places.filter((x) => !x.capital && stateOf.has(x.a3)).sort((a, b) => b.pop - a.pop)) {
    if (bigCities.length >= 50) break;
    let at = project(p.at);
    if (!onMap(at)) at = placeAt(p);
    if (!onMap(at) || taken.some(([x, y]) => Math.hypot(x - at[0], y - at[1]) < 9)) continue;
    taken.push(at);
    bigCities.push(p);
  }
  const cityLevel = rankLevels(bigCities, (p) => p.pop, 15, 15);
  const otherCities = bigCities.map((p) => town(p, 'ostatné mestá', cityLevel.get(p), STYLE.city));

  /* rivers ---------------------------------------------------------------- */
  // The longest rivers of each continent; Natural Earth's rank keeps out minor ones.
  const continentAt = (point) => {
    for (const c of countries) {
      if (!c.polygons.some((poly) => pointInRing(point, poly[0]))) continue;
      if (c.admin === 'Russia') return point[0] < 60 ? 'Europe' : 'Asia';
      return c.continent;
    }
    return null;
  };
  const RIVER_QUOTA = { Europe: 10, Asia: 13, Africa: 6, 'North America': 7, 'South America': 6, Oceania: 2 };
  const rivers = [];
  const candidates = loadRivers(src).filter((r) => r.scalerank <= 5 && r.drawn >= 400).sort((a, b) => b.length - a.length);
  const perContinent = {};
  for (const r of candidates) {
    const longest = r.lines.reduce((a, b) => (geoLength(b) > geoLength(a) ? b : a));
    const continent = continentAt(longest[Math.floor(longest.length / 2)]);
    if (!RIVER_QUOTA[continent] || (perContinent[continent] || 0) >= RIVER_QUOTA[continent]) continue;
    // Smaller rivers (rank 5) only in Europe, closest to the school curriculum.
    if (r.scalerank > 4 && continent !== 'Europe') continue;
    perContinent[continent] = (perContinent[continent] || 0) + 1;
    rivers.push(r);
  }
  const riverLevel = rankLevels(rivers, (r) => r.length, 12, 14);
  const riverObjects = rivers.map((r) => {
    const lines = processLines(r.lines.map((l) => densify(l, 1)), { project, width, height, tolerance: 0.35 });
    return object({
      group: 'rieky',
      label: r.name,
      mark: lineMidpoint(lines, 0.45),
      testLevel: riverLevel.get(r),
      markSymbol: 'river',
      nodeColor: hexValue(STYLE.river),
      visible: true,
      mode: 'override',
      body: linePath(pathData(lines, false), { stroke: STYLE.river, width: 0.8 }),
      z: 22,
    });
  });

  /* lakes ----------------------------------------------------------------- */
  // The Caspian Sea is a lake; Natural Earth keeps it with the seas.
  const caspian = loadMarine(src, labels).find((m) => m.name === 'Kaspické more');
  const lakes = [...loadLakes(src, labels), { id: 'caspian', name: caspian.name, polygons: caspian.polygons, area: caspian.polygons.reduce((s, poly) => s + geoArea(poly[0]), 0) }]
    .sort((a, b) => b.area - a.area).slice(0, 16);
  const lakeShapes = processAreas(lakes.map((l) => ({ key: l.id, polygons: l.polygons })), { ...common, tolerance: 0.3, minArea: 0.2 });
  const lakeLevel = rankLevels(lakes, (l) => l.area, 6, 5);
  const lakeObjects = lakes.map((l) => {
    const shape = lakeShapes.get(l.id);
    return object({
      group: 'jazerá',
      label: l.name,
      mark: shape.mark,
      testLevel: lakeLevel.get(l),
      markSymbol: 'lake',
      nodeColor: hexValue(STYLE.lake.fill),
      visible: true,
      mode: 'replace',
      body: areaPath(pathData(shape.fill, true), { fill: STYLE.lake.fill }) + linePath(pathData(shape.outline, false), STYLE.lake),
      z: 20,
      nopuzzle: true,
    });
  }).filter((o) => o.mark);

  /* surface units and islands ------------------------------------------------ */
  const regions = loadRegions(src, labels);
  const surface = regions.filter((r) => isSurface(r) && r.scalerank <= 2);
  const islands = regions.filter((r) => ISLANDS.has(r.cla) && r.scalerank <= 1);
  const regionShapes = processAreas([...surface, ...islands].map((r) => ({ key: r.id, polygons: r.polygons })), { ...common, tolerance: 0.5, minArea: 1 });
  const regionObject = (r, group, color, outline, z, visible) => {
    const shape = regionShapes.get(r.id);
    if (!shape?.mark) return null;
    return object({
      group,
      label: r.name,
      mark: shape.mark,
      testLevel: Math.min(3, Math.max(1, r.scalerank)),
      markSymbol: group === 'povrchové celky' ? 'geo' : 'island',
      nodeColor: hexValue(color),
      visible,
      mode: 'replace',
      body: areaPath(pathData(shape.fill, true), { fill: color }) + linePath(pathData(shape.outline, false), outline),
      z,
      nopuzzle: true,
    });
  };
  const surfaceObjects = surface.map((r) => regionObject(r, 'povrchové celky', STYLE[SURFACE[r.cla]], STYLE.unitOutline, 8, true)).filter(Boolean);
  const islandObjects = islands.map((r) => regionObject(r, 'ostrovy, polostrovy', STYLE.island.fill, STYLE.island, 9, false)).filter(Boolean);

  /* seas and oceans --------------------------------------------------------- */
  const marine = loadMarine(src, labels).filter((m) => m.name !== 'Kaspické more');
  const oceans = marine.filter((m) => m.cla === 'ocean');
  // Smaller seas only around Europe, where they fill the Mediterranean and the Baltic.
  const inEurope = (m) => m.polygons.every((poly) => poly[0].every(([lon, lat]) => lon > -10 && lon < 45 && lat > 30 && lat < 67));
  const seaCandidates = marine.filter((m) => (['sea', 'gulf', 'bay'].includes(m.cla) && (m.scalerank <= 3 || inEurope(m)))
    || (['channel', 'strait', 'sound'].includes(m.cla) && m.scalerank <= 2));
  // Shown by default: the enclosed and marginal seas (see seas.mjs); the rest is a hidden layer.
  const seas = seaCandidates.filter((m) => isMarginalSea(m, countries));
  const otherSeas = seaCandidates.filter((m) => !seas.includes(m));
  const marineShapes = processAreas([...oceans, ...seaCandidates].map((m) => ({ key: m.name, polygons: m.polygons })), { ...common, tolerance: 0.5, minArea: 3 });
  // Shown seas drop the outline they share with each other, keeping it where they meet the ocean.
  const shownSeas = seas.filter((m) => marineShapes.get(m.name)?.mark);
  const seaEdges = new Map(unsharedOutlines(shownSeas.map((m) => marineShapes.get(m.name).outline)).map((lines, i) => [shownSeas[i].name, lines]));
  const marineObject = (m, group, color, testLevel, z, visible = true, outline = false) => {
    const shape = marineShapes.get(m.name);
    if (!shape?.mark) return null;
    return object({
      group,
      label: m.name,
      mark: shape.mark,
      testLevel,
      markSymbol: 'sea',
      nodeColor: hexValue(color),
      visible,
      mode: 'replace',
      body: areaPath(pathData(shape.fill, true), { fill: color }) + (outline ? linePath(pathData(seaEdges.get(m.name) || shape.outline, false), STYLE.seaOutline) : ''),
      z,
      nopuzzle: true,
    });
  };
  const frameRing = [[0, 0], [width, 0], [width, height], [0, height], [0, 0]];
  const underlay = oceanUnderlay({ fill: [frameRing], land, width, height, z: 0 });
  const oceanObjects = oceans.map((m) => marineObject(m, 'oceány', STYLE.ocean, 1, 2)).filter(Boolean);
  const seaObjects = seas.map((m) => marineObject(m, 'moria', STYLE.sea, Math.min(3, m.scalerank), 3, true, true)).filter(Boolean);
  const otherSeaObjects = otherSeas.map((m) => marineObject(m, 'ostatné moria', STYLE.sea, 0, 3, false, true)).filter(Boolean);
  // The conventional limits between the oceans, over open water, and a frame line.
  const water = waterBand({ land, allLand: land, sheet: null, distance: 1e9, width, height });
  const limitLines = oceanLimits()
    .flatMap((l) => [0, 360].map((dx) => l.map(([lon, lat]) => [lon + dx, lat])))
    .flatMap((l) => processLines([l], { ...common, tolerance: 0 }))
    .flatMap((l) => water.waterParts(l));
  const inset = 0.5;
  const frameLine = [[inset, inset], [width - inset, inset], [width - inset, height - inset], [inset, height - inset], [inset, inset]];
  const limits = object({
    group: 'moria a oceány',
    label: 'hranice oceánov',
    entity: 'hranice_oceanov',
    mark: lineMidpoint(limitLines, 0.5),
    testLevel: 0,
    markSymbol: 'legend',
    nodeColor: hexValue('#000000'),
    visible: true,
    mode: null,
    body: linePath(pathData([...limitLines, frameLine], false), STYLE.oceanLimit),
    z: 4,
    nopuzzle: true,
  });

  /* graticule and scale ------------------------------------------------------ */
  const grid = graticule(project, { width, height, step: 20, lonRange: [-180, 180], latRange: [-80, 80], sample: 1, special: true });
  for (const line of grid) line.nodeVisible = 'visible';
  const scale = scaleBar(project, [7, 0], { width, height, right: 0.1, bottom: 0.06, target: 105 });

  const all = uniqueEntities([
    underlay, base, ...oceanObjects, ...seaObjects, ...otherSeaObjects, limits, ...surfaceObjects, ...islandObjects, ...continents, ...countryObjects,
    ...lakeObjects, ...riverObjects, ...grid, ...mainCapitals, ...otherCapitals, ...otherCities, scale.object,
  ]);
  const byName = (a, b) => sk.compare(a.label, b.label);
  const sorted = (list) => list.slice().sort(byName);
  const tree = {
    label: 'svet',
    children: [
      { label: 'štáty', markSymbol: 'region', transparent: true, sort: true, children: sorted(countryObjects) },
      {
        label: 'mestá',
        markSymbol: 'town',
        children: [
          { label: 'hlavné mestá', markSymbol: 'town', sort: true, children: sorted(mainCapitals) },
          { label: 'ostatné hlavné mestá', markSymbol: 'town', sort: true, children: sorted(otherCapitals) },
          { label: 'ostatné mestá', markSymbol: 'town', sort: true, children: sorted(otherCities) },
        ],
      },
      { label: 'jazerá', markSymbol: 'lake', sort: true, children: sorted(lakeObjects) },
      { label: 'rieky', markSymbol: 'river', sort: true, children: sorted(riverObjects) },
      { label: 'povrchové celky', markSymbol: 'geo', transparent: true, sort: true, children: sorted(surfaceObjects) },
      { label: 'ostrovy, polostrovy', markSymbol: 'island', transparent: true, sort: true, children: sorted(islandObjects) },
      { label: 'kontinenty, svetadiely', markSymbol: 'island', transparent: true, sort: true, children: sorted(continents) },
      {
        label: 'moria a oceány',
        markSymbol: 'sea',
        children: [
          { label: 'moria', markSymbol: 'sea', sort: true, children: sorted(seaObjects) },
          { label: 'oceány', markSymbol: 'sea', sort: true, children: sorted(oceanObjects) },
          underlay,
          limits,
        ],
      },
      ...(otherSeaObjects.length ? [{ label: 'ostatné moria', markSymbol: 'sea', sort: true, children: sorted(otherSeaObjects) }] : []),
      { label: 'zemepisná sieť', markSymbol: 'legend', children: grid },
      base,
      scale.object,
    ],
  };

  const capitalGroups = [{ label: 'hlavné mestá', question: 'hlavné mesto' }, { label: 'ostatné hlavné mestá', question: 'hlavné mesto' }];
  return {
    key: 'svet',
    mapName: 'svet',
    label: 'Svet',
    width,
    height,
    tree,
    objects: all,
    km: scale.km,
    counts: {
      'štáty': countryObjects.filter((o) => o.testLevel > 0).length,
      'hlavné mestá': mainCapitals.length + otherCapitals.length,
      'ostatné mestá': otherCities.length,
      rieky: riverObjects.length,
      'jazerá': lakeObjects.length,
      'povrchové celky': surfaceObjects.length,
      'ostrovy, polostrovy': islandObjects.length,
      'kontinenty, svetadiely': continents.length,
      moria: seaObjects.length,
      'oceány': oceanObjects.length,
    },
    config: {
      visible: {
        tests: ['kontinenty, svetadiely', 'rieky'],
        distance: ['kontinenty, svetadiely', 'moria a oceány'],
        puzzle: ['kontinenty, svetadiely', 'moria a oceány', 'rieky', 'jazerá'],
      },
      tests: [
        {
          label: 'skúšať všetko',
          groups: [
            { label: 'štáty', question: 'štát' },
            ...capitalGroups,
            { label: 'ostatné mestá', question: 'mesto' },
            { label: 'rieky', question: 'rieku' },
            { label: 'jazerá', question: 'jazero' },
            { label: 'povrchové celky', question: 'povrchový celok' },
            { label: 'kontinenty, svetadiely', question: '' },
            { label: 'moria', question: '' },
            { label: 'oceány', question: '' },
          ],
        },
        { label: 'štáty', groups: [{ label: 'štáty', question: 'štát' }] },
        { label: 'hlavné mestá', groups: capitalGroups.map((g) => ({ ...g, visible: ['štáty'] })) },
        { label: 'mestá', groups: [...capitalGroups, { label: 'ostatné mestá', question: 'mesto' }].map((g) => ({ ...g, visible: ['štáty'] })) },
        { label: 'rieky', visible: ['jazerá'], groups: [{ label: 'rieky', question: 'rieku' }] },
        { label: 'jazerá', visible: ['rieky'], groups: [{ label: 'jazerá', question: 'jazero' }] },
        { label: 'povrchové celky', groups: [{ label: 'povrchové celky', question: 'povrchový celok' }] },
        { label: 'ostrovy, polostrovy', groups: [{ label: 'ostrovy, polostrovy', question: '' }] },
        { label: 'kontinenty, svetadiely', groups: [{ label: 'kontinenty, svetadiely', question: '' }] },
        { label: 'moria a oceány', groups: [{ label: 'moria', question: '' }, { label: 'oceány', question: '' }] },
      ],
      distance: [
        {
          label: 'skúšať všetko',
          groups: [
            ...capitalGroups,
            { label: 'ostatné mestá', question: 'mesto' },
            { label: 'jazerá', question: 'jazero' },
            { label: 'povrchové celky', question: 'povrchový celok' },
          ],
        },
        { label: 'hlavné mestá', groups: capitalGroups },
        { label: 'mestá', groups: [{ label: 'ostatné mestá', question: 'mesto' }] },
        { label: 'jazerá', groups: [{ label: 'jazerá', question: 'jazero' }] },
        { label: 'povrchové celky', groups: [{ label: 'povrchové celky', question: 'povrchový celok' }] },
      ],
      puzzle: [{ label: 'štáty', answer: 'štátov', groups: [{ label: 'štáty', question: 'štát' }] }],
    },
  };
}

