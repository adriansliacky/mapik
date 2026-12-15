# Map data sources

**Credit line:** Map data © OpenStreetMap contributors (ODbL), Natural Earth (public domain) and Wikidata (CC0).

Every map, city list, river line and game message the site ships is built by
`webapp/scripts/build-maps.mjs` from the open sources below. Nothing is taken
from the 2010 program in `software/`. The provenance tests in
`webapp/tests/provenance.test.mjs` check that no shipped file is a byte copy of
a file in `software/` and that none carries the original program's signature.

## Sources

| Source | Licence | What it feeds | Attribution |
| --- | --- | --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/), vector data from [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector), pinned to commit `ca96624a56bd078437bca8184e78163e5039ad19` | Public domain | World and continent maps: states, Australian states, populated places, rivers, lakes, seas and oceans, surface units, islands, waterfalls, the Ural range used for the Europe–Asia line | Not required; credited anyway |
| [Wikidata](https://www.wikidata.org/) via the SPARQL endpoint | CC0 1.0 | Slovak names of states, capitals, cities, rivers, lakes, seas and regions; Slovak towns with population (the 74-city atlas and the town layer); geomorphological units of Slovakia (points); river lengths used to pick world rivers | Not required; credited anyway |
| [OpenStreetMap](https://www.openstreetmap.org/) via the Overpass API | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | Slovakia map: state border, kraje, okresy, national parks and protected landscape areas, the 35 rivers and 16 reservoirs of the blind map | **Required:** “© OpenStreetMap contributors” wherever the Slovakia map or river blind map is shown or redistributed |

The exact OSM relation ids, Wikidata queries and Natural Earth layers are listed
in `webapp/scripts/maps/catalog.mjs` and `webapp/scripts/fetch-map-sources.mjs`.

## ODbL note

The Slovakia map (`webapp/data/maps/slovensko.mef`, `webapp/assets/maps/slovensko.svg`,
`webapp/assets/slovakia-map*.svg`, `webapp/assets/slepa-mapa-slovenska-rieky.svg`,
`webapp/data/rivers.json` and `webapp/js/cities.js`, as far as they derive from
OSM) is a Produced Work of a Derivative Database of OpenStreetMap. Anyone who
redistributes these files, or a database extracted from them, must keep the
“© OpenStreetMap contributors” credit and offer the derived data under ODbL.
The rest of the site's code is not affected by this.

## What is our own

- Selection of curated sets: which rivers, cities, lakes, seas, islands and
  surface units appear, and at which difficulty level. The rules are in
  `webapp/scripts/maps/world.mjs`, `continents.mjs` and `slovakia.mjs`.
  Which seas are coloured by default is measured from the data: a sea is
  shown when most rays from inside it reach land within 1 500 km and it lies
  outside the polar circles (`webapp/scripts/maps/seas.mjs`); the others stay
  in a hidden "ostatné moria" layer.
- Conventional lines drawn from textbook definitions, not from any source
  file: the limits between the oceans (20° E, 146.9° E, the Cape Horn
  meridian and 60° S, `webapp/scripts/maps/water.mjs`) and the Kuma–Manych
  stretch of the Europe–Asia border, as a few waypoints of our own
  (`webapp/scripts/maps/world.mjs`).
- The coloured water on the continent maps: a margin of 600 km round the
  convex hull of the map's own land, cut by the map sheet
  (`webapp/scripts/maps/water.mjs`).
- Projections and framing. Each map uses a standard projection whose
  parameters were chosen to frame the region the way a school atlas does.
- Colours, symbols, stroke widths and label sizes (`webapp/scripts/maps/style.mjs`).
- Game messages in Slovak and English.

## Rebuilding

```powershell
cd webapp
npm run fetch:maps   # download sources into webapp/data-src/ (git-ignored)
npm run build:maps   # rebuild all eight maps, config.xml, cities.js, rivers.json, map-scales.js
npm run verify
```

Downloads are treated as untrusted data: they are saved under
`webapp/data-src/`, parsed with `JSON.parse` only, and never executed.
