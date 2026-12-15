/* ------------------------------------------------------------------------- */
/* Blind map of Slovakia: rivers, reservoirs and their names                 */
/* ------------------------------------------------------------------------- */

import { ITEMS, RESERVOIRS, RIVERS, isReservoir, itemById, nearestReservoir, nearestRiver } from './rivers-core.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NAME_PX = 16;
const SMALL_NAME_PX = 13; // on a map narrower than SMALL_MAP_PX
const SMALL_MAP_PX = 600;
const NAME_WIDTH = 0.5; // average glyph width of the italic, in ems

let loading = null;
let nameSeq = 0;

export function loadRivers() {
  loading ||= fetch('data/rivers.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      loading = null; // let the next attempt try again
      throw error;
    });
  return loading;
}

const pathOf = (line) => `M${line.map((point) => point.join(' ')).join('L')}`;

/** The blind map. Markup comes only from our own numeric geometry. */
export function riverScene(data) {
  const rivers = RIVERS.map(({ id }) => {
    const d = data.rivers[id].map(pathOf).join('');
    return `<g class="river" data-river="${id}"><path class="river-casing" d="${d}"/><path class="river-line" d="${d}"/></g>`;
  }).join('');
  // Most reservoirs are a few pixels wide, so a round marker stands on each.
  const reservoirs = RESERVOIRS.map(({ id }) => {
    const { at, shape } = data.reservoirs[id];
    const dot = `M${at.join(' ')}h0.01`;
    return `<g class="river reservoir" data-river="${id}"><path class="reservoir-shape" d="${shape.map(pathOf).join('')}"/><path class="river-casing" d="${dot}"/><path class="river-line" d="${dot}"/></g>`;
  }).join('');
  return `<svg xmlns="${SVG_NS}" class="river-scene" viewBox="0 0 ${data.width} ${data.height}">`
    + `<path class="river-land" d="${pathOf(data.border)}Z"/>`
    + `<g>${rivers}</g><g>${reservoirs}</g></svg>`;
}

/**
 * Geometry by id for one kind. A reservoir is too small for its shape to matter
 * here, so it counts as one very short line at its marker.
 */
export function linesOfKind(data, kind) {
  if (kind !== 'reservoir') return data.rivers;
  return Object.fromEntries(Object.entries(data.reservoirs).map(([id, { at: [x, y] }]) => [id, [[[x, y], [x + 0.1, y]]]]));
}

export function itemElement(root, id) {
  return root.querySelector(`[data-river="${id}"]`);
}

/** Tone: target, correct, wrong, placed or null to clear. */
export function setTone(root, id, tone) {
  const element = itemElement(root, id);
  if (!element) return;
  if (!tone) {
    delete element.dataset.tone;
    return;
  }
  element.dataset.tone = tone;
  element.parentNode.append(element); // paint above its neighbours
}

export function clearTones(root) {
  for (const element of root.querySelectorAll('.river[data-tone]')) delete element.dataset.tone;
}

/** On a phone names and number badges have to be smaller to fit. */
export const isSmallMap = (data, scale) => data.width * scale < SMALL_MAP_PX;

/* --- names along the river ----------------------------------------------- */

function resample(line, step) {
  const out = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const length = Math.hypot(bx - ax, by - ay);
    for (let at = step - carry; at <= length; at += step) {
      out.push([ax + ((bx - ax) * at) / length, ay + ((by - ay) * at) / length]);
    }
    carry = (carry + length) % step;
  }
  return out;
}

function smooth(points, reach) {
  return points.map((_, i) => {
    const size = Math.min(reach, i, points.length - 1 - i);
    let x = 0;
    let y = 0;
    for (let j = i - size; j <= i + size; j += 1) {
      x += points[j][0];
      y += points[j][1];
    }
    return [x / (2 * size + 1), y / (2 * size + 1)];
  });
}

const farFrom = (points, taken, gap) => !taken.some(([x, y]) => points.some(([px, py]) => Math.hypot(px - x, py - y) < gap));

/** The run of points moved to the side of the river, so the name sits on it. */
function offset(points, lift) {
  return points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 2)];
    const [bx, by] = points[Math.min(points.length - 1, i + 2)];
    const d = Math.hypot(bx - ax, by - ay) || 1;
    return [x + ((by - ay) / d) * lift, y - ((bx - ax) / d) * lift];
  });
}

/**
 * Where to put a name: along the straightest stretch of the smoothed river
 * that keeps clear of the names already `taken`, or else horizontally beside
 * the river where `owns(point)` confirms that no other river is closer.
 * `clear` is false when nothing was free. `aside` is the space between the river
 * and a horizontal name, in text sizes.
 */
export function placeName(lines, name, size, { taken = [], width = Infinity, owns = () => true, aside = 0.6 } = {}) {
  const length = name.length * size * NAME_WIDTH * 1.2;
  const step = size / 5;
  const gap = size * 1.05;
  const sparse = (points) => points.filter((_, i) => i % 3 === 0 || i === points.length - 1);
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a));
  // Smoothing shortens the line, so it is measured again afterwards.
  const points = resample(smooth(resample(longest, step), 8), step);
  const span = Math.ceil(length / step);
  const options = [];

  const hop = Math.max(1, Math.floor((points.length - span) / 30));
  for (let start = 0; start + span < points.length; start += hop) {
    const [a, b] = [points[start], points[start + span]];
    const straight = Math.hypot(b[0] - a[0], b[1] - a[1]) / length;
    const centred = 1 - Math.abs((start + span / 2) / points.length - 0.5) * 0.25;
    if (straight > 0.8) options.push({ start, score: straight * centred });
  }
  options.sort((a, b) => b.score - a.score);
  const along = options.map(({ start }) => {
    const run = points.slice(start, start + span + 1);
    if (run.at(-1)[0] < run[0][0]) run.reverse(); // read left to right
    const shifted = offset(run, size * 0.5);
    return { points: sparse(shifted), d: pathOf(shifted.map(([x, y]) => [x.toFixed(1), y.toFixed(1)])) };
  });

  const flat = [0.5, 0.3, 0.7].flatMap((at) => {
    const [x, y] = points[Math.floor(at * (points.length - 1))];
    return [[aside, 0.3], [aside, 0.9], [-aside - length / size / 1.2, 0.3], [-length / size / 2, -0.9], [-length / size / 2, 1.5]]
      .map(([dx, dy]) => ({ x: x + dx * size, y: y + dy * size }));
  }).map(({ x, y }) => ({
    x,
    y,
    points: Array.from({ length: 7 }, (_, i) => [x + (length / 1.2) * (i / 6), y - size * 0.3]),
  }));

  const all = [...along, ...flat].filter((place) => place.points.every(([x]) => x > 0 && x < width));
  const free = all.find((place) => (place.d || owns(place.points[3])) && farFrom(place.points, taken, gap));
  return { ...(free || all[0] || flat[0]), clear: Boolean(free) };
}

function drawName(layer, name, place, size, tone, reservoir) {
  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('class', 'river-name');
  if (tone) group.dataset.tone = tone;
  if (reservoir) group.classList.add('is-reservoir');
  const text = document.createElementNS(SVG_NS, 'text');
  text.setAttribute('font-size', size.toFixed(2));
  if (place.d) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.id = `river-name-${nameSeq += 1}`;
    path.setAttribute('d', place.d);
    path.setAttribute('fill', 'none');
    const along = document.createElementNS(SVG_NS, 'textPath');
    along.setAttribute('href', `#${path.id}`);
    along.setAttribute('startOffset', '50%');
    along.setAttribute('text-anchor', 'middle');
    along.textContent = name;
    text.append(along);
    group.append(path, text);
  } else {
    text.setAttribute('x', place.x);
    text.setAttribute('y', place.y);
    text.textContent = name;
    group.append(text);
  }
  // The halo is its own layer: letters on a path are painted one by one, so a
  // stroke on the text itself would cover the letter before.
  const halo = text.cloneNode(true);
  halo.setAttribute('class', 'river-name-halo');
  halo.setAttribute('aria-hidden', 'true');
  text.before(halo);
  layer.append(group);
}

/**
 * Draw names for `wanted` ([{ id, text, tone, force }]) at a constant screen
 * size. Like on a printed map, a name that would cross another is left out
 * until there is room for it; forced names are always drawn. Names also keep
 * clear of number `badges`.
 */
export function drawNames(layer, data, wanted, scale, badges = []) {
  layer.replaceChildren();
  const taken = [...badges];
  const size = (isSmallMap(data, scale) ? SMALL_NAME_PX : NAME_PX) / scale;
  const lines = { ...data.rivers, ...linesOfKind(data, 'reservoir') };
  const pointCount = (id) => lines[id].flat().length;
  const ordered = [...wanted].sort((a, b) => Number(Boolean(b.force)) - Number(Boolean(a.force)) || pointCount(a.id) - pointCount(b.id));
  for (const { id, text, tone, force } of ordered) {
    const name = text || itemById(id).name;
    const nameSize = force ? size * 1.35 : size;
    const place = placeName(lines[id], name, nameSize, {
      taken,
      width: data.width,
      aside: badges.length ? 1.2 : 0.6,
      owns: ([x, y]) => (isReservoir(id)
        ? nearestReservoir({ x, y }, data.reservoirs, Infinity)
        : nearestRiver({ x, y }, data.rivers, Infinity)) === id,
    });
    if (!place.clear && !force) continue;
    taken.push(...place.points);
    drawName(layer, name, place, nameSize, tone, isReservoir(id));
  }
}

/* --- number badges -------------------------------------------------------- */

/** One spot on each item, spread so that numbers stay clear of each other. */
export function badgeSpots(data) {
  const options = ITEMS.map(({ id }) => {
    if (isReservoir(id)) return [data.reservoirs[id].at];
    const points = resample(data.rivers[id].reduce((a, b) => (b.length > a.length ? b : a)), 2);
    return [0.5, 0.38, 0.62, 0.26, 0.74, 0.14, 0.86].map((at) => points[Math.floor(at * (points.length - 1))]);
  });
  const spots = options.map((list) => list[0]);
  for (let round = 0; round < 4; round += 1) {
    options.forEach((list, i) => {
      const room = (point) => Math.min(...spots.map((other, j) => (j === i ? Infinity : Math.hypot(other[0] - point[0], other[1] - point[1]))));
      spots[i] = list.reduce((best, point) => (room(point) > room(best) + 2 ? point : best));
    });
  }
  return Object.fromEntries(ITEMS.map(({ id }, i) => [id, spots[i]]));
}
