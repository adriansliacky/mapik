/* ------------------------------------------------------------------------- */
/* Map colours per category. They follow the conventions the maps of this    */
/* site have always used at first sight (white land, black borders, blue     */
/* water, yellow capitals, grey towns, blue graticule) so the default view   */
/* looks familiar; the drawings themselves are generated from open data.    */
/* The dark theme inverts the whole scene with a CSS filter. Line widths     */
/* are screen pixels (the app uses non-scaling strokes).                     */
/* ------------------------------------------------------------------------- */

export const STYLE = {
  land: '#ffffff',
  coast: { stroke: '#1f1f1f', width: 0.7 },
  stateFill: '#ffffff',
  stateBorder: { stroke: '#000000', width: 0.8 },
  slovakiaBorder: { stroke: '#111111', width: 2, dash: '12 8' },
  /* where the border follows a river it is drawn solid, under the river */
  slovakiaRiverBorder: { stroke: '#111111', width: 1.8 },
  kraj: { stroke: '#007f00', width: 1.2 },
  okres: { stroke: '#2fb52f', width: 0.6 },
  nationalPark: { fill: '#ff8800', opacity: 0.35, stroke: '#e07000', width: 0.9 },
  landscapeArea: { fill: '#ff2a2a', opacity: 0.22, stroke: '#d81b1b', width: 0.8 },
  reservoir: { fill: '#0000bf', stroke: '#0000bf', width: 0.4 },
  lake: { fill: '#2222ff', stroke: '#000000', width: 0.5 },
  river: '#2222ff',
  graticule: { stroke: '#0066bf', width: 0.8 },
  sea: '#0099ff',
  ocean: '#7fccff',
  seaOutline: { stroke: '#000000', width: 0.4 },
  oceanLimit: { stroke: '#000000', width: 0.6 },
  waterEdge: { stroke: '#000000', width: 0.8 },
  /* surface units: mountains, lowlands, highlands and deserts */
  mountains: '#dfbf8f',
  lowlands: '#7fdf7f',
  highlands: '#afaf00',
  unitOutline: { stroke: '#000000', width: 0.6 },
  island: { fill: '#bbbbbb', stroke: '#000000', width: 0.6 },
  invisibleFill: { fill: '#ffffff', opacity: 0 },
  capital: '#ffff00',
  city: '#888888',
  slovakTown: '#000000',
  unit: '#c000c0',
  waterfall: '#2222ff',
  scale: '#111111',
};

/** mef nodeColor for objects whose look comes from the scene. */
export const BASE_COLOR = '0x010101';

export const hexValue = (hex) => `0x${hex.slice(1)}`;
