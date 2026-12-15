/* ------------------------------------------------------------------------- */
/* Pieces every map shares: graticule, scale bar, point symbols, objects.    */
/* ------------------------------------------------------------------------- */

import fs from 'node:fs';
import path from 'node:path';
import { clipLine, kmPerUnit, pathData, pointInRings, round1 } from './geo.mjs';
import { STYLE, hexValue } from './style.mjs';
import { areaPath, linePath, slug, xmlEscape } from './write.mjs';

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeFile(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return text.length;
}

/** Map object for the .mef tree plus its scene body. */
export function object({ group, label, markLabel, mark, testLevel = 0, markSymbol, nodeColor, visible, mode, body, z = 0, nopuzzle = false, entity, extra }) {
  return {
    label,
    markLabel: markLabel || label,
    entity: entity || `${slug(group)}_${slug(label)}`,
    mark: [round1(mark[0]), round1(mark[1])],
    testLevel,
    markSymbol,
    nodeColor,
    nodeVisible: visible ? 'visible' : 'hidden',
    mode,
    body,
    z,
    nopuzzle,
    ...extra,
  };
}

/**
 * The open water under the named seas and oceans. Natural Earth's marine
 * polygons do not tile the sea, so without this the page shows through the
 * gaps between them. It sits in the "moria a oceány" branch beside the
 * "moria" and "oceány" groups: shown with that layer, never asked. `fill` is
 * the projected rings of the area (the whole frame or the map sheet) and
 * `land` the land rings inside it, cut out by the even-odd fill so land
 * stays blank; the marker goes on the first water point from the bottom-left.
 */
export function oceanUnderlay({ fill, land, width, height, z = 0 }) {
  let mark = [width * 0.03, height * 0.97];
  search: for (let i = 1; i < 40; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      const p = [width * (0.03 + 0.024 * j), height * (0.97 - 0.024 * (i - j))];
      if (pointInRings(p, fill) && !land.some((ring) => pointInRings(p, [ring]))) { mark = p; break search; }
    }
  }
  return object({
    group: 'moria a oceány',
    label: 'svetový oceán',
    entity: 'svetovy_ocean',
    mark,
    testLevel: 0,
    markSymbol: 'sea',
    nodeColor: hexValue(STYLE.ocean),
    visible: true,
    mode: 'replace',
    body: areaPath(pathData([...fill, ...land], true), { fill: STYLE.ocean }),
    z,
    nopuzzle: true,
  });
}

/** Gives every object a unique entity id by numbering repeats. */
export function uniqueEntities(objects) {
  const seen = new Map();
  for (const o of objects) {
    const n = seen.get(o.entity) || 0;
    seen.set(o.entity, n + 1);
    if (n) o.entity = `${o.entity}_${n + 1}`;
  }
  return objects;
}

/* --- point symbols (override mode: hex colours change, "white" stays) --- */

export function dot([x, y], color, r = 2.6) {
  return `<circle cx="${round1(x)}" cy="${round1(y)}" r="${r}" fill="${color}" stroke="white" stroke-width="1"/>`;
}

/** A capital: a coloured dot with a dark ring (named colours survive recolouring). */
export function capitalDot([x, y], color, r = 3.2) {
  return `<circle cx="${round1(x)}" cy="${round1(y)}" r="${r}" fill="${color}" stroke="black" stroke-width="0.8"/>`;
}

/** A town on a continent map: grey with a dark ring. */
export function townDot([x, y], color, r = 2.4) {
  return `<circle cx="${round1(x)}" cy="${round1(y)}" r="${r}" fill="${color}" stroke="black" stroke-width="0.6"/>`;
}

export function triangle([x, y], color, size = 4) {
  const h = size * 0.9;
  return `<path d="M${round1(x)} ${round1(y - h * 0.66)}l${round1(size / 2)} ${round1(h)}h${round1(-size)}z" fill="${color}" stroke="white" stroke-width="0.8"/>`;
}

/* --- graticule ----------------------------------------------------------- */

const ordinal = (raw, positive, negative) => {
  const value = raw > 180 ? raw - 360 : raw < -180 ? raw + 360 : raw;
  return `${Math.abs(value)}° ${value >= 0 ? positive : negative}`;
};

/** Names of the special parallels and meridians, in Slovak. */
const SPECIAL = {
  lat: [
    [0, 'rovník'],
    [23.44, 'obratník Raka'],
    [-23.44, 'obratník Kozorožca'],
    [66.56, 'severná polárna kružnica'],
    [-66.56, 'južná polárna kružnica'],
  ],
  lon: [[0, 'nultý poludník'], [180, '180. poludník']],
};

/**
 * Graticule objects: parallels and meridians every `step` degrees inside
 * the frame, plus the named lines (equator, tropics, polar circles).
 */
export function graticule(project, { width, height, step, lonRange, latRange, sample = 0.5, special = true, testLevels = true }) {
  const rect = { x0: 0, y0: 0, x1: width, y1: height };
  const lines = [];
  const add = (kind, value, label, geo, level) => {
    const pts = geo.map(project);
    const pieces = clipLine(pts, rect).filter((piece) => piece.length > 1);
    if (!pieces.length) return;
    const d = pathData(pieces, false);
    if (!d) return;
    const longest = pieces.reduce((a, b) => (b.length > a.length ? b : a));
    lines.push({ kind, value, label, d, mark: longest[Math.floor(longest.length / 2)], level });
  };
  const [lon0, lon1] = lonRange;
  const [lat0, lat1] = latRange;
  const along = (from, to) => {
    const out = [];
    for (let v = from; v <= to + 1e-9; v += sample) out.push(v);
    return out;
  };
  const named = special ? SPECIAL.lat.filter(([v]) => v >= lat0 && v <= lat1) : [];
  for (let lat = Math.ceil(lat0 / step) * step; lat <= lat1; lat += step) {
    if (named.some(([v]) => Math.abs(v - lat) < 1e-9)) continue;
    add('lat', lat, ordinal(lat, 's. š.', 'j. š.'), along(lon0, lon1).map((lon) => [lon, lat]), 0);
  }
  for (const [lat, label] of named) add('lat', lat, label, along(lon0, lon1).map((lon) => [lon, lat]), testLevels ? 1 : 0);
  const namedLon = special ? SPECIAL.lon.filter(([v]) => v >= lon0 && v <= lon1) : [];
  for (let lon = Math.ceil(lon0 / step) * step; lon <= lon1; lon += step) {
    if (namedLon.some(([v]) => Math.abs(v - lon) < 1e-9)) continue;
    const label = Math.abs(lon) % 360 === 180 ? '180. poludník' : ordinal(lon, 'v. d.', 'z. d.');
    add('lon', lon, label, along(lat0, lat1).map((lat) => [lon, lat]), 0);
  }
  for (const [lon, label] of namedLon) add('lon', lon, label, along(lat0, lat1).map((lat) => [lon, lat]), testLevels ? 1 : 0);
  return lines.map((line) => object({
    group: 'zemepisná sieť',
    label: line.label,
    mark: line.mark,
    testLevel: line.level,
    markSymbol: 'legend',
    nodeColor: hexValue(STYLE.graticule.stroke),
    visible: false,
    mode: 'override',
    body: linePath(line.d, { stroke: STYLE.graticule.stroke, width: line.level ? 0.9 : STYLE.graticule.width, dash: line.level ? '4 3' : null }),
    z: 40,
    nopuzzle: true,
  }));
}

/* --- scale bar ----------------------------------------------------------- */

const NICE = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 4000, 5000];

/**
 * A scale bar for the map centre in a bottom corner: four segments,
 * alternately black and white, labelled at 0, half and full length.
 */
export function scaleBar(project, centre, { width, height, right = 0.1, left = null, bottom = 0.09, target = 110 }) {
  const km = kmPerUnit(project, centre);
  const length = NICE.reduce((best, n) => (Math.abs(n / km - target) < Math.abs(best / km - target) ? n : best));
  const w = length / km;
  const bx = left != null ? width * left : width * (1 - right) - w;
  const by = height * (1 - bottom);
  const seg = w / 4;
  const bar = [0, 1, 2, 3].map((i) => `<rect x="${round1(bx + i * seg)}" y="${round1(by)}" width="${round1(seg)}" height="4" fill="${i % 2 ? 'white' : 'black'}"/>`).join('');
  const body = `${bar}<rect x="${round1(bx)}" y="${round1(by)}" width="${round1(w)}" height="4" fill="none" stroke="black" stroke-width="0.8"/>`
    + `<g fill="black" font-family="system-ui, sans-serif" font-size="8.5" text-anchor="middle">`
    + `<text x="${round1(bx)}" y="${round1(by - 3)}">0</text>`
    + `<text x="${round1(bx + w / 2)}" y="${round1(by - 3)}">${length / 2}</text>`
    + `<text x="${round1(bx + w)}" y="${round1(by - 3)}">${xmlEscape(`${length} km`)}</text></g>`;
  return {
    km,
    object: object({
      group: 'mierka mapy',
      label: 'mierka mapy',
      mark: [bx + w / 2, by + 2],
      markSymbol: 'legend',
      nodeColor: hexValue(STYLE.scale),
      visible: true,
      mode: null,
      body,
      z: 100,
      nopuzzle: true,
      entity: 'mierka_mapy',
    }),
  };
}

/**
 * Outlines of neighbouring areas without the stretches they share: each
 * input is a list of lines; a segment drawn by two or more areas is dropped
 * from all of them, so adjacent seas of one colour read as one water body.
 */
export function unsharedOutlines(outlines) {
  const key = (p, q) => {
    const a = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    const b = `${q[0].toFixed(2)},${q[1].toFixed(2)}`;
    return a < b ? `${a} ${b}` : `${b} ${a}`;
  };
  const count = new Map();
  for (const lines of outlines) {
    for (const line of lines) {
      for (let i = 1; i < line.length; i += 1) {
        const k = key(line[i - 1], line[i]);
        count.set(k, (count.get(k) || 0) + 1);
      }
    }
  }
  return outlines.map((lines) => {
    const out = [];
    for (const line of lines) {
      let current = null;
      for (let i = 1; i < line.length; i += 1) {
        if (count.get(key(line[i - 1], line[i])) > 1) { current = null; continue; }
        if (!current) { current = [line[i - 1]]; out.push(current); }
        current.push(line[i]);
      }
    }
    return out;
  });
}
