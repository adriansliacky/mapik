/* ------------------------------------------------------------------------- */
/* A tiny rasteriser for the map thumbnails: fills, strokes and circles of   */
/* the scene bodies this build writes, 3x3 supersampled, saved as PNG with   */
/* node:zlib. Text is skipped; thumbnails carry no labels.                   */
/* ------------------------------------------------------------------------- */

import zlib from 'node:zlib';

const SS = 3;

function parseColor(value) {
  if (!value || value === 'none') return null;
  if (value === 'white') return [255, 255, 255];
  if (value === 'black') return [0, 0, 0];
  const m = /^#([0-9a-f]{6})$/i.exec(value);
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Absolute polylines from the path syntax this build writes (M, L, H, V, Z, relative or absolute). */
function parsePath(d) {
  const tokens = d.match(/[MLHVZmlhvz]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const lines = [];
  let line = null;
  let cmd = 'M';
  let x = 0;
  let y = 0;
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === 'Z' || cmd === 'z') {
      if (line && line.length) { line.closed = true; x = line[0][0]; y = line[0][1]; }
      line = null;
      continue;
    }
    if (cmd === 'M' || cmd === 'm') {
      const nx = num(); const ny = num();
      x = cmd === 'm' ? x + nx : nx; y = cmd === 'm' ? y + ny : ny;
      line = [[x, y]]; lines.push(line);
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const nx = num(); const ny = num();
      x = cmd === 'l' ? x + nx : nx; y = cmd === 'l' ? y + ny : ny;
      line.push([x, y]);
    } else if (cmd === 'H' || cmd === 'h') {
      const nx = num(); x = cmd === 'h' ? x + nx : nx; line.push([x, y]);
    } else if (cmd === 'V' || cmd === 'v') {
      const ny = num(); y = cmd === 'v' ? y + ny : ny; line.push([x, y]);
    } else {
      i += 1;
    }
  }
  return lines;
}

class Canvas {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.px = new Float32Array(width * height * 3).fill(255);
  }

  blend(index, [r, g, b], a) {
    const p = index * 3;
    this.px[p] += (r - this.px[p]) * a;
    this.px[p + 1] += (g - this.px[p + 1]) * a;
    this.px[p + 2] += (b - this.px[p + 2]) * a;
  }

  /** Even-odd scanline fill of a set of rings (pixel coordinates). */
  fill(rings, color, alpha) {
    let minY = Infinity; let maxY = -Infinity;
    const edges = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if (a[1] === b[1]) continue;
        edges.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1]] : [b[0], b[1], a[0], a[1]]);
        minY = Math.min(minY, a[1], b[1]); maxY = Math.max(maxY, a[1], b[1]);
      }
    }
    if (!edges.length) return;
    edges.sort((e, f) => e[1] - f[1]);
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    let start = 0;
    const active = [];
    for (let y = y0; y <= y1; y += 1) {
      const sy = y + 0.5;
      while (start < edges.length && edges[start][1] <= sy) active.push(edges[start++]);
      const xs = [];
      for (let k = active.length - 1; k >= 0; k -= 1) {
        const [ax, ay, bx, by] = active[k];
        if (by <= sy) { active.splice(k, 1); continue; }
        if (ay <= sy) xs.push(ax + ((sy - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.max(0, Math.round(xs[k]));
        const to = Math.min(this.w, Math.round(xs[k + 1]));
        for (let x = from; x < to; x += 1) this.blend(y * this.w + x, color, alpha);
      }
    }
  }

  disc(cx, cy, r, color, alpha) {
    const x0 = Math.max(0, Math.floor(cx - r)); const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)); const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.blend(y * this.w + x, color, alpha);
      }
    }
  }

  /** A stroke as one even-odd-free union: segments drawn as quads into a mask first. */
  stroke(lines, color, width, alpha) {
    const mask = new Uint8Array(this.w * this.h);
    const half = width / 2;
    const stamp = (cx, cy) => {
      const x0 = Math.max(0, Math.floor(cx - half)); const x1 = Math.min(this.w - 1, Math.ceil(cx + half));
      const y0 = Math.max(0, Math.floor(cy - half)); const y1 = Math.min(this.h - 1, Math.ceil(cy + half));
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= half * half) mask[y * this.w + x] = 1;
      }
    };
    for (const line of lines) {
      const pts = line.closed ? [...line, line[0]] : line;
      for (let i = 1; i < pts.length; i += 1) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const len = Math.hypot(bx - ax, by - ay);
        const steps = Math.max(1, Math.ceil(len / Math.max(0.5, half)));
        for (let s = 0; s <= steps; s += 1) stamp(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      }
    }
    for (let i = 0; i < mask.length; i += 1) if (mask[i]) this.blend(i, color, alpha);
  }

  /** Box-filter down by the supersampling factor and encode as PNG. */
  png(factor) {
    const w = Math.floor(this.w / factor);
    const h = Math.floor(this.h / factor);
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y += 1) {
      raw[y * (w * 3 + 1)] = 0;
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 3; c += 1) {
          let sum = 0;
          for (let dy = 0; dy < factor; dy += 1) for (let dx = 0; dx < factor; dx += 1) {
            sum += this.px[((y * factor + dy) * this.w + (x * factor + dx)) * 3 + c];
          }
          raw[y * (w * 3 + 1) + 1 + x * 3 + c] = Math.round(sum / (factor * factor));
        }
      }
    }
    return encodePng(w, h, raw);
  }
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf) {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Splits lines into dashes of the given pattern (pixel lengths). */
function dashed(lines, pattern) {
  const out = [];
  for (const line of lines) {
    const pts = line.closed ? [...line, line[0]] : line;
    let k = 0;
    let left = pattern[0];
    let on = true;
    let current = on ? [pts[0]] : null;
    for (let i = 1; i < pts.length; i += 1) {
      let [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      let seg = Math.hypot(bx - ax, by - ay);
      while (seg > left) {
        const t = left / seg;
        const mx = ax + (bx - ax) * t;
        const my = ay + (by - ay) * t;
        if (on) { current.push([mx, my]); out.push(current); current = null; } else current = [[mx, my]];
        on = !on;
        seg -= left;
        ax = mx; ay = my;
        k = (k + 1) % pattern.length;
        left = pattern[k];
      }
      left -= seg;
      if (on) current.push([bx, by]);
    }
    if (on && current && current.length > 1) out.push(current);
  }
  return out;
}

const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : null;
};

/**
 * Renders the objects of a built map that are visible by default (plus any
 * listed in `extra`) to a PNG `width` pixels wide.
 */
export function renderThumbnail(map, width, { include } = {}) {
  const scale = (width / map.width) * SS;
  const canvas = new Canvas(Math.round(map.width * scale), Math.round(map.height * scale));
  const shown = map.objects
    .filter((o) => o.nodeVisible === 'visible' || include?.(o))
    .filter((o) => o.entity !== 'mierka_mapy')
    .sort((a, b) => a.z - b.z);
  const px = ([x, y]) => [x * scale, y * scale];
  for (const o of shown) {
    for (const [tag] of o.body.matchAll(/<(?:path|circle|rect)\b[^>]*>/g)) {
      const fill = parseColor(attr(tag, 'fill'));
      const stroke = parseColor(attr(tag, 'stroke'));
      const fillOpacity = Number(attr(tag, 'fill-opacity') ?? 1);
      const strokeOpacity = Number(attr(tag, 'stroke-opacity') ?? 1);
      const strokeWidth = Number(attr(tag, 'stroke-width') ?? 1) * SS * 0.9;
      const dash = attr(tag, 'stroke-dasharray');
      if (tag.startsWith('<circle')) {
        const [cx, cy] = px([Number(attr(tag, 'cx')), Number(attr(tag, 'cy'))]);
        const r = Number(attr(tag, 'r')) * scale;
        if (stroke) canvas.disc(cx, cy, r + strokeWidth / 2, stroke, 1);
        if (fill) canvas.disc(cx, cy, r, fill, fillOpacity);
        continue;
      }
      if (tag.startsWith('<rect')) {
        const x = Number(attr(tag, 'x') || 0) * scale; const y = Number(attr(tag, 'y') || 0) * scale;
        const w = Number(attr(tag, 'width')) * scale; const h = Number(attr(tag, 'height')) * scale;
        if (fill) canvas.fill([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], fill, fillOpacity);
        continue;
      }
      const lines = parsePath(attr(tag, 'd') || '').map((line) => Object.assign(line.map(px), { closed: line.closed }));
      if (fill && fillOpacity > 0) canvas.fill(lines.filter((l) => l.closed), fill, fillOpacity);
      if (stroke) canvas.stroke(dash ? dashed(lines, dash.split(/[\s,]+/).map((v) => Number(v) * scale)) : lines, stroke, strokeWidth, strokeOpacity);
    }
  }
  return { png: canvas.png(SS) };
}
