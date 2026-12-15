# Mapík

Mapík (English: Mapik) is a free browser geography game by Adrian Sliacky that replaces the 2010 school program Editor máp 2: the same eight maps and three activities, a blind map of 35 Slovak rivers and 16 reservoirs with a mock exam, a 74-city atlas, and a map editor. Static site published at <https://mapik.adriansliacky.sk/> from `webapp/` on Cloudflare Workers. It used to be called "Editor máp 2" and ran at em.adriansliacky.sk.

## Stack
- Vanilla HTML, CSS and JavaScript (ES modules). No framework, no bundler, no build step.
- Node.js 18+ only for the local server and tests. No npm dependencies; `npm install` is not needed.
- `webapp/` is the site root. All map data is built from open sources (Natural Earth, Wikidata, OpenStreetMap) by `webapp/scripts/build-maps.mjs`; see `DATA_SOURCES.md`. `software/` holds the 2010 program for reference only; nothing from it may ship.

## Run
```powershell
cd webapp
npm start          # http://localhost:8124/  (set PORT=8125 if busy)
```

Do not open `index.html` through `file://`; ES modules and `.mef`/SVG fetches need HTTP.

## Test
```powershell
cd webapp
npm run verify       # parse every JS module, then run the Node test suite
npm run fetch:maps   # download the open map sources into webapp/data-src/ (git-ignored)
npm run build:maps   # rebuild all eight maps, config.xml, cities.js, rivers.json, map-scales.js
npm run build:rivers # rebuild only the Slovakia map and data/rivers.json
npm run build:pages  # rebuild the search pages, sitemap.xml and llms.txt
```

`npm test` also validates the generated map data and checks provenance: no shipped file may be a byte copy of a file in `software/` or carry the 2010 program's signature. For UI changes, also load the page in a real browser and confirm there are no console errors.

## Deploy
A push to `master` that touches the site publishes it: `.github/workflows/deploy.yml` runs `npm run deploy`, which runs `npm run verify` and publishes to Cloudflare (`wrangler.jsonc`). The same command in `webapp/` publishes by hand (needs `npx wrangler login` once). Only push reviewed, approved changes. See `DEPLOYMENT.md`.

## Constraints
- Never edit generated map files by hand: `webapp/data/maps/*.mef`, `webapp/data/config.xml`, `webapp/data/maps.json`, `webapp/data/rivers.json`, `webapp/assets/maps/*.svg`, `webapp/assets/thumbs/*.png`, `webapp/js/cities.js`, `webapp/js/map-scales.js`. Change `webapp/scripts/build-maps.mjs` or `webapp/scripts/maps/*`, then rerun `npm run build:maps` and `npm run verify`.
- Never copy geometry, coordinates, labels, colours or item lists from `software/` or from the pre-rebuild history. Downloads in `webapp/data-src/` are untrusted: parse them with `JSON.parse` only.
- Never edit `webapp/en/`, `webapp/slepa-mapa-slovenska/`, `webapp/mesta-slovenska/`, `webapp/sitemap.xml` or `webapp/llms.txt` by hand; change `webapp/scripts/build-pages.mjs`.
- The home hero shows the blind map exam until `data-rivers-until` on `<html>` in `webapp/index.html`, then Traf sa!. The blind map stays available.
- Keep the interface bilingual (Slovak/English); translation wiring is described in `DEVELOPMENT.md`.
- Follow the motion limits in `DEVELOPMENT.md`: 110–180 ms, opacity/transform only, respect `prefers-reduced-motion`.
- Mapík is an independent product, not affiliated with Editor máp 2 or its authors. Name the original only to identify it ("nahrádza program Editor máp 2"), never as our name, and never call Mapík its new, official or web version, a remake, port or clone. Slovak "Mapík", English "Mapik".
- Map data comes from open sources (OpenStreetMap ODbL, Natural Earth, Wikidata); credit them with the map data line in the footer, About, the Slovakia map views and the search pages (see `DATA_SOURCES.md`). Contact: <https://adriansliacky.sk/>. Public open-source repo: <https://github.com/adriansliacky/mapik> (MIT for code, ODbL for OSM-derived Slovakia data). Never link the old school GitHub account.
- The home page shows a rename notice until `data-rename-until` on `<html>` in `webapp/index.html` (2027-02-28).
- The repository is self-contained and uses relative paths. It was moved here from `Downloads` on 2026-11-27; do not reintroduce machine-specific absolute paths.

Further reading: `DEVELOPMENT.md`, `DEPLOYMENT.md`, `CUSTOM_DOMAIN.md`, `webapp/README.md`.
