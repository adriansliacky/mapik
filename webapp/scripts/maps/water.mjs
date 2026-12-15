/* ------------------------------------------------------------------------- */
/* The water band of a continent map and the limits between the oceans.      */
/*                                                                           */
/* A school map of a continent colours the sea only around its own land,    */
/* outlined, and leaves the rest of the sheet white. The coloured area is    */
/* the convex hull of the continent's land (islands included), widened by a  */
/* rounded margin and cut by the map sheet. It is computed on a fine grid    */
/* with an exact Euclidean distance transform and traced with marching       */
/* squares, so no outside geometry is involved. The limits between the oceans are the conventional meridians    */
/* and parallels (20°E, 147°E, 67°16'W, 60°S), cut to open water.            */
/* ------------------------------------------------------------------------- */

import { simplifyLine } from './geo.mjs';

const INF = 1e20;

/** Convex hull of points (monotone chain), as a closed ring. */
function convexHull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  return [...hull, hull[0]];
}

/** Even-odd raster of rings at the centres of the grid cells. */
function rasterize(rings, grid) {
  const { nx, ny, s, pad } = grid;
  const out = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j += 1) {
    const y = (j - pad + 0.5) * s;
    const xs = [];
    for (const ring of rings) {
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i, i += 1) {
        const [ax, ay] = ring[i];
        const [bx, by] = ring[k];
        if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((a, b) => a - b);
    for (let m = 0; m + 1 < xs.length; m += 2) {
      const i0 = Math.max(0, Math.ceil(xs[m] / s + pad - 0.5));
      const i1 = Math.min(nx - 1, Math.floor(xs[m + 1] / s + pad - 0.5));
      for (let i = i0; i <= i1; i += 1) out[j * nx + i] ^= 1;
    }
  }
  return out;
}

/** Felzenszwalb–Huttenlocher 1-D squared distance transform. */
function edt1d(f, n) {
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q += 1) {
    let sv;
    do {
      const p = v[k];
      sv = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
      if (sv <= z[k]) k -= 1;
    } while (sv <= z[k] && k >= 0);
    k += 1;
    v[k] = q;
    z[k] = sv;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
  return d;
}

/** Distance (in cells) from every cell to the nearest cell where `mask` is set. */
function distanceTo(mask, nx, ny) {
  const g = new Float64Array(nx * ny);
  const col = new Float64Array(ny);
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) col[j] = mask[j * nx + i] ? 0 : INF;
    const d = edt1d(col, ny);
    for (let j = 0; j < ny; j += 1) g[j * nx + i] = d[j];
  }
  const row = new Float64Array(nx);
  const out = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) row[i] = g[j * nx + i];
    const d = edt1d(row, nx);
    for (let i = 0; i < nx; i += 1) out[j * nx + i] = Math.sqrt(d[i]);
  }
  return out;
}

/** Zero contour of a field on the cell-centre grid, as closed rings. */
function contour(field, grid) {
  const { nx, ny, s, pad } = grid;
  const at = (i, j) => field[j * nx + i];
  const px = (i) => (i - pad + 0.5) * s;
  const ends = new Map();
  const segments = [];
  const point = (i0, j0, i1, j1) => {
    const a = at(i0, j0);
    const b = at(i1, j1);
    const t = a / (a - b);
    return [px(i0) + (px(i1) - px(i0)) * t, px(j0) + (px(j1) - px(j0)) * t];
  };
  const edgeKey = (i0, j0, i1, j1) => (i0 < i1 || (i0 === i1 && j0 < j1) ? `${i0},${j0},${i1},${j1}` : `${i1},${j1},${i0},${j0}`);
  for (let j = 0; j < ny - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      // corners: 0 (i,j) 1 (i+1,j) 2 (i+1,j+1) 3 (i,j+1); edges: top, right, bottom, left
      const c = [at(i, j) > 0, at(i + 1, j) > 0, at(i + 1, j + 1) > 0, at(i, j + 1) > 0];
      const code = (c[0] ? 1 : 0) | (c[1] ? 2 : 0) | (c[2] ? 4 : 0) | (c[3] ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const E = [
        [i, j, i + 1, j], [i + 1, j, i + 1, j + 1], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1],
      ];
      const crossing = [0, 1, 2, 3].filter((e) => {
        const [a0, b0, a1, b1] = E[e];
        return (at(a0, b0) > 0) !== (at(a1, b1) > 0);
      });
      let pairs;
      if (crossing.length === 2) pairs = [crossing];
      else {
        const centre = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 > 0;
        // saddle: the centre value decides which corners stay connected
        pairs = c[0] ? (centre ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]]) : (centre ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]]);
      }
      for (const [ea, eb] of pairs) {
        const ka = edgeKey(...E[ea]);
        const kb = edgeKey(...E[eb]);
        const seg = { a: ka, b: kb, pa: point(...E[ea]), pb: point(...E[eb]) };
        segments.push(seg);
        for (const k of [ka, kb]) {
          if (!ends.has(k)) ends.set(k, []);
          ends.get(k).push(seg);
        }
      }
    }
  }
  const used = new Set();
  const rings = [];
  for (const start of segments) {
    if (used.has(start)) continue;
    used.add(start);
    const ring = [start.pa, start.pb];
    let key = start.b;
    for (;;) {
      const next = (ends.get(key) || []).find((sg) => !used.has(sg));
      if (!next) break;
      used.add(next);
      if (next.a === key) { ring.push(next.pb); key = next.b; } else { ring.push(next.pa); key = next.a; }
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

/**
 * The water band and helpers that cut lines to open water.
 * `land`: projected rings of the continent's own land; `allLand`: every land
 * ring on the map; `sheet`: projected rings of the map sheet or null;
 * `distance`: the margin around the convex hull of `land`, in map units.
 */
export function waterBand({ land, allLand, sheet, distance, width, height, step = 0.5, hullPoints = null }) {
  const pad = 2;
  const grid = { s: step, pad, nx: Math.ceil(width / step) + 2 * pad, ny: Math.ceil(height / step) + 2 * pad };
  const { nx, ny, s } = grid;
  const own = rasterize(land, grid);
  const any = rasterize(allLand, grid);
  const hull = rasterize([convexHull(hullPoints || land.flat())], grid);
  const dLand = distanceTo(hull, nx, ny);
  let sheetField = null;
  if (sheet) {
    const inside = rasterize(sheet, grid);
    const outside = inside.map((v) => 1 - v);
    const dOut = distanceTo(outside, nx, ny);
    const dIn = distanceTo(inside, nx, ny);
    sheetField = new Float64Array(nx * ny);
    for (let k = 0; k < nx * ny; k += 1) sheetField[k] = inside[k] ? dOut[k] * s : -dIn[k] * s;
  }
  const field = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      if (i < pad || j < pad || i >= nx - pad || j >= ny - pad) { field[k] = -s; continue; }
      let f = distance - dLand[k] * s;
      if (sheetField) f = Math.min(f, sheetField[k]);
      if (own[k]) f = Math.max(f, s);
      field[k] = f;
    }
  }
  const clamp = ([x, y]) => [Math.min(width, Math.max(0, x)), Math.min(height, Math.max(0, y))];
  const rings = contour(field, grid)
    .map((ring) => simplifyLine(ring.map(clamp), 0.2))
    .filter((ring) => ring.length > 3);
  const cell = ([x, y]) => {
    const i = Math.floor(x / s + pad);
    const j = Math.floor(y / s + pad);
    return i >= 0 && j >= 0 && i < nx && j < ny ? j * nx + i : -1;
  };
  const onFrame = ([x, y]) => x <= 0.01 || y <= 0.01 || x >= width - 0.01 || y >= height - 0.01;
  // Where the sheet cuts through land there is no water edge to draw.
  const overLand = ([ax, ay], [bx, by]) => {
    const k = cell([(ax + bx) / 2, (ay + by) / 2]);
    return k >= 0 && any[k] === 1;
  };
  const outline = [];
  for (const ring of rings) {
    let current = null;
    for (let i = 1; i < ring.length; i += 1) {
      if ((onFrame(ring[i - 1]) && onFrame(ring[i])) || overLand(ring[i - 1], ring[i])) { current = null; continue; }
      if (!current) { current = [ring[i - 1]]; outline.push(current); }
      current.push(ring[i]);
    }
  }
  /** Parts of a projected line that run over open water inside the band. */
  const waterParts = (line) => {
    const parts = [];
    let current = null;
    // Test every half cell along the line, not only its vertices.
    const points = [];
    for (let i = 0; i < line.length; i += 1) {
      if (i > 0) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (s / 2));
        for (let t = 1; t < n; t += 1) points.push([ax + ((bx - ax) * t) / n, ay + ((by - ay) * t) / n]);
      }
      points.push(line[i]);
    }
    for (const p of points) {
      const k = cell(p);
      const wet = k >= 0 && field[k] > 0 && !any[k] && p[0] >= 0 && p[0] <= width && p[1] >= 0 && p[1] <= height;
      if (wet) {
        if (!current) { current = []; parts.push(current); }
        current.push(p);
      } else current = null;
    }
    return parts.filter((part) => part.length > 1);
  };
  return { rings, outline, waterParts };
}

/** The conventional limits between the oceans, in lon/lat. */
export function oceanLimits() {
  const meridian = (lon, lat0, lat1) => {
    const out = [];
    for (let lat = lat0; lat >= lat1; lat -= 0.25) out.push([lon, lat]);
    return out;
  };
  const parallel = [];
  for (let lon = -180; lon <= 180; lon += 0.25) parallel.push([lon, -60]);
  return [
    meridian(20, -34.8, -60), // Atlantic / Indian: Cape Agulhas
    meridian(146.9, -43.6, -60), // Indian / Pacific: South East Cape, Tasmania
    meridian(-67.27, -55.98, -60), // Atlantic / Pacific: Cape Horn
    parallel, // Southern Ocean
  ];
}
