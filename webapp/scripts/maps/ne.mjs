/* ------------------------------------------------------------------------- */
/* Natural Earth and Wikidata helpers for the world and continent maps.     */
/* ------------------------------------------------------------------------- */

import path from 'node:path';
import { readJson } from './common.mjs';
import { clipLine, clipRing, labelPoint, ringArea, simplifyLine, simplifyShared } from './geo.mjs';

const RAD = Math.PI / 180;
const EARTH_KM = 6371;

export function loadFeatures(src, name) {
  return readJson(path.join(src, 'ne', `${name}.geojson`)).features;
}

/** "Mexiko (mesto)" -> "Mexiko". */
export const cleanName = (name) => String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();

/** Slovak labels by Wikidata id. */
export function loadLabels(src) {
  const map = new Map();
  for (const row of readJson(path.join(src, 'wikidata', 'labels.json'))) if (row.sk) map.set(row.x, cleanName(row.sk));
  return map;
}

export const prop = (feature, name) => feature.properties[name] ?? feature.properties[name.toLowerCase()] ?? feature.properties[name.toUpperCase()];

export function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

export function linesOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

/** Area of a lon/lat ring in km² (spherical excess, good for map-sized shapes). */
export function geoArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += (ring[i][0] - ring[j][0]) * RAD * (2 + Math.sin(ring[j][1] * RAD) + Math.sin(ring[i][1] * RAD));
  }
  return Math.abs((sum * EARTH_KM * EARTH_KM) / 2);
}

export function haversine(a, b) {
  const d = Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2
    + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(d)));
}

export function geoLength(line) {
  let length = 0;
  for (let i = 1; i < line.length; i += 1) length += haversine(line[i - 1], line[i]);
  return length;
}

/** Adds points so that no edge is longer than `step` degrees. */
export function densify(ring, step = 1) {
  const out = [];
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    out.push(a);
    const b = ring[i + 1];
    if (!b) break;
    const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / step);
    for (let k = 1; k < n; k += 1) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

const onSeam = (p) => Math.abs(Math.abs(p[0]) - 180) < 1e-6;

/**
 * Outline lines of a lon/lat ring without the edges Natural Earth adds where
 * it cuts shapes at the 180th meridian. Returns { closed, lines }.
 */
function outlineOf(ring) {
  const n = ring.length - (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0);
  const pts = ring.slice(0, n);
  const seam = pts.map((p, i) => onSeam(p) && onSeam(pts[(i + 1) % n]));
  if (!seam.some(Boolean)) return { closed: true, lines: [pts] };
  const start = seam.indexOf(true);
  const lines = [];
  let current = null;
  for (let k = 1; k <= n; k += 1) {
    const i = (start + k) % n;
    if (!current) current = [pts[i]];
    else current.push(pts[i]);
    if (seam[i]) {
      if (current.length > 1) lines.push(current);
      current = null;
    }
  }
  if (current && current.length > 1) lines.push(current);
  return { closed: false, lines };
}

/**
 * Projects, simplifies and clips a set of areas that share borders.
 *
 * items: [{ key, polygons: [[ring, ...holes], ...] }] in lon/lat.
 * offsets: longitudes to repeat a shape at (the world map shows a strip twice).
 * Returns Map key -> { fill: [ring], outline: [line], mark }.
 */
export function processAreas(items, { project, width, height, tolerance, offsets = () => [0], minArea = 0.4 }) {
  const shapes = [];
  let ringId = 0;
  for (const item of items) {
    for (const offset of offsets(item)) {
      const shift = (ring) => (offset ? ring.map(([lon, lat]) => [lon + offset, lat]) : ring);
      for (const polygon of item.polygons) {
        polygon.forEach((ring, r) => {
          if (ring.length < 4) return;
          ringId += 1;
          shapes.push({ key: item.key, kind: 'fill', id: ringId, hole: r > 0, rings: [shift(ring)], closed: true });
          const outline = outlineOf(ring);
          for (const line of outline.lines) shapes.push({ key: item.key, kind: 'outline', id: ringId, rings: [shift(line)], closed: outline.closed });
        });
      }
    }
  }
  const simple = simplifyShared(shapes, project, tolerance);
  const frameFill = { x0: -1, y0: -1, x1: width + 1, y1: height + 1 };
  const frame = { x0: 0, y0: 0, x1: width, y1: height };
  const out = new Map(items.map((item) => [item.key, { fill: [], outline: [], outer: [], small: [] }]));
  const kept = new Set();
  simple.forEach((shape, i) => {
    // A tiny island can simplify away entirely; keep its full outline then.
    if (shape.rings[0].length < 3) shape.rings = [shapes[i].rings[0].map(project)];
  });
  for (const shape of simple) {
    if (shape.kind !== 'fill') continue;
    const target = out.get(shape.key);
    const clipped = clipRing(shape.rings[0], frameFill);
    if (clipped.length < 3) continue;
    if (!shape.hole && Math.abs(ringArea(clipped)) < minArea) { target.small.push({ id: shape.id, ring: clipped }); continue; }
    kept.add(shape.id);
    target.fill.push(clipped);
    if (!shape.hole) target.outer.push(clipped);
  }
  for (const [, target] of out) {
    // Keep at least the largest piece of a tiny state so it can still be found.
    if (!target.outer.length && target.small.length) {
      const biggest = target.small.reduce((a, b) => (Math.abs(ringArea(b.ring)) > Math.abs(ringArea(a.ring)) ? b : a));
      kept.add(biggest.id);
      target.fill.push(biggest.ring);
      target.outer.push(biggest.ring);
    }
  }
  for (const shape of simple) {
    if (shape.kind !== 'outline' || !kept.has(shape.id)) continue;
    const ring = shape.rings[0];
    const line = shape.closed ? [...ring, ring[0]] : ring;
    for (const piece of clipLine(line, frame)) out.get(shape.key).outline.push(piece);
  }
  for (const [, target] of out) {
    // The pin goes into the largest piece that is visible inside the frame.
    const visible = target.outer.map((r) => clipRing(r, frame)).filter((r) => r.length > 2);
    if (visible.length) {
      const biggest = visible.reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a));
      target.mark = labelPoint([biggest], 0.3);
    }
  }
  return out;
}

/** Projects, simplifies and clips lines (rivers). */
export function processLines(lines, { project, width, height, tolerance }) {
  const frame = { x0: 0, y0: 0, x1: width, y1: height };
  const out = [];
  for (const line of lines) {
    const simple = simplifyLine(line.map(project), tolerance);
    for (const piece of clipLine(simple, frame)) if (piece.length > 1) out.push(piece);
  }
  return out;
}
