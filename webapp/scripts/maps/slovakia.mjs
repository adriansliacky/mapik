/* ------------------------------------------------------------------------- */
/* Slovakia: OpenStreetMap boundaries, rivers, reservoirs and protected      */
/* areas; Wikidata towns and geomorphological units.                         */
/* ------------------------------------------------------------------------- */

import path from 'node:path';
import { RESERVOIRS, RIVERS } from '../../js/rivers-core.js';
import { SLOVAKIA } from './catalog.mjs';
import {
  bounds, clipLine, clipLineToRings, fitProjection, labelPoint, lambertConic, lineLength,
  lineMidpoint, pathData, pointInRings, ringArea, round1, simplifyLine,
} from './geo.mjs';
import { areaRings, indexOsm, mergeIndexes, relationRingItems, ringsFromItems, waterwayLines, wayPoints } from './osm.mjs';
import { dot, graticule, object, readJson, scaleBar, triangle, uniqueEntities } from './common.mjs';
import { BASE_COLOR, STYLE, hexValue } from './style.mjs';
import { areaPath, linePath } from './write.mjs';

export const WIDTH = 993;
export const HEIGHT = 520;
const TOLERANCE = 0.25; // map units; one unit is about 0.43 km
const sk = new Intl.Collator('sk');

const parsePoint = (wkt) => wkt.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi).slice(0, 2).map(Number);

/** "NP Malá Fatra" -> "Národný park Malá Fatra", "Chránená krajinná oblasť X" -> "CHKO X". */
function protectedName(tags) {
  const name = (tags['name:sk'] || tags.name || '').trim();
  return name
    .replace(/^NP\s+/, 'Národný park ')
    .replace(/^Chránená krajinná oblasť\s+/, 'CHKO ')
    .replace(/^Národný park Pieninský.*$/, 'Pieninský národný park');
}

/**
 * Splits the closed border ring into the stretches that follow a river
 * (every vertex within RIVER_GAP of a river line, over at least RIVER_MIN)
 * and the rest. Returns [{ river: false, lines }, { river: true, lines }].
 */
const RIVER_GAP = 1.6; // map units, about 700 m
const RIVER_MIN = 12; // shorter stretches are river crossings, not a river border
function borderLines(ring, riverLines) {
  const segments = [];
  for (const line of riverLines) for (let i = 1; i < line.length; i += 1) segments.push([line[i - 1], line[i]]);
  const distance = ([px, py]) => {
    let best = Infinity;
    for (const [[ax, ay], [bx, by]] of segments) {
      if (Math.min(ax, bx) - best > px || Math.max(ax, bx) + best < px || Math.min(ay, by) - best > py || Math.max(ay, by) + best < py) continue;
      const dx = bx - ax;
      const dy = by - ay;
      const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return best;
  };
  const points = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring.slice();
  const n = points.length;
  const near = points.map((p) => distance(p) <= RIVER_GAP);
  // Runs of equal kind around the ring; short river runs are crossings.
  const runs = () => {
    const start = near.findIndex((v, i) => v !== near[(i + n - 1) % n]);
    if (start < 0) return [{ from: 0, count: n, river: near[0] }];
    const out = [];
    for (let k = 0; k < n; k += 1) {
      const i = (start + k) % n;
      if (k === 0 || near[i] !== near[(i + n - 1) % n]) out.push({ from: i, count: 0, river: near[i] });
      out[out.length - 1].count += 1;
    }
    return out;
  };
  const runLength = ({ from, count }) => {
    let s = 0;
    for (let k = 1; k <= count; k += 1) {
      const a = points[(from + k - 1) % n];
      const b = points[(from + k) % n];
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return s;
  };
  for (const run of runs()) if (run.river && runLength(run) < RIVER_MIN) for (let k = 0; k < run.count; k += 1) near[(run.from + k) % n] = false;
  const lines = { false: [], true: [] };
  for (const run of runs()) {
    const line = [];
    for (let k = 0; k <= run.count; k += 1) line.push(points[(run.from + k) % n]);
    lines[run.river].push(line);
  }
  return [{ river: false, lines: lines.false }, { river: true, lines: lines.true }];
}

export function buildSlovakia(src) {
  const admin = indexOsm(readJson(path.join(src, 'osm', 'slovakia-admin.json')));
  const okresIndex = indexOsm(readJson(path.join(src, 'osm', 'slovakia-okresy.json')));
  const index = mergeIndexes(admin, okresIndex);
  const protectedIndex = indexOsm(readJson(path.join(src, 'osm', 'slovakia-protected.json')));
  const riverIndex = indexOsm(readJson(path.join(src, 'osm', 'slovakia-rivers.json')));
  const waterIndex = indexOsm(readJson(path.join(src, 'osm', 'slovakia-reservoirs.json')));

  const borderItems = relationRingItems(index, SLOVAKIA.border);
  const borderGeo = ringsFromItems(borderItems.outer, (w) => wayPoints(index, w));
  const raw = lambertConic({ lon0: 19.5, lat0: 48.7, lat1: 48.0, lat2: 49.2 });
  const project = fitProjection(raw, { width: WIDTH, height: HEIGHT, extent: borderGeo.flat(), pad: 12 });
  const frame = { x0: 0, y0: 0, x1: WIDTH, y1: HEIGHT };

  // Every way is simplified once, so shared edges stay identical everywhere.
  const wayCache = new Map();
  const simplifiedWay = (id) => {
    if (!wayCache.has(id)) wayCache.set(id, simplifyLine(wayPoints(index, id).map(project), TOLERANCE));
    return wayCache.get(id);
  };
  const borderRings = ringsFromItems(borderItems.outer, simplifiedWay);
  const borderRing = borderRings.reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a));
  const borderWays = new Set(borderItems.outer.flat().map((item) => item.way));

  /** Lines of a ring set without the stretches on the national border. */
  const innerLines = (itemRings) => {
    const lines = [];
    for (const items of itemRings) {
      let current = null;
      for (const { way, reversed } of items) {
        if (borderWays.has(way)) { current = null; continue; }
        let pts = simplifiedWay(way);
        if (reversed) pts = pts.slice().reverse();
        if (!current) { current = pts.slice(); lines.push(current); } else current.push(...pts.slice(1));
      }
    }
    return lines;
  };

  const objects = [];

  /* --- border ------------------------------------------------------------ */
  objects.push(object({
    group: 'hranica SR',
    label: 'hranica SR',
    entity: 'hranica_SR',
    mark: labelPoint([borderRing], 2),
    markSymbol: 'legend',
    nodeColor: hexValue(STYLE.slovakiaBorder.stroke),
    visible: true,
    mode: null,
    body: '', // drawn once the rivers are known, see below
    z: 0,
    nopuzzle: true,
  }));
  const scale = scaleBar(project, [19.5, 48.7], { width: WIDTH, height: HEIGHT });
  objects.push(scale.object);

  /* --- towns (Wikidata) -------------------------------------------------- */
  const towns = new Map();
  for (const row of readJson(path.join(src, 'wikidata', 'slovakia-towns.json'))) {
    let t = towns.get(row.x);
    if (!t) towns.set(row.x, (t = { id: row.x, name: row.name, coords: new Set(), pops: [], seat: false }));
    if (row.coord) t.coords.add(row.coord);
    if (row.pop) t.pops.push({ pop: Number(row.pop), date: row.popDate || '' });
    if (row.seatOf) t.seat = true;
  }
  for (const t of towns.values()) {
    t.pops.sort((a, b) => (a.date === b.date ? b.pop - a.pop : a.date < b.date ? 1 : -1));
    t.pop = t.pops[0]?.pop || 0;
    t.geo = parsePoint([...t.coords].sort()[0]);
  }
  const seats = [...towns.values()].filter((t) => t.seat);
  const others = [...towns.values()].filter((t) => !t.seat && t.pop > 0).sort((a, b) => b.pop - a.pop);
  const chosenTowns = [...seats, ...others.slice(0, SLOVAKIA.cityCount - seats.length)];
  if (chosenTowns.length !== SLOVAKIA.cityCount) throw new Error(`Expected ${SLOVAKIA.cityCount} towns, got ${chosenTowns.length}`);
  // Levels by population rank: the 12 largest towns are easy, the next 37 medium,
  // the rest hard, so the quick game keeps pools of 12, 49 and 74 towns.
  const rank = new Map([...chosenTowns].sort((a, b) => b.pop - a.pop).map((t, i) => [t, i]));
  const townLevel = (t) => (rank.get(t) < 12 ? 1 : rank.get(t) < 49 ? 2 : 3);
  const cities = chosenTowns.map((t) => {
    const at = project(t.geo);
    return object({
      group: 'mestá',
      label: t.name,
      mark: at,
      testLevel: townLevel(t),
      markSymbol: 'town',
      nodeColor: hexValue(STYLE.slovakTown),
      visible: false,
      mode: 'override',
      body: dot(at, STYLE.slovakTown, townLevel(t) === 1 ? 3.4 : 2.5),
      z: 80,
      extra: { pop: t.pop },
    });
  });

  /* --- kraje and okresy -------------------------------------------------- */
  const kraje = SLOVAKIA.kraje.map((id) => {
    const items = relationRingItems(index, id);
    const rings = ringsFromItems(items.outer, simplifiedWay);
    const name = items.tags['name:sk'] || items.tags.name;
    return object({
      group: 'VÚC',
      label: name,
      mark: labelPoint(rings, 1),
      testLevel: 1,
      markSymbol: 'region',
      nodeColor: BASE_COLOR,
      visible: false,
      mode: 'replace',
      body: areaPath(pathData(rings, true), { ...STYLE.invisibleFill })
        + linePath(pathData(innerLines(items.outer), false), STYLE.kraj),
      z: 12,
      extra: { rings },
    });
  });
  const okresRelations = [...okresIndex.relations.values()]
    .filter((r) => r.tags?.admin_level === '6' && /^okres /.test(r.tags.name || ''));
  if (okresRelations.length !== 79) throw new Error(`Expected 79 okresy, got ${okresRelations.length}`);
  const okresy = okresRelations.map((rel) => {
    const items = relationRingItems(index, rel.id);
    const rings = ringsFromItems(items.outer, simplifiedWay);
    const name = (rel.tags['name:sk'] || rel.tags.name).trim();
    const inside = cities.filter((c) => pointInRings(c.mark, rings)).map((c) => c.testLevel);
    const small = bounds(rings).width < 25;
    const level = small ? 3 : inside.length ? Math.min(...inside) : 3;
    return object({
      group: 'okresy',
      label: name,
      entity: `okresy_${name.replace(/^okres\s+/, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_')}`,
      mark: labelPoint(rings, 0.5),
      testLevel: level,
      markSymbol: 'district',
      nodeColor: BASE_COLOR,
      visible: false,
      mode: 'replace',
      body: areaPath(pathData(rings, true), { ...STYLE.invisibleFill })
        + linePath(pathData(innerLines(items.outer), false), STYLE.okres),
      z: 10,
    });
  });

  /* --- protected areas --------------------------------------------------- */
  const protectedArea = (id, kind) => {
    const { outer, inner, tags } = areaRings(protectedIndex, 'relation', id);
    const rings = [...outer, ...inner].map((ring) => simplifyLine(ring.map(project), TOLERANCE)).filter((r) => r.length > 3);
    const style = kind === 'NP' ? STYLE.nationalPark : STYLE.landscapeArea;
    return object({
      group: 'chránené územie',
      label: protectedName(tags),
      mark: labelPoint(rings.slice(0, outer.length), 0.5),
      markSymbol: 'reservation',
      nodeColor: BASE_COLOR,
      visible: false,
      mode: 'replace',
      body: areaPath(pathData(rings, true), style),
      z: kind === 'NP' ? 21 : 20,
      extra: { area: rings.slice(0, outer.length).reduce((s, r) => s + Math.abs(ringArea(r)), 0) },
    });
  };
  // Larger areas are easier to find: grade each kind by its size.
  const gradeBySize = (list, easy, medium) => {
    [...list].sort((a, b) => b.area - a.area).forEach((o, i) => { o.testLevel = i < easy ? 1 : i < easy + medium ? 2 : 3; });
    return list;
  };
  const parks = gradeBySize(SLOVAKIA.nationalParks.map((id) => protectedArea(id, 'NP')), 5, 4);
  const landscape = gradeBySize(SLOVAKIA.landscapeAreas.map((id) => protectedArea(id, 'CHKO')), 5, 5);

  /* --- rivers ------------------------------------------------------------ */
  const riverLines = {};
  for (const river of RIVERS) {
    const lines = [];
    for (const relationId of SLOVAKIA.rivers[river.id]) {
      for (const line of waterwayLines(riverIndex, relationId)) {
        const rough = simplifyLine(line.map(project), 0.1);
        for (const piece of clipLineToRings(rough, [borderRing], 4)) {
          for (const inFrame of clipLine(piece, frame)) {
            const simple = simplifyLine(inFrame, 0.3);
            if (lineLength(simple) > 2) lines.push(simple);
          }
        }
      }
    }
    if (!lines.length) throw new Error(`No geometry for river ${river.id}`);
    riverLines[river.id] = lines;
  }
  // The border: dashed over land, solid where it follows one of the rivers.
  objects[0].body = `<path d="${pathData([borderRing], true)}" fill="${STYLE.land}"/>`
    + borderLines(borderRing, Object.values(riverLines).flat()).map(({ river, lines }) => (lines.length
      ? linePath(pathData(lines, false), river ? STYLE.slovakiaRiverBorder : STYLE.slovakiaBorder) : '')).join('');
  const riverRank = RIVERS.map((r) => r.id)
    .sort((a, b) => riverLines[b].reduce((s, l) => s + lineLength(l), 0) - riverLines[a].reduce((s, l) => s + lineLength(l), 0));
  const riverLevel = (id) => (riverRank.indexOf(id) < 12 ? 1 : riverRank.indexOf(id) < 24 ? 2 : 3);
  const rivers = RIVERS.map((river) => {
    const lines = riverLines[river.id];
    const width = river.id === 'dunaj' ? 1.3 : 0.9;
    return object({
      group: 'rieky',
      label: river.name,
      mark: lineMidpoint(lines),
      testLevel: riverLevel(river.id),
      markSymbol: 'river',
      nodeColor: hexValue(STYLE.river),
      visible: true,
      mode: 'override',
      body: linePath(pathData(lines, false), { stroke: STYLE.river, width }),
      z: 50,
      extra: { riverId: river.id },
    });
  });

  /* --- reservoirs -------------------------------------------------------- */
  const reservoirShapes = {};
  for (const item of RESERVOIRS) {
    const [type, id] = SLOVAKIA.reservoirs[item.id];
    const { outer, inner } = areaRings(waterIndex, type, id);
    const shape = [...outer, ...inner].map((ring) => simplifyLine(ring.map(project), 0.12)).filter((r) => r.length > 3);
    const outerShape = shape.slice(0, outer.length);
    reservoirShapes[item.id] = { shape, outer: outerShape, area: outerShape.reduce((s, r) => s + Math.abs(ringArea(r)), 0) };
  }
  const reservoirRank = RESERVOIRS.map((r) => r.id).sort((a, b) => reservoirShapes[b].area - reservoirShapes[a].area);
  const reservoirLevel = (id) => (reservoirRank.indexOf(id) < 6 ? 1 : reservoirRank.indexOf(id) < 11 ? 2 : 3);
  const reservoirs = RESERVOIRS.map((item) => {
    const { shape, outer } = reservoirShapes[item.id];
    const at = labelPoint(outer, 0.05);
    reservoirShapes[item.id].at = at;
    return object({
      group: 'vodné nádrže',
      label: item.name,
      mark: at,
      testLevel: reservoirLevel(item.id),
      markSymbol: 'lake',
      nodeColor: BASE_COLOR,
      visible: true,
      mode: 'replace',
      body: areaPath(pathData(shape, true), STYLE.reservoir),
      z: 55,
      extra: { reservoirId: item.id },
    });
  });

  /* --- geomorphological units (points) ----------------------------------- */
  /** The nearest point a few units inside the border, for a point close outside it. */
  const insideBorder = (p) => {
    let best = null;
    for (let i = 1; i < borderRing.length; i += 1) {
      const [ax, ay] = borderRing[i - 1];
      const [bx, by] = borderRing[i];
      const dx = bx - ax; const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      const s = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2));
      const q = [ax + s * dx, ay + s * dy];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (!best || d < best.d) best = { d, q };
    }
    if (!best || best.d > 30) return null;
    const ux = (best.q[0] - p[0]) / (best.d || 1);
    const uy = (best.q[1] - p[1]) / (best.d || 1);
    for (const step of [6, 10, 15]) {
      const inside = [best.q[0] + ux * step, best.q[1] + uy * step];
      if (pointInRings(inside, [borderRing])) return inside;
    }
    return null;
  };
  const unitRows = readJson(path.join(src, 'wikidata', 'slovakia-units.json'));
  const units = [];
  const missingUnits = [];
  for (const [level, name, qid] of SLOVAKIA.units) {
    const coords = unitRows.filter((r) => r.x === qid && r.coord).map((r) => parsePoint(r.coord));
    if (!coords.length) { missingUnits.push(name); continue; }
    // Prefer a published point inside Slovakia; a unit that straddles the
    // border may only have one on the other side, so pull it just inside.
    const points = coords.map(project);
    let at = points.find((p) => pointInRings(p, [borderRing])) || insideBorder(points[0]);
    if (!at) { missingUnits.push(name); continue; }
    units.push(object({
      group: 'geomorfologické celky',
      label: name,
      mark: at,
      testLevel: level,
      markSymbol: 'geo',
      nodeColor: hexValue(STYLE.unit),
      visible: false,
      mode: 'override',
      body: triangle(at, STYLE.unit, 5),
      z: 70,
    }));
  }

  /* --- graticule ---------------------------------------------------------- */
  const grid = graticule(project, {
    width: WIDTH, height: HEIGHT, step: 1, lonRange: [15.5, 23.5], latRange: [47, 50.3], sample: 0.05, special: false, testLevels: false,
  });

  const all = uniqueEntities([...objects, ...cities, ...kraje, ...okresy, ...parks, ...landscape, ...rivers, ...reservoirs, ...units, ...grid]);
  const byName = (a, b) => sk.compare(a.label, b.label);
  const tree = {
    label: 'Slovensko',
    children: [
      { label: 'vodné nádrže', markSymbol: 'lake', nodeColor: hexValue(STYLE.reservoir.fill), transparent: true, sort: true, children: reservoirs.slice().sort(byName) },
      { label: 'rieky', markSymbol: 'river', sort: true, children: rivers.slice().sort(byName) },
      { label: 'VÚC', markSymbol: 'region', nodeColor: hexValue(STYLE.kraj.stroke), transparent: true, sort: true, children: kraje.slice().sort(byName) },
      { label: 'okresy', markSymbol: 'district', nodeColor: hexValue(STYLE.okres.stroke), transparent: true, sort: true, children: okresy.slice().sort(byName) },
      {
        label: 'chránené územie',
        markSymbol: 'reservation',
        transparent: true,
        children: [
          { label: 'NP', markSymbol: 'reservation', nodeColor: hexValue(STYLE.nationalPark.fill), transparent: true, sort: true, children: parks.slice().sort(byName) },
          { label: 'CHKO', markSymbol: 'reservation', nodeColor: hexValue(STYLE.landscapeArea.fill), transparent: true, sort: true, children: landscape.slice().sort(byName) },
        ],
      },
      { label: 'geomorfologické celky', markSymbol: 'geo', sort: true, children: units.slice().sort(byName) },
      { label: 'mestá', markSymbol: 'town', sort: true, children: cities.slice().sort(byName) },
      { label: 'zemepisná sieť', markSymbol: 'legend', children: grid },
      objects[0],
      scale.object,
    ],
  };

  const blind = {
    width: WIDTH,
    height: HEIGHT,
    border: borderRing.map(([x, y]) => [round1(x), round1(y)]),
    rivers: Object.fromEntries(RIVERS.map((r) => [r.id, riverLines[r.id].map((l) => l.map(([x, y]) => [round1(x), round1(y)]))])),
    reservoirs: Object.fromEntries(RESERVOIRS.map((r) => {
      const { at, shape } = reservoirShapes[r.id];
      return [r.id, { at: [round1(at[0]), round1(at[1])], shape: shape.map((ring) => ring.map(([x, y]) => [round1(x), round1(y)])) }];
    })),
  };

  return {
    key: 'slovensko',
    mapName: 'Slovensko',
    label: 'Slovensko',
    width: WIDTH,
    height: HEIGHT,
    tree,
    objects: all,
    km: scale.km,
    missing: missingUnits.map((n) => `geomorfologický celok ${n}`),
    blind,
    cities: cities.map((c) => ({ label: c.label, x: c.mark[0], y: c.mark[1], level: String(c.testLevel), entity: c.entity })).sort((a, b) => sk.compare(a.label, b.label)),
    vucLines: kraje.map((k) => k.body.match(/<path d="([^"]*)" fill="none"/)?.[1]).filter(Boolean),
    config: {
      visible: { tests: ['hranica SR'], distance: ['hranica SR', 'rieky'] },
      tests: [
        {
          label: 'skúšať všetko',
          groups: [
            { label: 'vodné nádrže', question: 'vodnú nádrž', visible: ['rieky'] },
            { label: 'rieky', question: 'rieku' },
            { label: 'VÚC', question: '' },
            { label: 'okresy', question: '', visible: ['VÚC'] },
            { label: 'chránené územie', question: '' },
            { label: 'geomorfologické celky', question: 'geomorfologický celok' },
            { label: 'mestá', question: 'mesto', visible: ['rieky', 'VÚC'] },
          ],
        },
        { label: 'vodné nádrže', visible: ['rieky'], groups: [{ label: 'vodné nádrže', question: 'vodnú nádrž' }] },
        { label: 'rieky', groups: [{ label: 'rieky', question: 'rieku' }] },
        { label: 'vyššie územné celky', groups: [{ label: 'VÚC', question: '' }] },
        { label: 'okresy', visible: ['VÚC'], groups: [{ label: 'okresy', question: '' }] },
        { label: 'chránené územia', groups: [{ label: 'chránené územie', question: '' }] },
        { label: 'chránené krajinné oblasti', groups: [{ label: 'CHKO', question: '' }] },
        { label: 'geomorfologické celky', visible: ['rieky'], groups: [{ label: 'geomorfologické celky', question: 'geomorfologický celok' }] },
        { label: 'mestá', visible: ['rieky', 'VÚC'], groups: [{ label: 'mestá', question: 'mesto' }] },
      ],
      distance: [
        {
          label: 'skúšať všetko',
          groups: [
            { label: 'mestá', question: 'mesto' },
            { label: 'vodné nádrže', question: 'vodnú nádrž' },
            { label: 'geomorfologické celky', question: 'geomorfologický celok' },
            { label: 'chránené územie', question: '' },
          ],
        },
        { label: 'mestá', groups: [{ label: 'mestá', question: 'mesto' }] },
        { label: 'vodné nádrže', groups: [{ label: 'vodné nádrže', question: 'vodnú nádrž' }] },
        { label: 'geomorfologické celky', groups: [{ label: 'geomorfologické celky', question: 'geomorfologický celok' }] },
        { label: 'chránené územia', groups: [{ label: 'chránené územie', question: '' }] },
      ],
      puzzle: null,
    },
  };
}
