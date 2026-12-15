/* ------------------------------------------------------------------------- */
/* Geometry for the map build: projections, clipping, simplification,        */
/* label points and SVG path encoding. Plain JavaScript, no dependencies.    */
/*                                                                           */
/* Geographic points are [lon, lat] in degrees. Projected points are [x, y]  */
/* in map units with y pointing down, the same space as the SVG viewBox.     */
/* ------------------------------------------------------------------------- */

const RAD = Math.PI / 180;

/* --- projections (unit sphere, y up) ------------------------------------- */

/** Lambert conformal conic. */
export function lambertConic({ lon0, lat0, lat1, lat2 }) {
  const p1 = lat1 * RAD;
  const p2 = lat2 * RAD;
  const n = Math.log(Math.cos(p1) / Math.cos(p2)) / Math.log(Math.tan(Math.PI / 4 + p2 / 2) / Math.tan(Math.PI / 4 + p1 / 2));
  const F = (Math.cos(p1) * Math.tan(Math.PI / 4 + p1 / 2) ** n) / n;
  const rho0 = F / Math.tan(Math.PI / 4 + (lat0 * RAD) / 2) ** n;
  return ([lon, lat]) => {
    const rho = F / Math.tan(Math.PI / 4 + (lat * RAD) / 2) ** n;
    const theta = n * wrap(lon - lon0) * RAD;
    return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
  };
}

/** Lambert azimuthal equal-area. */
export function lambertAzimuthal({ lon0, lat0 }) {
  const sin0 = Math.sin(lat0 * RAD);
  const cos0 = Math.cos(lat0 * RAD);
  return ([lon, lat]) => {
    const l = wrap(lon - lon0) * RAD;
    const p = lat * RAD;
    const cosc = sin0 * Math.sin(p) + cos0 * Math.cos(p) * Math.cos(l);
    const k = Math.sqrt(2 / Math.max(1e-9, 1 + cosc));
    return [k * Math.cos(p) * Math.sin(l), k * (cos0 * Math.sin(p) - sin0 * Math.cos(p) * Math.cos(l))];
  };
}

/** Gall stereographic: a cylindrical world map that keeps high latitudes moderate. */
export function gallStereographic({ lon0 = 0 } = {}) {
  return ([lon, lat]) => [(wrap(lon - lon0) * RAD) / Math.SQRT2, (1 + Math.SQRT2 / 2) * Math.tan((lat * RAD) / 2)];
}

/** Albers equal-area conic. */
export function albers({ lon0, lat1, lat2 }) {
  const p1 = lat1 * RAD;
  const p2 = lat2 * RAD;
  const n = (Math.sin(p1) + Math.sin(p2)) / 2;
  const c = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  return ([lon, lat]) => {
    const r = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(lat * RAD))) / n;
    const t = n * wrap(lon - lon0) * RAD;
    return [r * Math.sin(t), -r * Math.cos(t)];
  };
}

/** Bonne (pseudoconic, equal-area). */
export function bonne({ lon0, lat1 }) {
  const p1 = lat1 * RAD;
  const cot = 1 / Math.tan(p1);
  return ([lon, lat]) => {
    const r = cot + p1 - lat * RAD;
    const e = (Math.cos(lat * RAD) * wrap(lon - lon0) * RAD) / r;
    return [r * Math.sin(e), cot - r * Math.cos(e)];
  };
}

/** American polyconic. */
export function polyconic({ lon0 }) {
  return ([lon, lat]) => {
    const p = lat * RAD;
    const l = wrap(lon - lon0) * RAD;
    if (Math.abs(p) < 1e-9) return [l, 0];
    const e = l * Math.sin(p);
    const cot = 1 / Math.tan(p);
    return [cot * Math.sin(e), p + cot * (1 - Math.cos(e))];
  };
}

/** Miller cylindrical; longitudes are not wrapped, so a map may run past 180°. */
export function miller({ lon0 }) {
  return ([lon, lat]) => [(lon - lon0) * RAD, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD))];
}

/** A raw projection placed on the canvas: x = tx + k·u, y = ty − k·v. */
export function placed(raw, { k, tx, ty }) {
  const project = (point) => {
    const [u, v] = raw(point);
    return [tx + k * u, ty - k * v];
  };
  project.k = k;
  return project;
}

/** Angular distance in degrees between two geographic points. */
export function angularDistance([lon1, lat1], [lon2, lat2]) {
  const a = Math.sin(lat1 * RAD) * Math.sin(lat2 * RAD) + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, a))) / RAD;
}

function wrap(degrees) {
  let d = degrees;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Scale and centre a raw projection on a canvas. `extent` is a list of
 * geographic points that must fit; `pad` is the free margin in map units.
 * Returns the projection to map units (y down) plus its scale.
 */
export function fitProjection(raw, { width, height, extent, pad = 0, scale: fixedScale, center: fixedCenter }) {
  const pts = extent.map(raw);
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const k = fixedScale || Math.min((width - 2 * pad) / (maxX - minX), (height - 2 * pad) / (maxY - minY));
  const [cx, cy] = fixedCenter ? raw(fixedCenter) : [(minX + maxX) / 2, (minY + maxY) / 2];
  const tx = width / 2 - k * cx;
  const ty = height / 2 + k * cy;
  const project = (point) => {
    const [x, y] = raw(point);
    return [tx + k * x, ty - k * y];
  };
  project.k = k;
  return project;
}

/** Kilometres per map unit around a geographic point (mean of both axes). */
export function kmPerUnit(project, [lon, lat]) {
  const d = 0.05;
  const a = project([lon - d, lat]);
  const b = project([lon + d, lat]);
  const c = project([lon, lat - d]);
  const e = project([lon, lat + d]);
  const kmX = 2 * d * 111.32 * Math.cos(lat * RAD);
  const kmY = 2 * d * 110.57;
  return (kmX / Math.hypot(b[0] - a[0], b[1] - a[1]) + kmY / Math.hypot(e[0] - c[0], e[1] - c[1])) / 2;
}

/* --- measures ------------------------------------------------------------ */

export function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return a / 2;
}

export function lineLength(line) {
  let length = 0;
  for (let i = 1; i < line.length; i += 1) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return length;
}

export function bounds(rings) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Even-odd containment over all rings of a polygon set. */
export function pointInRings(point, rings) {
  let inside = false;
  for (const ring of rings) if (pointInRing(point, ring)) inside = !inside;
  return inside;
}

export function segmentDistance([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function distanceToRings(point, rings) {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const d = segmentDistance(point, ring[j], ring[i]);
      if (d < best) best = d;
    }
  }
  return best;
}

export function distanceToLines(point, lines) {
  let best = Infinity;
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const d = segmentDistance(point, line[i - 1], line[i]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** The point halfway along the longest line, a good pin for a river. */
export function lineMidpoint(lines, at = 0.5) {
  const line = lines.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
  let left = lineLength(line) * at;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const step = Math.hypot(bx - ax, by - ay);
    if (step >= left && step > 0) return [ax + ((bx - ax) * left) / step, ay + ((by - ay) * left) / step];
    left -= step;
  }
  return line[line.length - 1];
}

/**
 * Pole of inaccessibility (the polylabel algorithm): the inside point that is
 * farthest from the outline. A far better pin than the centroid for odd
 * shapes such as Croatia or Chile.
 */
export function labelPoint(rings, precision = 0.5) {
  const outer = rings.filter((r) => r.length > 2);
  if (!outer.length) return null;
  const b = bounds(outer);
  const size = Math.min(b.width, b.height);
  if (!size) return [b.minX, b.minY];
  const distance = (x, y) => {
    const d = distanceToRings([x, y], outer);
    return pointInRings([x, y], outer) ? d : -d;
  };
  const cell = (x, y, h) => {
    const d = distance(x, y);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  const queue = [];
  const h0 = size / 2;
  for (let x = b.minX; x < b.maxX; x += size) {
    for (let y = b.minY; y < b.maxY; y += size) queue.push(cell(x + h0, y + h0, h0));
  }
  // Start from the area-weighted centroid of the largest ring.
  let best = cell((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0);
  const big = outer.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const c = centroid(big);
  if (c) {
    const cc = cell(c[0], c[1], 0);
    if (cc.d > best.d) best = cc;
  }
  let guard = 0;
  while (queue.length && guard < 20000) {
    guard += 1;
    let index = 0;
    for (let i = 1; i < queue.length; i += 1) if (queue[i].max > queue[index].max) index = i;
    const current = queue.splice(index, 1)[0];
    if (current.d > best.d) best = current;
    if (current.max - best.d <= precision) continue;
    const h = current.h / 2;
    queue.push(cell(current.x - h, current.y - h, h), cell(current.x + h, current.y - h, h),
      cell(current.x - h, current.y + h, h), cell(current.x + h, current.y + h, h));
  }
  return [best.x, best.y];
}

export function centroid(ring) {
  let a = 0; let x = 0; let y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
  }
  if (!a) return null;
  return [x / (3 * a), y / (3 * a)];
}

/* --- clipping ------------------------------------------------------------ */

/** Sutherland–Hodgman against an axis-aligned rectangle. */
export function clipRing(ring, { x0, y0, x1, y1 }) {
  let out = ring;
  const edges = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  for (const [inside, cut] of edges) {
    if (!out.length) break;
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i += 1) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cut(prev, cur));
        out.push(cur);
      } else if (inside(prev)) {
        out.push(cut(prev, cur));
      }
    }
  }
  return out;
}

/** Liang–Barsky for each segment; returns the visible pieces of a polyline. */
export function clipLine(line, { x0, y0, x1, y1 }) {
  const pieces = [];
  let current = null;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    let visible = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) {
        if (q < 0) { visible = false; break; }
      } else {
        const r = q / p;
        if (p < 0) { if (r > t1) { visible = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { visible = false; break; } if (r < t1) t1 = r; }
      }
    }
    if (!visible) { current = null; continue; }
    const a = [ax + t0 * dx, ay + t0 * dy];
    const b = [ax + t1 * dx, ay + t1 * dy];
    if (!current || t0 > 0) {
      current = [a];
      pieces.push(current);
    }
    current.push(b);
    if (t1 < 1) current = null;
  }
  return pieces.filter((piece) => piece.length > 1);
}

/** The parts of a line that lie inside a polygon set (or within `margin` of its outline). */
export function clipLineToRings(line, rings, margin = 0) {
  const inside = (p) => pointInRings(p, rings) || (margin > 0 && distanceToRings(p, rings) <= margin);
  const pieces = [];
  let current = null;
  let prevIn = false;
  for (let i = 0; i < line.length; i += 1) {
    const p = line[i];
    const isIn = inside(p);
    if (isIn) {
      if (!current) {
        current = [];
        if (i > 0) current.push(edgePoint(line[i - 1], p, inside));
        pieces.push(current);
      }
      current.push(p);
    } else if (prevIn && current) {
      current.push(edgePoint(p, line[i - 1], inside));
      current = null;
    }
    prevIn = isIn;
  }
  return pieces.filter((piece) => piece.length > 1);
}

/** Bisect between an outside point `a` and an inside point `b`. */
function edgePoint(a, b, inside) {
  let lo = a;
  let hi = b;
  for (let i = 0; i < 12; i += 1) {
    const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    if (inside(mid)) hi = mid; else lo = mid;
  }
  return hi;
}

/* --- simplification ------------------------------------------------------ */

/** Douglas–Peucker without recursion. */
export function simplifyLine(points, tolerance) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let worst = -1;
    let index = -1;
    for (let i = first + 1; i < last; i += 1) {
      const d = segmentDistance(points[i], points[first], points[last]);
      if (d > worst) { worst = d; index = i; }
    }
    if (worst > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * Simplifies many rings or lines that share borders so that neighbours stay
 * glued together: vertices where the set of owners changes are kept, and each
 * shared stretch is simplified once in a canonical direction.
 *
 * `shapes` is a list of { key, rings: [[geo point...]], closed } in geographic
 * coordinates; `project` maps to map units. Returns the same list with
 * `rings` replaced by simplified projected rings.
 */
export function simplifyShared(shapes, project, tolerance) {
  const owners = new Map();
  const keyOf = (p) => `${p[0]},${p[1]}`;
  shapes.forEach((shape, s) => {
    shape.rings.forEach((ring, r) => {
      const id = `${s}:${r}`;
      for (const p of ring) {
        const k = keyOf(p);
        let set = owners.get(k);
        if (!set) owners.set(k, (set = new Set()));
        set.add(id);
      }
    });
  });
  const ownerKey = (p) => [...owners.get(keyOf(p))].sort().join('|');
  const cache = new Map();
  const simplifyStretch = (stretch) => {
    const a = keyOf(stretch[0]);
    const b = keyOf(stretch[stretch.length - 1]);
    const forward = a < b || (a === b && keyOf(stretch[1] || stretch[0]) <= keyOf(stretch[stretch.length - 2] || stretch[0]));
    const canonical = forward ? stretch : stretch.slice().reverse();
    const cacheKey = canonical.length + ':' + canonical.map(keyOf).join(';');
    let result = cache.get(cacheKey);
    if (!result) {
      result = simplifyLine(canonical.map(project), tolerance);
      cache.set(cacheKey, result);
    }
    return forward ? result : result.slice().reverse();
  };
  return shapes.map((shape) => ({
    ...shape,
    rings: shape.rings.map((ring) => {
      let points = ring;
      const closed = shape.closed !== false;
      if (closed && keyOf(points[0]) === keyOf(points[points.length - 1])) points = points.slice(0, -1);
      if (points.length < 3) return points.map(project);
      const owner = points.map(ownerKey);
      const n = points.length;
      const fixed = [];
      for (let i = 0; i < n; i += 1) {
        const prev = closed ? owner[(i + n - 1) % n] : owner[i - 1];
        const next = closed ? owner[(i + 1) % n] : owner[i + 1];
        if (!closed && (i === 0 || i === n - 1)) fixed.push(i);
        else if (owner[i].includes('|') && (prev !== owner[i] || next !== owner[i])) fixed.push(i);
      }
      if (!closed) {
        const out = [];
        for (let f = 1; f < fixed.length; f += 1) {
          const part = simplifyStretch(points.slice(fixed[f - 1], fixed[f] + 1));
          out.push(...(out.length ? part.slice(1) : part));
        }
        return out;
      }
      if (fixed.length < 2) {
        // A ring that shares no junctions: split it in two fixed halves.
        const half = Math.floor(n / 2);
        const a = simplifyLine(points.slice(0, half + 1).map(project), tolerance);
        const b = simplifyLine([...points.slice(half), points[0]].map(project), tolerance);
        return [...a.slice(0, -1), ...b.slice(0, -1)];
      }
      const out = [];
      for (let f = 0; f < fixed.length; f += 1) {
        const from = fixed[f];
        const to = fixed[(f + 1) % fixed.length];
        const stretch = to > from ? points.slice(from, to + 1) : [...points.slice(from), ...points.slice(0, to + 1)];
        const part = simplifyStretch(stretch);
        out.push(...part.slice(0, -1));
      }
      return out;
    }),
  }));
}

/* --- SVG path encoding --------------------------------------------------- */

const fmt = (v) => {
  const s = (Math.round(v * 10) / 10).toFixed(1);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
};
const fmtRel = (v) => {
  const s = fmt(v);
  return s === '-0' ? '0' : s;
};

/**
 * Relative path data rounded to 0.1 map units. Steps that round to nothing
 * are dropped, which also thins out vertices that are too close to matter.
 */
export function pathData(lines, closed) {
  let d = '';
  for (const line of lines) {
    if (line.length < 2) continue;
    let px = Math.round(line[0][0] * 10);
    let py = Math.round(line[0][1] * 10);
    let part = `M${fmt(px / 10)} ${fmt(py / 10)}`;
    let steps = 0;
    for (let i = 1; i < line.length; i += 1) {
      const x = Math.round(line[i][0] * 10);
      const y = Math.round(line[i][1] * 10);
      if (x === px && y === py) continue;
      const dx = fmtRel((x - px) / 10);
      const dy = fmtRel((y - py) / 10);
      part += `${steps ? (dx.startsWith('-') ? '' : ' ') : 'l'}${dx}${dy.startsWith('-') ? '' : ' '}${dy}`;
      px = x; py = y; steps += 1;
    }
    if (closed && steps < 2) continue;
    if (!steps) continue;
    d += part + (closed ? 'z' : '');
  }
  return d;
}

export function round1(v) {
  return Math.round(v * 10) / 10;
}
