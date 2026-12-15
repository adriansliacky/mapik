/* ------------------------------------------------------------------------- */
/* Turns Overpass JSON (out body; >; out skel) into rings and lines.          */
/*                                                                           */
/* Boundaries that touch share OSM ways, so polygons are assembled from ways */
/* simplified one at a time: neighbours then keep identical edges.           */
/* ------------------------------------------------------------------------- */

export function indexOsm(data) {
  const nodes = new Map();
  const ways = new Map();
  const relations = new Map();
  for (const el of data.elements) {
    if (el.type === 'node') nodes.set(el.id, [el.lon, el.lat]);
    else if (el.type === 'way') ways.set(el.id, el);
    else if (el.type === 'relation') relations.set(el.id, el);
  }
  return { nodes, ways, relations };
}

export function mergeIndexes(...indexes) {
  const out = { nodes: new Map(), ways: new Map(), relations: new Map() };
  for (const index of indexes) {
    for (const key of ['nodes', 'ways', 'relations']) for (const [k, v] of index[key]) out[key].set(k, v);
  }
  return out;
}

/**
 * Joins pieces { a, b, items } whose end nodes meet. `items` is a list of
 * { way, reversed }. Returns joined chains with their items in order.
 */
function stitchPieces(pieces) {
  const open = pieces.map((p) => ({ a: p.a, b: p.b, items: p.items.slice() }));
  const flip = (p) => ({ a: p.b, b: p.a, items: p.items.slice().reverse().map((it) => ({ ...it, reversed: !it.reversed })) });
  const done = [];
  while (open.length) {
    let chain = open.shift();
    let grew = true;
    while (grew && chain.a !== chain.b) {
      grew = false;
      for (let i = 0; i < open.length; i += 1) {
        let p = open[i];
        if (p.b === chain.b || p.a === chain.a) p = flip(p);
        if (p.a === chain.b) chain = { a: chain.a, b: p.b, items: chain.items.concat(p.items) };
        else if (p.b === chain.a) chain = { a: p.a, b: chain.b, items: p.items.concat(chain.items) };
        else continue;
        open.splice(i, 1);
        grew = true;
        break;
      }
    }
    done.push(chain);
  }
  return done;
}

function wayPiece(index, id) {
  const way = index.ways.get(id);
  if (!way || way.nodes.length < 2) return null;
  return { a: way.nodes[0], b: way.nodes[way.nodes.length - 1], items: [{ way: id, reversed: false }] };
}

/** Geographic points of one way. */
export function wayPoints(index, id) {
  return index.ways.get(id).nodes.map((n) => index.nodes.get(n)).filter(Boolean);
}

/**
 * Rings of a boundary or multipolygon relation, each as a list of
 * { way, reversed } items. Only closed chains are returned.
 */
export function relationRingItems(index, relationId) {
  const rel = index.relations.get(relationId);
  if (!rel) throw new Error(`OSM relation ${relationId} is missing from the download`);
  const outer = [];
  const inner = [];
  for (const m of rel.members) {
    if (m.type !== 'way') continue;
    const piece = wayPiece(index, m.ref);
    if (!piece) continue;
    if (m.role === 'inner') inner.push(piece);
    else if (m.role === 'outer' || m.role === '') outer.push(piece);
  }
  const closed = (chains) => chains.filter((c) => c.a === c.b).map((c) => c.items);
  return { outer: closed(stitchPieces(outer)), inner: closed(stitchPieces(inner)), tags: rel.tags || {} };
}

/** Builds rings from ring items using a per-way geometry function (already projected). */
export function ringsFromItems(itemRings, geometryOfWay) {
  return itemRings.map((items) => {
    const ring = [];
    for (const { way, reversed } of items) {
      let pts = geometryOfWay(way);
      if (reversed) pts = pts.slice().reverse();
      ring.push(...(ring.length ? pts.slice(1) : pts));
    }
    return ring;
  });
}

/** Plain geographic rings of a relation or closed way, for areas drawn alone. */
export function areaRings(index, type, id) {
  if (type === 'way') {
    const way = index.ways.get(id);
    if (!way) throw new Error(`OSM way ${id} is missing from the download`);
    return { outer: [wayPoints(index, id)], inner: [], tags: way.tags || {} };
  }
  const { outer, inner, tags } = relationRingItems(index, id);
  const geo = (w) => wayPoints(index, w);
  return { outer: ringsFromItems(outer, geo), inner: ringsFromItems(inner, geo), tags };
}

/** The main stem of a waterway relation as joined geographic lines. */
export function waterwayLines(index, relationId) {
  const rel = index.relations.get(relationId);
  if (!rel) throw new Error(`OSM relation ${relationId} is missing from the download`);
  const members = rel.members.filter((m) => m.type === 'way' && index.ways.has(m.ref));
  // Mappers mix "main_stream" and empty roles along one river; side arms,
  // tributaries and springs have their own roles and are left out.
  const chosen = members.filter((m) => m.role === 'main_stream' || m.role === '');
  const pieces = chosen.map((m) => wayPiece(index, m.ref)).filter(Boolean);
  return stitchPieces(pieces).map((chain) => ringsFromItems([chain.items], (w) => wayPoints(index, w))[0]);
}
