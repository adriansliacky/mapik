# Mapík: technical documentation

Live application: **https://mapik.adriansliacky.sk/**

Mapík (English: Mapik) replaces the Slovak school program Editor máp 2 (2010)
in the browser. It has the same eight maps, drawn again from open map data, the
same games and difficulty levels, plus a map editor, a city atlas, a blind map of
Slovak rivers and reservoirs, touch controls, a dark theme and a complete
English interface alongside the Slovak one. It is an independent project, not
affiliated with Editor máp 2 or its authors.

The project is plain HTML, CSS and JavaScript. There is no framework, no
database, no backend and no build step.

---

## 1. What is included

### Original activities

- **Vyskúšaj sa!** — all eight maps and all tests from `data/config.xml`.
  A question shows 3, 5 or 7 candidate pins; one belongs to the requested
  object. Scoring is the share of correct answers.
- **Traf sa!** — seven original maps (the original configuration excludes
  Australia for this activity). The player clicks the map; the original
  distance formula converts the miss distance into points. Feedback thresholds
  match the original game.
- **Poskladaj!** — seven original maps (the original configuration excludes
  Slovakia for this activity). The object starts in the centre of the map and
  must be dragged to its real position. The original tolerance is 15 map units.

All activities support the original question counts, levels, timer and result
messages. The result card can be closed and reopened without leaving the game.

The setup dialog shows every choice at once: map, topic, difficulty with the
number of options or objects, and question count. One line above the start
button sums up what will be played. On phones the maps scroll sideways.

Long city and geographical-object names in the mission HUD wrap instead of
being clipped. The map resizes smoothly as the HUD grows.

### Blind map: rivers and reservoirs

Exam practice for the school worksheet: rivers 1–35 and reservoirs 36–51. Orava
is both a river and a reservoir, so every question says which kind it means and
only that kind can be picked.

- **Find** — a name is given, the player clicks the river or the reservoir dot. A touch only
  proposes a place and is confirmed with a button, because a finger covers
  several lines.
- **Name** — a river or reservoir is highlighted, the player picks one of four names. The
  wrong options are its neighbours.
- **Mock exam** — all 51 names are placed on one map and marked at the end. An
  unfinished exam is kept in `localStorage` and can be resumed.
- **Study the map** — names along the rivers with a short description.
- Sets: rivers 1–19, 20–35 or 1–35, reservoirs 36–51, everything, or only the
  player's own mistakes. A name
  counts as known after two correct answers in a row.
- **My mistakes** lists what was missed, the most often missed first, with the
  name it was last confused with; that name is then always among the four
  choices. A missed item comes back three questions later until it is answered.
  Only the first try is scored and saved, so a mistake is cleared by a right
  first try. With more than 10 mistakes a round takes the 10 hardest, unless the
  player turns that off.
- **I don't know** shows the answer and counts as a wrong one.
- **Again** repeats the same questions in a new order.

The home page leads with this mode until the moment in `data-rivers-until` on
`<html>`, then with Traf sa! again. The mode itself is permanent.

### Rename notice

Until `data-rename-until` on `<html>` (28 February 2027), the home page shows a
small notice that the site is now called Mapík and lives at
`mapik.adriansliacky.sk`. `js/boot.js` decides before first paint; closing it is
remembered in `localStorage` under `mapik.renameNotice.v1` (`js/notice.js`).

### Languages

- Slovak and English UI, including game messages, result cards, editor labels,
  help and accessibility labels.
- **Automatic** language detection on the first visit: Slovak browsers get
  Slovak, every other browser gets English.
- A language selector is available from the **Settings** button on the home
  header. The choice is stored locally.
- Proper geographic names remain in their original form. Generic object types
  such as `jazero`, `púšť` or `vodná nádrž` are translated in English mode; the
  original map data is never modified.

### Sound

- Short, quiet Web Audio cues for correct/wrong answers, distance scores and
  final results. There are no external audio files and no background music.
- Sound starts only after a user gesture, so browsers never autoplay it.
- Mute from the **speaker button** in the home header, the **Sound** switch in
  Settings, or the `M` shortcut. The choice is stored in
  `localStorage` under `editorMap2.sound.v1`.

### Map editor

- New/Open/Save/Save As for the original `.mef` files. The editor uses the File
  System Access API when available and falls back to download/file-picker
  behaviour.
- Full object tree with expand/collapse, search, visibility states and counts.
- Layer and object visibility, including parent/child state propagation.
- Original 32-colour palette plus transparency and a custom colour picker.
  Supports the original `replaceColor`, `colorAdd` and `overrideColor` modes,
  including the special `0x010101` value.
- Custom marks: add to any branch, move, rename, hide or delete. Marks are
  stored in the `.mef` file.
- Drawing: line, rectangle, ellipse and freehand; colour, thickness 0–4 and
  fill; undo of the last drawing. Drawings are stored in `drawinglist`.
- Zoom, pan, fit, mouse wheel, pinch zoom, mobile slide-over tree, drawing
  toolbar and keyboard shortcuts.
- PNG/JPEG export at low/medium/high resolution, whole map or current view,
  with an optional watermark.
- Print support for paper or PDF.
- About dialog with the author, the map data credit and a contact link; the
  editor's help button opens the same help dialog as the rest of the app.

Activities always use a clean copy of the original `.mef` data, matching the
original `Fileman.getNewMapData` behaviour. An in-progress editor document is
never leaked into a game.

### City atlas

- All 74 Slovak cities with original coordinates, names and `testLevel`.
- Diacritic-insensitive search and cumulative difficulty filters.
- Selection on the map or in the list.
- Training for one city or the whole filtered list.
- CSV export, local statistics and shareable result text.

---

## 2. Running locally

Requirements: **Node.js 18+**. There are no dependencies and no `npm install`
step.

```bash
cd webapp
npm start
# or: node server.mjs
```

Open <http://localhost:8124/>. The server is reachable only from this
computer. Start it with `HOST=0.0.0.0` to open it to phones on the same Wi-Fi;
it then prints the Network address.

Do not open `index.html` through `file://`; ES modules, fetches and SVG scenes
require an HTTP server.

Run the test suite and the syntax check from `webapp/`:

```bash
npm test          # Node test suite
npm run lint:js   # parse every JavaScript module
npm run verify    # lint + tests
```

---

## 3. Project structure

```text
webapp/
├─ index.html                 – application shell and dialogs
├─ 404.html                   – page for unknown addresses
├─ css/
│  ├─ base.css                – colours, type, buttons, dialogs, both themes
│  ├─ home.css                – home page
│  ├─ play.css                – map viewport, river map, games
│  ├─ atlas.css               – city atlas
│  └─ editor.css              – map editor and printing
├─ js/
│  ├─ boot.js                 – picks the hero before first paint
│  ├─ campaign.js             – hero deadline
│  ├─ notice.js               – closes the rename notice
│  ├─ hero.js                 – live question on the home page
│  ├─ rivers-core.js          – list of names, questions, grading, progress
│  ├─ rivers-map.js           – map scene, names and number badges
│  ├─ rivers.js               – picker, rounds, exam, results
│  ├─ fullscreen.js           – full-screen buttons
│  ├─ app.js                  – legacy quick game, atlas, statistics
│  ├─ cities.js               – 74 cities with original coordinates
│  ├─ scoring.js              – original city scoring
│  ├─ modes.js                – quiz/puzzle modes and statistics
│  ├─ map-gestures.js         – testable pinch/zoom/pan mathematics
│  ├─ map-view.js             – shared SVG map renderer and gestures
│  ├─ classic.js              – application entry point and deep links
│  ├─ classic-data.js         – config.xml, .mef and XML helpers
│  ├─ classic-ui.js           – overlays, toasts and confirmations
│  ├─ classic-activities.js   – the three original activities
│  ├─ quiz-selection.js       – original group cycling, targets and candidates
│  ├─ i18n.js                 – language detection, DOM localizer and helpers
│  ├─ translations.js         – Slovak → English UI, help and config messages
│  └─ editor.js               – tree, colours, marks, drawing, files, export
├─ data/
│  ├─ config.xml              – generated activity/test configuration
│  ├─ maps.json               – map index and dimensions
│  ├─ rivers.json             – generated rivers and reservoirs
│  └─ maps/*.mef              – eight generated map datasets
├─ assets/
│  ├─ maps/*.svg              – vector scenes for all eight maps
│  ├─ fonts/                  – Alegreya Sans (SIL Open Font License)
│  ├─ thumbs/*.png            – map thumbnails
│  ├─ slovakia-map.svg        – atlas/quick-game base map
│  ├─ slovakia-map-vuc.svg    – map with regional boundaries
│  ├─ share/*.png             – 1200 × 630 share images
│  └─ icon.svg                – the Mapík mark; the PNG icons are rendered from it
├─ tests/                     – Node test suite
├─ scripts/check.mjs          – JavaScript syntax verification
├─ scripts/fetch-map-sources.mjs – downloads the open map sources
├─ scripts/build-maps.mjs     – builds all maps, config.xml, cities.js, rivers.json
├─ scripts/build-pages.mjs    – builds the search pages, sitemap and llms.txt
├─ server.mjs                 – local/LAN preview server
├─ manifest.webmanifest
└─ README.md                  – this document
```

The repository root also contains:

- `README.md` — bilingual, layperson-friendly project overview
- `DEVELOPMENT.md` — local preview, verification and approval-based release flow
- `DEPLOYMENT.md` — Cloudflare deployment guide
- `CUSTOM_DOMAIN.md` — DNS setup of `mapik.adriansliacky.sk`
- `screenshots/` — README illustrations

---

## 4. Map data and original formats

`data/config.xml` defines the map lists, tests, groups and default difficulty
levels. The `.mef` files contain the object tree, coordinates, labels, colours,
visibility and mark metadata used by the original application.

The `.mef` files, `config.xml` and the SVG scenes under `assets/maps/` are generated
from Natural Earth, Wikidata and OpenStreetMap by `scripts/build-maps.mjs`
(see `DATA_SOURCES.md` in the repository root). The
renderer applies the `.mef` colours and visibility at runtime. All assets are
loaded with relative paths so the app works both at the domain root and under a
subpath.

### Map aspect ratios

The maps are intentionally landscape-oriented finite canvases. In portrait the
whole map is fitted by width; in landscape or after zooming, the available map
area is used more fully. The fitted view is fixed in place and panning begins
only after the user zooms in.

---

## 5. Interaction model

- **Fit / default view** — the map is centred and locked. One-finger drags do
  not move it. The fitted view is the frame button and the `0` shortcut.
- **Zoom in** — wheel, trackpad pinch, two-finger pinch, `+`/`−`, double-tap or
  double-click. Zoom is anchored at the cursor/finger midpoint.
- **One-finger zoom** - double-tap and keep the finger down, then slide down to
  zoom in or up to zoom out. This matches Google Maps' published gesture
  direction. A normal double tap also animates its zoom instead of jumping.
- **Pan** — one finger or mouse drag after zooming. Inertia and elastic edges
  make the map feel like a map canvas, not a frozen image.
- **Between questions** - after an answer the camera fits both the guess and
  the correct location on screen, zooming out only as far as that pair needs.
  Moving to the next question then animates back to the fitted view over
  240 ms with no layout shift. Reduced-motion users get the instant reset.
- **Stable HUD** - on narrow screens a two-line target name expands the mission
  HUD with a measured height transition instead of jumping. The floating
  **Next** action is always docked above the bottom map controls; the review
  camera reserves its exact height so both markers and labels stay clear of it.
- **Guess score and distance** - the distance game shows the 0-100 points and
  the kilometres for the guess instead of raw map units. Kilometres come from
  each original map's printed scale bar. Compact layouts also show a
  **Last guess** stat. The final result lists each guess's distance in
  kilometres and the average distance from the correct location.
- **Tap safety** - the final touch after a pinch, pan or double-tap never counts
  as an answer. Taps on map controls never answer. Puzzle pieces require a real
  tap; a drag does not submit.
- **Aim! touch taps** - a touch tap is held silently for about 210 ms, just
  longer than the 200 ms double-tap window. If no second tap arrives, the
  guess, correct location, guide line and score card appear together. Nothing
  is drawn while waiting, so panning, pinching and double-tap/double-tap-drag
  zoom never flash a marker or result. Mouse clicks answer immediately.
- **New question** — each question starts from the full fitted map. In
  `Traf sa!`, the view zooms out if the guess or correct point is outside the
  viewport.

### Mobile layout

- **Portrait** — compact one-row HUD: target, points and question. The map controls remain bottom-right.
- **Landscape** — the HUD moves to a compact left side rail and the map gets the full remaining height. The
  mission, points/question counters and controls stay readable at 568×320.
  This applies to classic activities, the quick game and the editor (which
  compacts its toolbar).
- **Safe areas** — controls respect `env(safe-area-inset-*)`.

---

## 6. Keyboard shortcuts

| Key | Action |
| --- | --- |
| `1`–`6` | Homepage: games, editor, atlas and blind map |
| `1`–`4` | Choose the name: pick an answer |
| `Enter` / `Space` | Next question after answering; confirm dialogs |
| `Esc` | Close a dialog/result, or end the current activity |
| `+` / `−` | Zoom in / out |
| `0` | Fit the whole map |
| Arrow keys | Pan the map (hold `Shift` for a larger step) |
| `/` | Atlas search |
| `?` | Open/close help |
| `M` | Mute/unmute sound |
| `Ctrl+S` | Editor: save |
| `Ctrl+Shift+S` | Editor: save as |
| `Ctrl+O` | Editor: open |
| `Ctrl+N` | Editor: new map |

Shortcuts are ignored while typing in an input or when a blocking dialog is
open.

---

## 7. Languages

The source language is Slovak. English is applied by
[`js/i18n.js`](js/i18n.js) and the dictionary in
[`js/translations.js`](js/translations.js).

- The stored preference is `auto`, `sk` or `en` in
  `localStorage` under `editorMap2.language`.
- **Auto** resolves to Slovak only when the browser language starts with `sk`;
  all other languages get English.

## 8. Navigation and browser history

Screens are reflected in the URL and in `history.state`, so the browser back and
forward buttons move between the app screens instead of leaving the page:

- Home — `/`
- Atlas — `?view=atlas`
- Activity setup — `?mode=test|distance|puzzle&map=...`
- Activity game — the same URL with `autostart=1`
- Editor — `?editor=1&map=...`
- Blind map picker — `?mode=rivers`
- Blind map round — `?mode=rivers&format=find|name|exam|learn&set=main|small|rivers|reservoirs|all|mistakes`
- Legacy city training — `?view=game` with a game snapshot in history state

Changing the setup map/test/level/question count uses `replaceState`, so review
history stays clean. Browser navigation to another screen closes open overlays
first. The Settings and Help dialogs are history entries too, so **Back** closes
them and **Forward** reopens them without leaving the current screen. The
visible **← Home** component appears on the atlas and editor screens.
- Static markup is localised through exact source-string keys and, for mixed
  inline markup, `data-i18n-html` attributes.
- Dynamically generated game/editor text is translated by the same dictionary,
  with a small set of patterns and `t()` templates for sentences containing
  numbers or names.
- Original `config.xml` game messages have explicit English equivalents in
  `GAME_MESSAGES_EN`; the original map data and object names are never modified.
- The `<html lang>`, document title, meta description, ARIA labels and control
  tooltips all follow the selected language.

To add a new UI string, put the exact Slovak source in `EN` (or a mixed-markup
version in `EN_HTML`). If it contains a number or a name, add a pattern in
`translateCore()` or an `EN_TEMPLATES` entry and call `t()`.

---

## 9. Deep links

- `/?mode=test` — open the setup for **Vyskúšaj sa!**
- `/?mode=distance&map=svet` — open the setup for **Traf sa!** on the world map
- `/?mode=puzzle&map=europa` — open the setup for **Poskladaj!** on Europe
- `/?mode=test&map=slovensko&testIndex=0&levelIndex=2&numQ=5&autostart=1`
  — start a game directly
- `/?editor=1&map=europa` — open the editor with the Europe map

Supported map keys: `slovensko`, `svet`, `europa`, `afrika`, `azia`,
`severna_amerika`, `juzna_amerika`, `australia`.

---

## 10. Persistence and privacy

- Activity setup, the last editor map, best results, blind map progress and an
  unfinished exam are stored in `localStorage` in the browser.
- There is no analytics, tracking, account system or server-side storage.
- Replacing the browser storage or using a private window resets local data.
- The application can be exported as a static site and has no secrets.

---

## 11. Accessibility, themes and responsive design

- Semantic landmarks, visible focus rings and keyboard operation.
- `prefers-color-scheme` light/dark themes; the dark theme uses a dark map
  table with inverted map linework for contrast.
- Fast 110–180 ms opacity/transform motion for screens, dialogs, toasts and
  button feedback; disabled by `prefers-reduced-motion: reduce`.
- Subtle generated sound cues with a persistent mute control and no autoplay
  before the first user interaction.
- Responsive breakpoints tested at 320, 390, 568 (landscape), 768, 1024 and
  1280+ px.
- `aria-keyshortcuts` on the main shortcuts; the help dialog is keyboard
  accessible.
- No horizontal overflow at the supported widths.

---

## 12. Tests and QA

```bash
npm test
```

Coverage includes:

- original scoring, per-map maximum distance, printed scale-bar kilometres and
  puzzle tolerance;
- original quiz group cycling, unused targets and candidate sampling;
- generated map data validation and provenance checks against `software/`;
- question selection and difficulty pools;
- pinch/zoom/pan mathematics, two-point review framing and the locked fitted map;
- silent Aim! tap confirmation, full-answer reveal and double-tap/gesture cancellation;
- the animated next-question reset and its reduced-motion fallback;
- full-length mission names, measured HUD height transitions and docked Next placement;
- per-question kilometres and average distance in the Aim! result;
- map dimensions and all eight maps;
- activity HUD, markers and result flows;
- the list of 51 names, geometry (tributaries and reservoirs meet the right river), questions,
  grading, progress and the hero deadline;
- map picker and activity presets;
- every element id used by a script exists in the page;
- every Slovak interface text has an English version;
- statistics and city training;
- Slovak/English detection, exact translations, plurals and dynamic sentences;
- relative paths, manifest, the rename notice and the Cloudflare configuration;
- reduced-motion and dark-theme source guards.

---

## 13. Deployment

A push to `master` publishes the project to Cloudflare Workers: GitHub Actions
runs `npm run deploy`. The
configuration is [`../wrangler.jsonc`](../wrangler.jsonc); `.assetsignore` lists
what stays out of the site.

See [`DEPLOYMENT.md`](../DEPLOYMENT.md) for the complete deployment guide and
[`CUSTOM_DOMAIN.md`](../CUSTOM_DOMAIN.md) for the DNS record.

The command runs `npm run verify` first and stops if it fails. The site remains a
plain static site; no server is required.

Local changes are previewed first and deployed only after approval. The full
loop is documented in [`../DEVELOPMENT.md`](../DEVELOPMENT.md).

### Search indexing

The games live on one address, so `scripts/build-pages.mjs` also builds plain
HTML pages that can be found on their own:

| Page | Slovak | English |
|---|---|---|
| Start | `/` (the app) | `/en/` |
| Rivers and reservoirs | `/slepa-mapa-slovenska/` | `/en/slovakia-rivers-map-quiz/` |
| Cities | `/mesta-slovenska/` | `/en/slovakia-cities-map-quiz/` |

Lists and maps come from the game data. Never edit the generated files; change
the script or the data and run `npm run build:pages`. It also writes
`sitemap.xml`, the addresses in `indexnow.json`, `llms.txt` and the blind map for
printing. `tests/pages.test.mjs` fails when they are out of date. After a real
change of a page, update its `updated` date in the script.

- Links can choose the language with `?lang=sk` or `?lang=en`. It is not saved.
- Crawlers always get the Slovak home page, because their browser reports
  English whoever they search for (`isCrawler` in `js/i18n.js`).
- Google gives `llms.txt` no special treatment; it is there for other assistants.
- The share images in `assets/share/` are 1200 × 630 screenshots of the maps.

`npm run deploy` also pings **IndexNow** after each deployment. One
submission covers Bing, Yandex, Seznam, Naver and other participating engines.
The public key is in `indexnow.json` and `<key>.txt`; run the same ping locally
with `npm run indexnow`, or print the payload with
`node scripts/indexnow.mjs --dry-run`.

Google does not use IndexNow. The site is a URL-prefix property in Google Search
Console, verified by `google6deceeae7941a6c1.html`. **Keep that file**: without
it the property loses access. After adding a page, use **URL Inspection →
Request indexing** there, and check **Indexing → Pages** for problems.

Bing Webmaster Tools (`bing.com/webmasters`), Yandex Webmaster
(`webmaster.yandex.com`), Seznam Webmaster and Naver Search Advisor
(`searchadvisor.naver.com`) are useful for diagnostics but are not required for
discovery once the sitemap and IndexNow ping are live. Bing Webmaster Tools can
import a site directly from Google Search Console. Google does not use
IndexNow, so Search Console is required for faster Google discovery.

One IndexNow notification also helps Bing-powered products such as Copilot,
ChatGPT Search and DuckDuckGo, which draw on the Bing index.

Indexing is not instant; it normally takes days and depends on search engines
crawling the site and finding links to it.

---

## 14. Credits

- Mapík: **Adrian Sliacky** (<https://adriansliacky.sk/>), also the contact for
  questions and takedown requests.
- Map data: © OpenStreetMap contributors (ODbL), Natural Earth and Wikidata;
  see [`DATA_SOURCES.md`](../DATA_SOURCES.md).

Mapík is an independent project, not affiliated with Editor máp 2 or its
authors. The map data credit is one line in the footer, in the About dialog
(`index.html`) and in the search pages (`WORDS` in `scripts/build-pages.mjs`).
The site used to run at em.adriansliacky.sk under the name Editor máp 2.
