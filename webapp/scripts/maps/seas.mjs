/* ------------------------------------------------------------------------- */
/* Which named seas a map shows by default.                                  */
/*                                                                           */
/* A school map colours the enclosed and marginal seas next to the coasts,   */
/* not the open-ocean regions that Natural Earth also names (Coral,          */
/* Philippine, Tasman Sea ...), whose outline is mostly straight lines at    */
/* sea. The test: from points spread over the sea, rays in 16 directions;    */
/* the share of rays that reach land within 1 500 km is the sea's enclosure. */
/* Polar seas look enclosed only because of the ice caps, so a sea centred   */
/* beyond a polar circle is left out too. Seas that fail stay available as a */
/* hidden layer.                                                             */
/* ------------------------------------------------------------------------- */

import { pointInRing } from './geo.mjs';

export const SEA_RULE = { minEnclosure: 0.6, reachKm: 1500, polarLat: 66.56 };

const R = 4; // cells per degree
const W = 360 * R;
const H = 180 * R;
let cache = null;

function landRaster(countries) {
  const ras = new Uint8Array(W * H);
  for (const c of countries) {
    for (const poly of c.polygons) {
      const ys = poly[0].map((p) => p[1]);
      const y0 = Math.max(0, Math.floor((90 - Math.max(...ys)) * R));
      const y1 = Math.min(H - 1, Math.ceil((90 - Math.min(...ys)) * R));
      for (let iy = y0; iy <= y1; iy += 1) {
        const lat = 90 - (iy + 0.5) / R;
        const xs = [];
        for (const ring of poly) {
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
            const [ax, ay] = ring[i];
            const [bx, by] = ring[j];
            if ((ay > lat) !== (by > lat)) xs.push(ax + ((lat - ay) / (by - ay)) * (bx - ax));
          }
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i0 = Math.max(0, Math.ceil((xs[k] + 180) * R - 0.5));
          const i1 = Math.min(W - 1, Math.floor((xs[k + 1] + 180) * R - 0.5));
          for (let ix = i0; ix <= i1; ix += 1) ras[iy * W + ix] = 1;
        }
      }
    }
  }
  return ras;
}

/** Enclosure (0–1) of a marine feature with lon/lat `polygons`. */
export function enclosure(polygons, countries) {
  if (!cache || cache.countries !== countries) cache = { countries, ras: landRaster(countries) };
  const { ras } = cache;
  const isLand = (lon, lat) => {
    const x = ((((lon + 180) % 360) + 360) % 360);
    const ix = Math.min(W - 1, Math.floor(x * R));
    const iy = Math.floor((90 - lat) * R);
    return iy >= 0 && iy < H && ras[iy * W + ix] === 1;
  };
  const points = [];
  for (const poly of polygons) {
    const xs = poly[0].map((p) => p[0]);
    const ys = poly[0].map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const step = Math.max(0.25, Math.sqrt(((x1 - x0) * (y1 - y0)) / 60));
    for (let x = x0 + step / 2; x < x1; x += step) {
      for (let y = y0 + step / 2; y < y1; y += step) {
        if (pointInRing([x, y], poly[0]) && !isLand(x, y)) points.push([x, y]);
      }
    }
  }
  if (!points.length) return 1;
  let hit = 0;
  for (const [x, y] of points) {
    for (let a = 0; a < 16; a += 1) {
      const th = (a * Math.PI) / 8;
      for (let d = 25; d <= SEA_RULE.reachKm; d += 25) {
        const lat = y + (d / 111) * Math.cos(th);
        if (lat > 89.9 || lat < -89.9) break;
        const lon = x + (d / (111 * Math.max(0.2, Math.cos((y * Math.PI) / 180)))) * Math.sin(th);
        if (isLand(lon, lat)) { hit += 1; break; }
      }
    }
  }
  return hit / (points.length * 16);
}

/** Latitude of the centre of a marine feature (area-weighted ring centroid). */
function centreLat(polygons) {
  let a = 0;
  let cy = 0;
  for (const poly of polygons) {
    const ring = poly[0];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += cross;
      cy += (ring[j][1] + ring[i][1]) * cross;
    }
  }
  return a ? cy / (3 * a) : 0;
}

/** True if a named sea is shown by default (see the rule above). */
export function isMarginalSea(m, countries) {
  if (Math.abs(centreLat(m.polygons)) > SEA_RULE.polarLat) return false;
  return enclosure(m.polygons, countries) >= SEA_RULE.minEnclosure;
}
