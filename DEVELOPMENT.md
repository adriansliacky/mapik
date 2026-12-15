# Development and release workflow

This repository is a static site. There is no bundler, database or backend.
Everything runs from **`webapp/`** and is published to Cloudflare.

## Requirements

- Node.js **18+** (tested with current Node).
- No `npm install` is required; there are no dependencies.

## Local preview

```powershell
cd webapp
npm start
```

Open <http://localhost:8124/>. Only this computer can reach it. To test touch
gestures on a phone on the same Wi-Fi, start it with
`$env:HOST='0.0.0.0'; npm start` and open the printed Network address.

Do not open `index.html` with `file://`; ES modules and the `.mef`/SVG fetches
need HTTP.

If port 8124 is already in use:

```powershell
$env:PORT=8125; npm start
```

## Verification

```powershell
cd webapp
npm run lint:js   # parse every JavaScript module
npm test          # Node test suite
npm run verify    # lint + tests
```

Useful checks after a UI change:

- **Languages** — open **Settings** (the sliders icon), switch between Slovenčina and English,
  reload, and confirm the choice is remembered. With no stored preference,
  `navigator.language` decides: `sk-*` → Slovak, everything else → English.
- **Landscape HUD** — test at 568×320, 667×375 and 844×390. The controls should
  form a rail beside the map and nothing should scroll horizontally.
- **Map data** — `npm test` validates every generated map (object counts per
  category, coordinates on the canvas, config groups) and checks provenance
  against `software/`.
- **Activities** — exercise all three games, the setup dialog, a result card and
  the editor on at least one map.
- **Console** — no errors in the browser console.

## Feature workflow

1. **Implement locally.** Do not push while a feature is being reviewed.
2. **Verify** with `npm run verify` and a browser pass.
3. **Preview** at <http://localhost:8124/>. The user reviews the real app.
4. **Wait for explicit approval.** Only then commit and push.
5. **The push publishes** to <https://mapik.adriansliacky.sk/> once the tests pass
   on GitHub. Check the run in the repository's **Actions** tab.

Commit in small, atomic steps while working; keep the working tree clean before
the preview. Never deploy an unapproved change.

## Motion guidelines

The interface motion is intentionally small: 110–180 ms, ease-out, and limited
to opacity/transform so it never causes layout shift. Simple feedback is around
100 ms; dialogs and screen changes are around 140–160 ms. This follows common
guidance from [Nielsen Norman Group](https://www.nngroup.com/articles/animation-duration/)
and [IBM Carbon](https://www.carbondesignsystem.com/building-blocks/foundations/motion/).

Rules:

- Do not animate for longer than ~200 ms unless there is a strong reason.
- Prefer opacity and transform; avoid width, height, top and left animations.
- Do not animate the map during gestures; map motion stays user-driven.
- Every animation must be disabled by `prefers-reduced-motion: reduce`.
- Test the result at 320 px width and in mobile landscape before approval.

## Where changes go

| Change | Main files |
| --- | --- |
| Pages, dialogs, static text | `webapp/index.html` |
| Shared UI, atlas, quick game | `webapp/js/app.js` |
| Original activities, scoring, setup | `webapp/js/classic-activities.js` |
| `.mef`/`config.xml` parsing | `webapp/js/classic-data.js` |
| Original target/candidate selection | `webapp/js/quiz-selection.js` |
| Map rendering and gestures | `webapp/js/map-view.js` |
| Editor | `webapp/js/editor.js` |
| Slovak → English strings | `webapp/js/translations.js` |
| Language engine | `webapp/js/i18n.js` |
| Blind map: data, questions, grading | `webapp/js/rivers-core.js` |
| Pages for search engines, sitemap, `llms.txt` | `webapp/scripts/build-pages.mjs` (`npm run build:pages`) |
| Light or dark theme, Dark Reader, forced dark mode | `webapp/js/theme.js`; style with `:root[data-theme="dark"]`, not a media query |
| Full-screen buttons (`data-fullscreen`) | `webapp/js/fullscreen.js` |
| Blind map: screens and results | `webapp/js/rivers.js`, `webapp/js/rivers-map.js` |
| Home hero and its deadline | `webapp/js/hero.js`, `webapp/js/campaign.js`, `webapp/js/boot.js` |
| Rename notice and its deadline | `webapp/js/notice.js`, `webapp/js/boot.js`, `.rename-notice` in `webapp/css/home.css` |
| Colours, type, buttons, dialogs, both themes | `webapp/css/base.css` |
| One stylesheet per area | `webapp/css/home.css`, `play.css`, `atlas.css`, `editor.css` |
| Tests | `webapp/tests/*.test.mjs` |

## The limited-time hero

`data-rivers-until` on `<html>` in `webapp/index.html` is the moment when the
home page switches from the blind map exam back to Traf sa!. It is an absolute time
with an offset, so it is the same moment for every visitor. The blind map
itself does not depend on it. To run the hero again, set a new time; to preview
the page after the deadline, set one in the past.

`data-rename-until` works the same way for the notice that the site is now
Mapík at mapik.adriansliacky.sk. A visitor who closes it does not see it again
(`mapik.renameNotice.v1` in `localStorage`). To see it again, delete that key.

## River and reservoir data

`webapp/data/rivers.json` is generated together with the Slovakia map. The names
of the 35 rivers and 16 reservoirs are fixed in `webapp/js/rivers-core.js`; their
lines and outlines come from OpenStreetMap relations and ways pinned in
`webapp/scripts/maps/catalog.mjs`. After changing either:

```powershell
cd webapp
npm run build:rivers
```

## Adding a translation

1. Add the exact Slovak source string to `EN` in
   `webapp/js/translations.js`.
2. For markup with inline elements, add a `data-i18n-html` key to `EN_HTML` and
   the attribute to the element in `index.html`.
3. For sentences that contain numbers or names, add a pattern in
   `translateCore()` in `webapp/js/i18n.js` or a template in `EN_TEMPLATES` and
   call `t()` from the game code.
4. Original game messages live in `GAME_MESSAGES_EN` and are read through
   `gameMessage()`.

Proper geographic names are intentionally not translated; they are part of the
generated `.mef` data. Generic type words in object labels are translated in
English mode.

## Data sources

All eight maps, `config.xml`, the city atlas and the river blind map are built
from open data. See [`DATA_SOURCES.md`](DATA_SOURCES.md) for sources, licences
and the required OpenStreetMap credit.

```powershell
cd webapp
npm run fetch:maps   # download into webapp/data-src/ (git-ignored, untrusted)
npm run build:maps   # or --map=<name> for one map
npm run verify
```

- `webapp/scripts/maps/catalog.mjs` pins the Natural Earth commit, OSM ids and
  Wikidata queries.
- `slovakia.mjs`, `world.mjs` and `continents.mjs` select the items and set
  projections, levels and default layers; `style.mjs` holds colours and widths.
- Generated files (`data/maps/*.mef`, `data/config.xml`, `data/maps.json`,
  `data/rivers.json`, `assets/maps/*.svg`, `assets/thumbs/*.png`,
  `js/cities.js`, `js/map-scales.js`) are never edited by hand.
- `software/` keeps the 2010 program for reference. Nothing from it may be
  copied into the site; the provenance tests check that no shipped file is a
  byte copy of a file in it.

## Deployment

See [`DEPLOYMENT.md`](DEPLOYMENT.md). The live site is
<https://mapik.adriansliacky.sk/>. A push to `master` is a release.
