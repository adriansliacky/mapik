/* ------------------------------------------------------------------------- */
/* Continent maps from Natural Earth, with Slovak names from Wikidata.       */
/*                                                                           */
/* Each map keeps the projection type, centre, scale and framing the site    */
/* has always used for it, so the maps open the way people know them (the   */
/* parameters were fitted to where coastline landmarks such as capes and    */
/* country extremes fall in the earlier rendering; no geometry is reused). As */
/* before, only the continent's own land is drawn and the seas fill a map    */
/* sheet bounded by meridians and parallels. Every line is open data.        */
/* ------------------------------------------------------------------------- */

import { capitalDot, graticule, object, oceanUnderlay, scaleBar, uniqueEntities, unsharedOutlines } from './common.mjs';
import {
  albers, bonne, clipLine, clipRing, kmPerUnit, labelPoint, lambertAzimuthal, lineMidpoint, miller, pathData, placed, pointInRing, polyconic, ringArea,
} from './geo.mjs';
import { isMarginalSea } from './seas.mjs';
import { oceanLimits, waterBand } from './water.mjs';
import {
  densify, geoArea, geoLength, loadFeatures, loadLabels, polygonsOf, processAreas, processLines,
} from './ne.mjs';
import { BASE_COLOR, STYLE, hexValue } from './style.mjs';
import { areaPath, linePath } from './write.mjs';
import {
  ISLANDS, SURFACE, continentBorder, countryLevels, isSurface, loadCountries, loadLakes, loadMarine, loadPlaces, loadRegions, loadRivers, rankLevels,
} from './world.mjs';

const sk = new Intl.Collator('sk');
/** Level 1 for the first third (at least three, so every test has easy questions), level 2 for the next. */
const thirds = (n) => [Math.max(Math.min(n, 3), Math.ceil(n / 3)), Math.ceil(n / 3)];

/**
 * Per map: projection (type, parameters, scale and offset on the canvas),
 * the lon/lat box of the map sheet the seas fill, a longitude cut for maps
 * that run across the 180th meridian, and how many objects of each curated
 * kind to pick.
 */
export const CONTINENTS = {
  europa: {
    mapName: 'Európa', label: 'Európa', continent: 'Europe', region: 'Europe', width: 733, height: 662,
    projection: placed(albers({ lon0: 18.75, lat1: 45.41, lat2: 61.79 }), { k: 887.9, tx: 363.6, ty: -304.4 }),
    centre: [18, 52],
    sheet: { x0: -32, y0: 33, x1: 72, y1: 85 },
    gridStep: 10, gridLon: [-40, 80], gridLat: [30, 80],
    extra: { Turkey: 2, Cyprus: 3, Georgia: 0, Armenia: 0, Azerbaijan: 0, Kazakhstan: 0 },
    capitalsAllMain: true,
    border: '#af0000',
    caspian: true,
    quota: { cities: 25, rivers: 18, lakes: 10, surface: 18, islands: 14, seaRank: 6 },
  },
  afrika: {
    mapName: 'Afrika', label: 'Afrika', continent: 'Africa', region: 'Africa', width: 612, height: 653,
    projection: placed(lambertAzimuthal({ lon0: 21.47, lat0: 1.21 }), { k: 463.2, tx: 324.9, ty: 315.8 }),
    centre: [20, 0],
    sheet: { x0: -28, y0: -42, x1: 64, y1: 40 },
    gridStep: 10, gridLon: [-30, 70], gridLat: [-50, 50],
    extra: {},
    cityColor: '#666666',
    quota: { cities: 10, rivers: 10, lakes: 8, surface: 12, islands: 10, seaRank: 4 },
  },
  azia: {
    mapName: 'Ázia', label: 'Ázia', continent: 'Asia', region: 'Asia', width: 730, height: 671,
    projection: placed(lambertAzimuthal({ lon0: 91.24, lat0: 40.78 }), { k: 367.6, tx: 390.1, ty: 355.2 }),
    centre: [90, 40],
    sheet: { x0: 24, y0: -13, x1: 192, y1: 85 },
    cut: { at: -100, shift: 360 },
    gridStep: 20, gridLon: [0, 200], gridLat: [-20, 80],
    extra: { Russia: null },
    border: '#bf4400',
    caspian: true,
    quota: { cities: 16, rivers: 16, lakes: 8, surface: 18, islands: 14, seaRank: 3 },
  },
  severna_amerika: {
    mapName: 'Severná Amerika', label: 'Severná Amerika', continent: 'North America', region: 'North America', width: 656, height: 651,
    projection: placed(bonne({ lon0: -100.63, lat1: 39.47 }), { k: 477.0, tx: 323.3, ty: 383.9 }),
    centre: [-99, 40],
    sheet: { x0: -192, y0: 4, x1: -8, y1: 85 },
    cut: { at: 100, shift: -360 },
    gridStep: 20, gridLon: [-200, 0], gridLat: [0, 80],
    extra: {},
    quota: { cities: 12, rivers: 12, lakes: 10, surface: 10, islands: 12, seaRank: 3 },
  },
  juzna_amerika: {
    mapName: 'Južná Amerika', label: 'Južná Amerika', continent: 'South America', region: 'South America', width: 614, height: 659,
    projection: placed(polyconic({ lon0: -56.8 }), { k: 543.1, tx: 371.3, ty: 126.5 }),
    centre: [-60, -20],
    sheet: { x0: -95, y0: -60, x1: -25, y1: 15 },
    gridStep: 10, gridLon: [-100, -20], gridLat: [-60, 20],
    extra: { France: 0, Panama: 0, 'Costa Rica': 0, 'Trinidad and Tobago': 0 },
    rename: { France: 'Francúzska Guyana' },
    quota: { cities: 8, rivers: 10, lakes: 3, surface: 8, islands: 8, seaRank: 3 },
  },
  australia: {
    mapName: 'Austrália', label: 'Austrália', continent: 'Oceania', region: 'Oceania', width: 843, height: 640,
    projection: placed(miller({ lon0: 76.18 }), { k: 384.2, tx: -198.1, ty: 211.2 }),
    centre: [150, -25],
    sheet: { x0: 105, y0: -52, x1: 232, y1: 32 },
    cut: { at: 0, shift: 360 },
    gridStep: 20, gridLon: [100, 240], gridLat: [-60, 40],
    extra: { Indonesia: 0, 'East Timor': 0, Philippines: 0 },
    australianStates: true,
    quota: { cities: 6, rivers: 4, lakes: 2, surface: 8, islands: 14, seaRank: 3 },
  },
};


/* --- moving shapes across the 180th meridian ----------------------------- */

function cutter(cut) {
  if (!cut) return { rings: (ring) => [ring], line: (line) => [line], point: (p) => p };
  const { at, shift } = cut;
  const moved = shift > 0 ? { x0: -180, x1: at } : { x0: at, x1: 180 };
  const kept = shift > 0 ? { x0: at, x1: 180 } : { x0: -180, x1: at };
  const move = (pts) => pts.map(([lon, lat]) => [lon + shift, lat]);
  const crosses = (pts) => pts.some(([lon]) => (shift > 0 ? lon < at : lon > at));
  return {
    rings(ring) {
      if (!crosses(ring)) return [ring];
      const out = [];
      const a = clipRing(ring, { ...kept, y0: -91, y1: 91 });
      const b = clipRing(ring, { ...moved, y0: -91, y1: 91 });
      if (a.length > 2) out.push(a);
      if (b.length > 2) out.push(move(b));
      return out;
    },
    line(line) {
      if (!crosses(line)) return [line];
      return [
        ...clipLine(line, { ...kept, y0: -91, y1: 91 }),
        ...clipLine(line, { ...moved, y0: -91, y1: 91 }).map(move),
      ];
    },
    point: ([lon, lat]) => ((shift > 0 ? lon < at : lon > at) ? [lon + shift, lat] : [lon, lat]),
  };
}

const movePolygons = (polygons, cut) => polygons.flatMap((poly) => {
  // Holes are rare on cut shapes; keep each outer piece with its holes when nothing is cut.
  const outer = cut.rings(poly[0]);
  if (outer.length === 1 && outer[0] === poly[0]) return [poly];
  return outer.map((r) => [r]);
});

/** Margin of the coloured sea around the convex hull of a continent's land. */
const BAND_KM = 600;

const inBox = ([lon, lat], b) => lon >= b.x0 && lon <= b.x1 && lat >= b.y0 && lat <= b.y1;

/* --- the map ----------------------------------------------------------------- */

export function buildContinent(src, key) {
  const cfg = CONTINENTS[key];
  const { width, height, projection: project } = cfg;
  const labels = loadLabels(src);
  const cut = cutter(cfg.cut);
  const frame = { x0: 0, y0: 0, x1: width, y1: height };
  const onMap = ([x, y]) => x >= 2 && x <= width - 2 && y >= 2 && y <= height - 2;
  const common = { project, width, height };

  /* countries ------------------------------------------------------------- */
  const all = loadCountries(src, labels).filter((c) => c.name);
  const selected = all.filter((c) => (c.continent === cfg.continent && c.admin !== 'Russia' && !(cfg.australianStates && c.admin === 'Australia'))
    || c.admin in cfg.extra || (cfg.continent === 'Europe' && c.admin === 'Russia'));
  // extra: neighbours drawn with the continent; a number fixes their level (0: drawn, not asked).
  const states = selected.filter((c) => c.sovereign && cfg.extra[c.admin] !== 0);
  const level = countryLevels(states, {
    area: [Math.round(states.length * 0.25), Math.round(states.length * 0.35)],
    pop: [Math.round(states.length * 0.2), Math.round(states.length * 0.35)],
  });
  const levelOf = (c) => (c.admin in cfg.extra && cfg.extra[c.admin] !== null ? cfg.extra[c.admin] : c.sovereign ? level.get(c) : 0);

  // The Australian states and territories stand in for Australia itself.
  let ausStates = [];
  if (cfg.australianStates) {
    ausStates = loadFeatures(src, 'ne_50m_admin_1_states_provinces')
      .filter((f) => f.properties.adm0_a3 === 'AUS' && labels.get(f.properties.wikidataid))
      .map((f) => ({
        key: `AUS-${f.properties.wikidataid}`, admin: f.properties.name, name: labels.get(f.properties.wikidataid), polygons: polygonsOf(f.geometry), sovereign: false,
        kind: f.properties.type_en === 'Territory' ? 'teritóriá' : 'spolkové štáty',
      }));
    for (const s of ausStates) s.area = s.polygons.reduce((sum, poly) => sum + geoArea(poly[0]), 0);
  }
  const drawn = [...selected, ...ausStates];
  const shapes = processAreas(drawn.map((c) => ({ key: c.key, polygons: movePolygons(c.polygons, cut) })), { ...common, tolerance: 0.3, minArea: 0.04 });
  const ausLevel = rankLevels(ausStates.filter((s) => s.area > 5000), (s) => s.area, 3, 3);
  const countryObjects = [];
  const ausObjects = [];
  for (const c of drawn) {
    const shape = shapes.get(c.key);
    if (!shape.mark || !onMap(shape.mark)) continue;
    const isAus = c.key.startsWith('AUS-');
    const testLevel = isAus ? (ausLevel.get(c) || 0) : levelOf(c);
    (isAus ? ausObjects : countryObjects).push(object({
      group: isAus ? 'Austrálsky zväz' : 'štáty',
      label: cfg.rename?.[c.admin] || c.name,
      mark: shape.mark,
      testLevel,
      markSymbol: 'region',
      nodeColor: BASE_COLOR,
      visible: true,
      mode: 'replace',
      body: areaPath(pathData(shape.fill, true), STYLE.invisibleFill) + linePath(pathData(shape.outline, false), STYLE.stateBorder),
      z: 12,
      nopuzzle: testLevel === 0 || Math.max(...shape.outer.map((r) => r.length)) < 6,
      extra: isAus ? { kind: c.kind } : undefined,
    }));
  }

  /* coastline: the outline stretches only one drawn country has ------------- */
  const segmentKey = (p, q) => {
    const a = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    const b = `${q[0].toFixed(2)},${q[1].toFixed(2)}`;
    return a < b ? `${a} ${b}` : `${b} ${a}`;
  };
  const counts = new Map();
  const landKeys = drawn.filter((c) => !(cfg.australianStates && c.admin === 'Australia')).map((c) => c.key);
  for (const k of landKeys) {
    for (const line of shapes.get(k).outline) {
      for (let i = 1; i < line.length; i += 1) counts.set(segmentKey(line[i - 1], line[i]), (counts.get(segmentKey(line[i - 1], line[i])) || 0) + 1);
    }
  }
  const coast = [];
  const land = [];
  for (const k of landKeys) {
    land.push(...shapes.get(k).fill);
    for (const line of shapes.get(k).outline) {
      let current = null;
      for (let i = 1; i < line.length; i += 1) {
        if (counts.get(segmentKey(line[i - 1], line[i])) === 1) {
          if (!current) { current = [line[i - 1]]; coast.push(current); }
          current.push(line[i]);
        } else current = null;
      }
    }
  }
  const base = object({
    group: 'pobrežie',
    label: 'pobrežie',
    entity: 'pobrezie',
    mark: [width / 2, height - 20],
    markSymbol: 'legend',
    nodeColor: hexValue('#000000'),
    visible: true,
    mode: null,
    body: `<path d="${pathData(land, true)}" fill="${STYLE.land}"/>${linePath(pathData(coast, false), STYLE.stateBorder)}`,
    z: 5,
    nopuzzle: true,
  });

  /* where things are ------------------------------------------------------- */
  const continentAt = (point) => {
    for (const c of all) {
      if (!c.polygons.some((poly) => pointInRing(point, poly[0]))) continue;
      if (c.admin === 'Russia') return point[0] < 60 && point[0] > 0 ? 'Europe' : 'Asia';
      return c.continent;
    }
    return null;
  };
  const drawnPolygons = drawn.flatMap((c) => c.polygons);
  const onLand = (point) => drawnPolygons.some((poly) => pointInRing(point, poly[0]));

  /* capitals and cities ----------------------------------------------------- */
  const places = loadPlaces(src, labels);
  const stateOf = new Map();
  for (const s of states) for (const a3 of s.a3) stateOf.set(a3, s);
  const capitals = new Map();
  for (const p of places.filter((x) => x.capital)) {
    const s = stateOf.get(p.a3);
    if (s && (!capitals.has(s) || capitals.get(s).pop < p.pop)) capitals.set(s, p);
  }
  const town = (p, group, testLevel, color) => {
    const at = project(cut.point(p.at));
    return object({
      group, label: p.name, mark: at, testLevel, markSymbol: 'town', nodeColor: hexValue(color), visible: true, mode: 'override', body: capitalDot(at, color, 2.8), z: 80,
    });
  };
  const mainCapitals = [];
  const otherCapitals = [];
  for (const [s, p] of capitals) {
    if (!onMap(project(cut.point(p.at)))) continue;
    const l = levelOf(s);
    const main = cfg.capitalsAllMain || l === 1;
    (main ? mainCapitals : otherCapitals).push(town(p, main ? 'hlavné mestá' : 'ostatné hlavné mestá', l, STYLE.capital));
  }
  const taken = [...mainCapitals, ...otherCapitals].map((o) => o.mark);
  const bigCities = [];
  for (const p of places.filter((x) => !x.capital && stateOf.has(x.a3)).sort((a, b) => b.pop - a.pop)) {
    if (bigCities.length >= cfg.quota.cities) break;
    const at = project(cut.point(p.at));
    if (!onMap(at) || taken.some(([x, y]) => Math.hypot(x - at[0], y - at[1]) < 12)) continue;
    taken.push(at);
    bigCities.push(p);
  }
  const cityColor = cfg.cityColor || STYLE.city;
  const cityLevel = rankLevels(bigCities, (p) => p.pop, ...thirds(bigCities.length));
  const otherCities = bigCities.map((p) => town(p, 'ostatné mestá', cityLevel.get(p), cityColor));

  /* rivers ---------------------------------------------------------------- */
  const allRivers = loadRivers(src);
  const rivers = [];
  for (const r of allRivers.filter((x) => x.scalerank <= 6 && x.drawn >= 250).sort((a, b) => b.length - a.length)) {
    if (rivers.length >= cfg.quota.rivers) break;
    const longest = r.lines.reduce((a, b) => (geoLength(b) > geoLength(a) ? b : a));
    if (continentAt(longest[Math.floor(longest.length / 2)]) !== cfg.continent) continue;
    const lines = processLines(r.lines.flatMap((l) => cut.line(densify(l, 0.5))), { ...common, tolerance: 0.3 });
    if (!lines.length) continue;
    rivers.push({ r, lines });
  }
  const riverLevel = rankLevels(rivers, (x) => x.r.length, ...thirds(rivers.length));
  const riverObjects = rivers.map((x) => object({
    group: 'rieky', label: x.r.name, mark: lineMidpoint(x.lines, 0.45), testLevel: riverLevel.get(x), markSymbol: 'river',
    nodeColor: hexValue(STYLE.river), visible: true, mode: 'override', body: linePath(pathData(x.lines, false), { stroke: STYLE.river, width: 0.9 }), z: 22,
  }));

  /* lakes ----------------------------------------------------------------- */
  let lakes = loadLakes(src, labels).filter((l) => l.polygons.some((poly) => poly[0].some((p) => inBox(cut.point(p), cfg.sheet) && continentAt(p) === cfg.continent)));
  if (cfg.caspian) {
    const caspian = loadMarine(src, labels).find((m) => m.name === 'Kaspické more');
    lakes.push({ id: 'caspian', name: caspian.name, polygons: caspian.polygons, area: caspian.polygons.reduce((s, poly) => s + geoArea(poly[0]), 0) });
  }
  lakes = lakes.sort((a, b) => b.area - a.area).slice(0, cfg.quota.lakes);
  const lakeShapes = processAreas(lakes.map((l) => ({ key: l.id, polygons: movePolygons(l.polygons, cut) })), { ...common, tolerance: 0.25, minArea: 0.2 });
  const lakeLevel = rankLevels(lakes, (l) => l.area, ...thirds(lakes.length));
  const lakeObjects = lakes.map((l) => {
    const shape = lakeShapes.get(l.id);
    if (!shape.mark || !onMap(shape.mark)) return null;
    return object({
      group: 'jazerá', label: l.name, mark: shape.mark, testLevel: lakeLevel.get(l), markSymbol: 'lake', nodeColor: hexValue(STYLE.lake.fill), visible: true, mode: 'replace',
      body: areaPath(pathData(shape.fill, true), { fill: STYLE.lake.fill }) + linePath(pathData(shape.outline, false), STYLE.lake), z: 20, nopuzzle: true,
    });
  }).filter(Boolean);

  /* waterfalls ------------------------------------------------------------- */
  const waterfalls = loadFeatures(src, 'ne_10m_geography_regions_points')
    .filter((f) => f.properties.featurecla === 'waterfall' && f.properties.region === cfg.region && labels.get(f.properties.wikidataid))
    .map((f) => {
      const at = project(cut.point(f.geometry.coordinates));
      return object({
        group: 'vodopády', label: labels.get(f.properties.wikidataid), mark: at, testLevel: 1, markSymbol: 'river', nodeColor: hexValue(STYLE.river), visible: true, mode: 'override',
        body: `<path d="M${(at[0] - 3.5).toFixed(1)} ${(at[1] - 3).toFixed(1)}h7l-3.5 6z" fill="${STYLE.river}" stroke="black" stroke-width="0.6"/>`, z: 78, nopuzzle: true,
      });
    }).filter((o) => onMap(o.mark));

  /* surface units and islands ------------------------------------------------ */
  const regions = loadRegions(src, labels).filter((r) => r.region === cfg.region);
  const pickRegions = (list, n) => list
    .filter((r) => r.polygons.some((poly) => poly[0].some((p) => onMap(project(cut.point(p))))))
    .map((r) => ({ ...r, area: r.polygons.reduce((s, poly) => s + geoArea(poly[0]), 0) }))
    .sort((a, b) => a.scalerank - b.scalerank || b.area - a.area)
    .slice(0, n);
  const surface = pickRegions(regions.filter(isSurface), cfg.quota.surface);
  const islands = pickRegions(regions.filter((r) => ISLANDS.has(r.cla)), cfg.quota.islands);
  const regionShapes = processAreas([...surface, ...islands].map((r) => ({ key: r.id, polygons: movePolygons(r.polygons, cut) })), { ...common, tolerance: 0.4, minArea: 1 });
  const regionScore = (r) => -r.scalerank * 1e9 + r.area;
  const surfaceLevel = rankLevels(surface, regionScore, ...thirds(surface.length));
  const islandLevel = rankLevels(islands, regionScore, ...thirds(islands.length));
  const regionObject = (r, group, color, outline, testLevel, z, visible) => {
    const shape = regionShapes.get(r.id);
    if (!shape?.mark || !onMap(shape.mark)) return null;
    return object({
      group, label: r.name, mark: shape.mark, testLevel, markSymbol: group === 'povrchové celky' ? 'geo' : 'island', nodeColor: hexValue(color), visible, mode: 'replace',
      body: areaPath(pathData(shape.fill, true), { fill: color }) + linePath(pathData(shape.outline, false), outline), z, nopuzzle: true,
    });
  };
  const surfaceObjects = surface.map((r) => regionObject(r, 'povrchové celky', STYLE[SURFACE[r.cla]], STYLE.unitOutline, surfaceLevel.get(r), 8, true)).filter(Boolean);
  const islandObjects = islands.map((r) => regionObject(r, 'ostrovy, polostrovy', STYLE.island.fill, STYLE.island, islandLevel.get(r), 9, false)).filter(Boolean);

  /* seas and oceans, clipped to the map sheet --------------------------------- */
  // Water reaches past the sheet to the canvas edges: everything is clipped
  // to a wider lon/lat box and then to the canvas.
  const waterBox = { x0: cfg.sheet.x0 - 30, x1: cfg.sheet.x1 + 30, y0: Math.max(-89, cfg.sheet.y0 - 20), y1: Math.min(89, cfg.sheet.y1 + 20) };
  const marine = loadMarine(src, labels).filter((m) => m.name !== 'Kaspické more' && m.name !== 'Sargasové more');
  const sheetPolygons = (m) => movePolygons(m.polygons, cut)
    .map((poly) => clipRing(poly[0], waterBox))
    .filter((ring) => ring.length > 2)
    .map((ring) => [densify([...ring, ring[0]], 1)]);
  const marineItems = marine
    .filter((m) => m.cla === 'ocean' || (['sea', 'gulf', 'bay', 'channel', 'strait', 'sound'].includes(m.cla) && m.scalerank <= cfg.quota.seaRank))
    // chosen by the sheet, drawn out to the wider box
    .filter((m) => movePolygons(m.polygons, cut).some((poly) => clipRing(poly[0], cfg.sheet).length > 2))
    .map((m) => ({ ...m, shown: m.cla === 'ocean' || isMarginalSea(m, all), polygons: sheetPolygons(m) }))
    .filter((m) => m.polygons.length);
  const marineShapes = processAreas(marineItems.map((m) => ({ key: m.name, polygons: m.polygons })), { ...common, tolerance: 0.4, minArea: 8 });
  const marineArea = (m) => marineShapes.get(m.name).fill.reduce((s, r) => s + Math.abs(ringArea(r)), 0);
  const seasAll = marineItems.filter((m) => m.cla !== 'ocean' && marineShapes.get(m.name).mark && marineArea(m) >= 40);
  // Shown and asked: the enclosed and marginal seas (seas.mjs); the open-ocean
  // ones stay as a hidden layer of their own.
  const seasList = seasAll.filter((m) => m.shown);
  const otherSeas = seasAll.filter((m) => !m.shown);
  const seaLevel = rankLevels(seasList, marineArea, ...thirds(seasList.length));
  // Shown seas drop the outline they share with each other, keeping it where they meet the ocean.
  const seaEdges = new Map(unsharedOutlines(seasList.map((m) => marineShapes.get(m.name).outline)).map((lines, i) => [seasList[i].name, lines]));
  const marineObject = (m, group, color, testLevel, z, visible = true, outline = false) => object({
    group, label: m.name, mark: marineShapes.get(m.name).mark, testLevel, markSymbol: 'sea', nodeColor: hexValue(color), visible, mode: 'replace',
    body: areaPath(pathData(marineShapes.get(m.name).fill, true), { fill: color })
      + (outline ? linePath(pathData(seaEdges.get(m.name) || marineShapes.get(m.name).outline, false), STYLE.seaOutline) : ''),
    z,
    nopuzzle: true,
  });
  // Open water: the whole canvas minus all land on it, of this continent or
  // not (land of other continents stays blank, as on a school map).
  const landOnSheet = [...all.filter((c) => !(cfg.australianStates && c.admin === 'Australia')), ...ausStates].map((c) => ({
    key: `land-${c.key}`,
    polygons: movePolygons(c.polygons, cut).map((poly) => clipRing(poly[0], waterBox)).filter((ring) => ring.length > 2).map((ring) => [densify([...ring, ring[0]], 1)]),
  })).filter((c) => c.polygons.length);
  const waterShapes = processAreas(landOnSheet, { ...common, tolerance: 0.3, minArea: 0 });
  const landHoles = landOnSheet.flatMap((c) => waterShapes.get(c.key).fill);
  const frameRing = [[0, 0], [width, 0], [width, height], [0, height], [0, 0]];
  const underlay = oceanUnderlay({ fill: [frameRing], land: landHoles, width, height, z: 1 });
  const oceanObjects = marineItems.filter((m) => m.cla === 'ocean' && marineShapes.get(m.name).mark && marineArea(m) >= 200).map((m) => marineObject(m, 'oceány', STYLE.ocean, 1, 2));
  const seaObjects = seasList.map((m) => marineObject(m, 'moria', STYLE.sea, seaLevel.get(m), 3, true, true));
  const otherSeaObjects = otherSeas.map((m) => marineObject(m, 'ostatné moria', STYLE.sea, 0, 3, false, true));

  /* continent border, graticule, scale -------------------------------------- */
  const extras = [];
  if (cfg.border) {
    const lines = processLines(continentBorder(loadRegions(src, labels), allRivers, { manych: true }).map((l) => densify(l, 0.5)), { ...common, tolerance: 0.3 });
    if (lines.length) {
      extras.push(object({
        group: 'hranica svetadiela', label: 'hranica svetadiela', entity: 'hranica_svetadiela', mark: lineMidpoint(lines, 0.5), markSymbol: 'legend',
        nodeColor: hexValue(cfg.border), visible: true, mode: 'override', body: linePath(pathData(lines, false), { stroke: cfg.border, width: 1 }), z: 30, nopuzzle: true,
      }));
    }
  }
  const grid = graticule(project, { width, height, step: cfg.gridStep, lonRange: cfg.gridLon, latRange: cfg.gridLat, sample: 0.5, special: true });
  for (const line of grid) line.nodeVisible = 'visible';
  const scale = scaleBar(project, cfg.centre, { width, height, left: 0.04, bottom: 0.05, target: 110 });

  /* the water band and the limits between the oceans ------------------------ */
  // The sea is coloured within BAND_KM of the convex hull of the map's own
  // land, cut by the sheet; outside it a white margin with an outline.
  const sheetRing = densify([[cfg.sheet.x0, cfg.sheet.y0], [cfg.sheet.x1, cfg.sheet.y0], [cfg.sheet.x1, cfg.sheet.y1], [cfg.sheet.x0, cfg.sheet.y1], [cfg.sheet.x0, cfg.sheet.y0]], 0.5).map(project);
  // Small islands survive only as outlines, so the hull takes those points too.
  const hullPoints = landKeys.flatMap((k) => [...shapes.get(k).fill.flat(), ...shapes.get(k).outline.flat()]);
  const band = waterBand({
    land, allLand: landHoles, sheet: [sheetRing], distance: BAND_KM / kmPerUnit(project, cfg.centre), width, height, hullPoints,
  });
  const margin = object({
    group: 'moria a oceány', label: 'okraj mapy', entity: 'okraj_mapy', mark: [width * 0.02, height * 0.02], testLevel: 0, markSymbol: 'legend',
    nodeColor: hexValue('#000000'), visible: true, mode: null, z: 4, nopuzzle: true,
    body: `<path d="${pathData([[[-3, -3], [width + 3, -3], [width + 3, height + 3], [-3, height + 3], [-3, -3]], ...band.rings], true)}" fill="white" fill-rule="evenodd"/>${linePath(pathData(band.outline, false), STYLE.waterEdge)}`,
  });
  const limitLines = oceanLimits().flatMap((l) => cut.line(l)).flatMap((l) => band.waterParts(l.map(project)));
  const limits = limitLines.length ? object({
    group: 'moria a oceány', label: 'hranice oceánov', entity: 'hranice_oceanov', mark: lineMidpoint(limitLines, 0.5), testLevel: 0, markSymbol: 'legend',
    nodeColor: hexValue('#000000'), visible: true, mode: null, z: 4.5, nopuzzle: true,
    body: linePath(pathData(limitLines, false), STYLE.oceanLimit),
  }) : null;

  const objects = uniqueEntities([
    underlay, ...oceanObjects, ...seaObjects, ...otherSeaObjects, margin, ...(limits ? [limits] : []), ...surfaceObjects, ...islandObjects, base, ...countryObjects, ...ausObjects,
    ...lakeObjects, ...riverObjects, ...extras, ...grid, ...waterfalls, ...mainCapitals, ...otherCapitals, ...otherCities, scale.object,
  ]);
  const sorted = (list) => list.slice().sort((a, b) => sk.compare(a.label, b.label));
  const cityChildren = [
    { label: 'hlavné mestá', markSymbol: 'town', sort: true, children: sorted(mainCapitals) },
    ...(otherCapitals.length ? [{ label: 'ostatné hlavné mestá', markSymbol: 'town', sort: true, children: sorted(otherCapitals) }] : []),
    { label: 'ostatné mestá', markSymbol: 'town', sort: true, children: sorted(otherCities) },
  ];
  // The Australian states and territories are their own branch, so tests can
  // name them as what they are instead of as countries.
  const ausKinds = ['spolkové štáty', 'teritóriá'].map((kind) => ({ kind, children: ausObjects.filter((o) => o.kind === kind) })).filter((k) => k.children.length);
  const ausBranch = ausObjects.length
    ? [{ label: 'Austrálsky zväz', markSymbol: 'region', transparent: true, children: ausKinds.map((k) => ({ label: k.kind, markSymbol: 'region', transparent: true, sort: true, children: sorted(k.children) })) }]
    : [];
  // Asked by name alone: one group mixes states and territories, and the
  // decoys of Vyskúšaj sa! come from the same group.
  const ausGroups = ausObjects.some((o) => o.testLevel > 0) ? [{ label: 'Austrálsky zväz', question: '' }] : [];
  const stateLayers = ausObjects.length ? ['štáty', 'Austrálsky zväz'] : ['štáty'];
  const tree = {
    label: cfg.mapName,
    children: [
      { label: 'štáty', markSymbol: 'region', transparent: true, sort: true, children: sorted(countryObjects) },
      ...ausBranch,
      { label: 'mestá', markSymbol: 'town', children: cityChildren },
      { label: 'jazerá', markSymbol: 'lake', sort: true, children: sorted(lakeObjects) },
      ...(waterfalls.length ? [{ label: 'vodopády', markSymbol: 'river', sort: true, children: sorted(waterfalls) }] : []),
      { label: 'rieky', markSymbol: 'river', sort: true, children: sorted(riverObjects) },
      { label: 'povrchové celky', markSymbol: 'geo', transparent: true, sort: true, children: sorted(surfaceObjects) },
      { label: 'ostrovy, polostrovy', markSymbol: 'island', transparent: true, sort: true, children: sorted(islandObjects) },
      {
        label: 'moria a oceány',
        markSymbol: 'sea',
        children: [
          { label: 'moria', markSymbol: 'sea', sort: true, children: sorted(seaObjects) },
          { label: 'oceány', markSymbol: 'sea', sort: true, children: sorted(oceanObjects) },
          underlay,
          margin,
          ...(limits ? [limits] : []),
        ],
      },
      ...(otherSeaObjects.length ? [{ label: 'ostatné moria', markSymbol: 'sea', sort: true, children: sorted(otherSeaObjects) }] : []),
      ...extras,
      base,
      { label: 'zemepisná sieť', markSymbol: 'legend', children: grid },
      scale.object,
    ],
  };

  const capitalGroups = [{ label: 'hlavné mestá', question: 'hlavné mesto' }, ...(otherCapitals.length ? [{ label: 'ostatné hlavné mestá', question: 'hlavné mesto' }] : [])];
  const withStates = (groups) => groups.map((g) => ({ ...g, visible: stateLayers }));
  const waterfallGroup = waterfalls.length ? [{ label: 'vodopády', question: '' }] : [];
  const tests = [
    {
      label: 'skúšať všetko',
      groups: [
        { label: 'štáty', question: 'štát' }, ...ausGroups, ...withStates(capitalGroups), ...withStates([{ label: 'ostatné mestá', question: 'mesto' }]),
        { label: 'rieky', question: 'rieku' }, { label: 'jazerá', question: 'jazero' }, ...waterfallGroup,
        { label: 'povrchové celky', question: 'povrchový celok' }, { label: 'moria', question: '' }, { label: 'oceány', question: '' },
      ],
    },
    { label: 'štáty', groups: [{ label: 'štáty', question: 'štát' }, ...ausGroups] },
    { label: 'hlavné mestá', groups: withStates(capitalGroups) },
    { label: 'mestá', groups: withStates([...capitalGroups, { label: 'ostatné mestá', question: 'mesto' }]) },
    ...(riverObjects.length >= 3 ? [{ label: 'rieky', groups: [{ label: 'rieky', question: 'rieku' }] }] : []),
    ...(lakeObjects.length >= 3 ? [{ label: 'jazerá', groups: [{ label: 'jazerá', question: 'jazero' }] }] : []),
    { label: 'povrchové celky', groups: [{ label: 'povrchové celky', question: 'povrchový celok' }] },
    { label: 'ostrovy, polostrovy', groups: [{ label: 'ostrovy, polostrovy', question: '' }] },
    { label: 'moria a oceány', groups: [{ label: 'moria', question: '' }, { label: 'oceány', question: '' }] },
  ];
  const distance = key === 'australia' ? null : [
    {
      label: 'skúšať všetko',
      groups: [...capitalGroups, { label: 'ostatné mestá', question: 'mesto' }, { label: 'jazerá', question: 'jazero' }, { label: 'povrchové celky', question: 'povrchový celok' }],
    },
    { label: 'hlavné mestá', groups: capitalGroups },
    { label: 'mestá', groups: [...capitalGroups, { label: 'ostatné mestá', question: 'mesto' }] },
    ...(lakeObjects.length >= 3 ? [{ label: 'jazerá', groups: [{ label: 'jazerá', question: 'jazero' }] }] : []),
    { label: 'povrchové celky', groups: [{ label: 'povrchové celky', question: 'povrchový celok' }] },
  ];

  return {
    key,
    mapName: cfg.mapName,
    label: cfg.label,
    width,
    height,
    tree,
    objects,
    km: scale.km,
    counts: {
      'štáty': countryObjects.filter((o) => o.testLevel > 0).length,
      'Austrálsky zväz': ausObjects.length,
      'hlavné mestá': mainCapitals.length + otherCapitals.length,
      'ostatné mestá': otherCities.length,
      rieky: riverObjects.length,
      'jazerá': lakeObjects.length,
      'vodopády': waterfalls.length,
      'povrchové celky': surfaceObjects.length,
      'ostrovy, polostrovy': islandObjects.length,
      moria: seaObjects.length,
      'oceány': oceanObjects.length,
    },
    config: {
      visible: {
        tests: ['pobrežie', 'rieky'],
        distance: ['pobrežie', 'moria a oceány', ...(cfg.border ? ['hranica svetadiela'] : [])],
        puzzle: ['pobrežie', 'moria a oceány', 'rieky', 'jazerá'],
      },
      tests,
      distance,
      puzzle: [
        { label: 'štáty', answer: 'štátov', groups: [{ label: 'štáty', question: 'štát' }] },
        ...(ausGroups.length ? [{ label: 'Austrálsky zväz', answer: 'území', groups: ausGroups }] : []),
      ],
    },
  };
}
