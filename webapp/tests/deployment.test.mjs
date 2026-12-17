import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { translateCore } from '../js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function localReferences(html) {
  return [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((value) => !/^(?:[a-z]+:|#|\/\/)/i.test(value));
}

test('app entry point uses only relative asset paths', () => {
  const html = read('index.html');
  const refs = localReferences(html);
  assert.ok(refs.length >= 12);
  for (const ref of refs) {
    assert.ok(!ref.startsWith('/'), `absolute path breaks under a subpath: ${ref}`);
    const file = ref.split(/[?#]/)[0];
    const target = path.join(ROOT, file);
    assert.ok(fs.existsSync(target), `missing local asset: ${ref}`);
  }
  for (const name of ['base', 'home', 'play', 'atlas', 'editor']) {
    assert.ok(html.includes(`<link rel="stylesheet" href="css/${name}.css">`), `${name}.css is not linked`);
  }
});

test('web manifest stays inside the repository subpath', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(Array.isArray(manifest.icons));
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('/'));
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)));
  }
});

test('all JavaScript imports are relative', () => {
  for (const name of fs.readdirSync(path.join(ROOT, 'js'))) {
    if (!name.endsWith('.js')) continue;
    const source = read(path.join('js', name));
    const imports = [
      ...[...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1]),
      ...[...source.matchAll(/import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map((match) => match[1]),
    ];
    for (const specifier of imports) {
      if (/^(?:[a-z]+:|#)/i.test(specifier)) continue;
      assert.ok(specifier.startsWith('./') || specifier.startsWith('../'), `${name} imports an absolute path: ${specifier}`);
      const target = path.resolve(path.dirname(path.join(ROOT, 'js', name)), specifier);
      assert.ok(fs.existsSync(target), `${name} imports a missing file: ${specifier}`);
    }
  }
});

test('the original program\'s help pages are gone and the editor opens the in-app help', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'help')), 'help/ belongs to the original program');
  assert.doesNotMatch(read('js/editor.js'), /help\/index\.html/);
  assert.match(read('index.html'), /id="editorHelpBtn"/);
  assert.match(read('js/app.js'), /\$\('#editorHelpBtn'\)\?\.addEventListener\('click', openHelp\)/);
});

test('Cloudflare deployment files are present', () => {
  const fallback = read('404.html');
  // Served for any depth of unknown path, so its links start at the root.
  assert.match(fallback, /href="\/"/);
  assert.match(fallback, /This address is not on the map/);
  assert.match(fallback, /Táto adresa na mape nie je|Stránka neexistuje/);
  const config = fs.readFileSync(path.join(REPO, 'wrangler.jsonc'), 'utf8');
  assert.match(config, /"directory": "\.\/webapp\/"/);
  assert.match(config, /"not_found_handling": "404-page"/);
  assert.match(config, /"mapik\.adriansliacky\.sk\/\*"/);
  // Tools and tests live in webapp/ but must not be published.
  const ignored = read('.assetsignore').split(/\r?\n/);
  for (const name of ['/scripts', '/tests', '/server.mjs', '/package.json', '/README.md', '/indexnow.json']) {
    assert.ok(ignored.includes(name), `${name} would be published`);
  }
  // Google must find its verification file at the exact address.
  assert.match(read('_redirects'), /^\/google6deceeae7941a6c1\.html \/google6deceeae7941a6c1 200$/m);
});

test('the old address redirects with the mark and carries over progress via /prenos', async () => {
  const { default: worker } = await import('../../redirect/worker.js');
  const { decodeTransferPayload, applyTransferPayload } = await import('../js/moved.js');
  const response = worker.fetch(new Request('https://em.adriansliacky.sk/slepa-mapa-slovenska/?a=1'));
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('Location'), 'https://mapik.adriansliacky.sk/slepa-mapa-slovenska/?a=1#from-em');
  // /prenos serves a noindex transfer helper and rejects open-redirect targets.
  const prenos = worker.fetch(new Request('https://em.adriansliacky.sk/prenos?to=%2F%3Flang%3Dsk'));
  assert.equal(prenos.status, 200);
  assert.match(prenos.headers.get('X-Robots-Tag'), /noindex/);
  assert.match(prenos.headers.get('Cache-Control'), /no-store/);
  const prenosHtml = await prenos.text();
  assert.match(prenosHtml, /https:\/\/mapik\.adriansliacky\.sk\/\?lang=sk/);
  const evil = await worker.fetch(new Request('https://em.adriansliacky.sk/prenos?to=//evil.example/')).text();
  assert.doesNotMatch(evil, /evil\.example/);
  // Payload decoding handles diacritics, rejects unknown keys and does not overwrite existing progress.
  const raw = { 'editorMap2.rivers.v1': '{"Dunaj":2,"Váh":1}', 'evil.key': 'x', 'trafSa.stats.v2': '{"best":90}' };
  const encoded = Buffer.from(JSON.stringify(raw), 'utf8').toString('base64url');
  const decoded = decodeTransferPayload(encoded);
  assert.deepEqual(decoded, raw);
  const store = new Map([['trafSa.stats.v2', '{"best":100}']]);
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  assert.equal(applyTransferPayload(decoded, fakeStorage), 1);
  assert.equal(store.get('mapik.rivers.v1'), '{"Dunaj":2,"Váh":1}');
  assert.equal(store.get('trafSa.stats.v2'), '{"best":100}');
  assert.equal(store.has('evil.key'), false);
  // A static _redirects rule would answer before the Worker and drop the mark.
  assert.ok(!fs.existsSync(path.join(REPO, 'redirect/public/_redirects')));
  assert.ok(fs.existsSync(path.join(REPO, 'redirect/public/google6deceeae7941a6c1.html')));
  assert.match(fs.readFileSync(path.join(REPO, 'redirect/wrangler.jsonc'), 'utf8'), /"html_handling": "none"/);
  const moved = read('js/moved.js');
  assert.match(moved, /'#from-em'/);
  assert.match(moved, /MOVED_DISMISSED_KEY/);
  assert.match(moved, /history\.replaceState/);
  // The router closes open overlays on boot; it must leave the moved dialog alone.
  assert.match(read('js/navigation.js'), /:not\(\.moved-overlay\)/);
  // Every page a redirected visitor can land on loads the dialog.
  assert.match(read('index.html'), /<script type="module" src="js\/moved\.js"><\/script>/);
  assert.match(read('404.html'), /<script type="module" src="\/js\/moved\.js"><\/script>/);
  for (const page of ['en/', 'slepa-mapa-slovenska/', 'mesta-slovenska/', 'en/slovakia-rivers-map-quiz/']) {
    assert.match(read(`${page}index.html`), /<script type="module" src="(?:\.\.\/)+js\/moved\.js"><\/script>/, page);
  }
});

test('the test script runs every test file', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.test, /tests\//);
  const tests = fs.readdirSync(path.join(ROOT, 'tests')).filter((name) => name.endsWith('.test.mjs'));
  assert.ok(tests.includes('map-gestures.test.mjs'));
  assert.ok(tests.includes('rivers.test.mjs'));
});

test('keyboard shortcuts are documented and exposed to assistive technology', () => {
  const html = read('index.html');
  for (const key of ['1', '2', '3', '4', '5', '6']) {
    assert.match(html, new RegExp(`aria-keyshortcuts="${key}"`));
  }
  assert.match(html, /aria-keyshortcuts="Enter Space"/);
  assert.match(html, /aria-keyshortcuts="Control\+S"/);
  assert.match(html, /aria-keyshortcuts="Control\+Shift\+S"/);
  assert.match(html, /aria-keyshortcuts="Shift\+\/"/);
  assert.match(html, /aria-keyshortcuts="\/"/);
  assert.match(html, /Klávesové skratky/);
  assert.match(html, /class="shortcut-list"/);
  assert.match(html, /id="heroPlayBtn"/);
  assert.match(html, /data-classic-preset="hero"/);
});

test('the map picker opens the setup for the selected map', () => {
  const html = read('index.html');
  assert.match(html, /data-classic-map="slovensko"/);
  assert.match(html, /data-classic-map="australia"/);
  const classic = read('js/classic-activities.js');
  assert.match(classic, /preset\?\.mapKey/);
  assert.match(classic, /dataset\.classicMap/);
  assert.match(classic, /keyForConfigMap\(el\) === preset\.mapKey/);
});

test('the hero starts Traf sa on Slovak cities, hard, with ten questions', () => {
  const html = read('index.html');
  assert.match(html, /id="heroPlayBtn"[^>]*data-classic-mode="distance"[^>]*data-classic-preset="hero"/);
  assert.match(html, /Mestá Slovenska, ťažká úroveň, 10 otázok\./);
  const classic = read('js/classic-activities.js');
  const heroFn = /async function startHeroGame\(\) \{[\s\S]*?\n\}/.exec(classic);
  assert.ok(heroFn, 'missing startHeroGame');
  const body = heroFn[0];
  assert.match(body, /mode: 'distance'/);
  assert.match(body, /mapKey: 'slovensko'/);
  assert.match(body, /testLabel: 'mestá'/);
  const testIndex = Number(/testIndex: (\d+)/.exec(body)?.[1]);
  const levelIndex = Number(/levelIndex: (\d+)/.exec(body)?.[1]);
  assert.equal(Number.isInteger(testIndex), true);
  assert.equal(levelIndex, 2);
  assert.match(body, /numQ: 10/);
  assert.match(classic, /classicPreset/);

  // Verify the hero preset matches the Slovak cities test and hard level in config.xml.
  const config = read('data/config.xml');
  const levels = [...config.slice(config.indexOf('<defaultlevels>'), config.indexOf('</defaultlevels>'))
    .matchAll(/<level\b[^>]*label="([^"]+)"[^>]*maxLevel="([^"]+)"/g)];
  assert.deepEqual(levels[levelIndex]?.slice(1), ['ťažká', '3']);

  const distanceList = config.slice(config.indexOf('<distanceMapList>'), config.indexOf('</distanceMapList>'));
  const slovakia = /<map\b[^>]*mapName="Slovensko"[^>]*>([\s\S]*?)<\/map>/.exec(distanceList);
  assert.ok(slovakia, 'missing Slovensko in distanceMapList');
  const tests = [...slovakia[1].matchAll(/<test\b[^>]*label="([^"]+)"[^>]*>([\s\S]*?)<\/test>/g)];
  assert.ok(tests[testIndex], `missing testIndex ${testIndex} in Slovensko distanceMapList`);
  assert.equal(tests[testIndex][1], 'mestá');
  const groups = [...tests[testIndex][2].matchAll(/<group\b[^>]*label="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['mestá']);
});

test('screens participate in browser history and expose visible back navigation', () => {
  const html = read('index.html');
  const app = read('js/app.js');
  const classic = read('js/classic.js');
  const activities = read('js/classic-activities.js');
  const editor = read('js/editor.js');
  assert.match(html, /id="atlasBackBtn" class="nav-back"/);
  assert.match(html, /id="editorBackBtn" class="nav-back"/);
  assert.match(html, /class="nav-back-text">Domov</);
  assert.match(html, /data-nav-atlas/);
  assert.match(html, /data-editor-open/);
  assert.match(app, /registerRoute\('home'/);
  assert.match(app, /registerRoute\('atlas'/);
  assert.match(app, /registerRoute\('game'/);
  assert.match(classic, /registerRoute\('classic-setup'/);
  assert.match(classic, /registerRoute\('classic-game'/);
  assert.match(classic, /registerRoute\('editor'/);
  assert.match(classic, /startRouter\(\)/);
  assert.match(activities, /screen: 'classic-game'/);
  assert.match(editor, /screen: 'editor', mapKey: E\.mapKey/);
});

test('distance feedback uses guess points and exposes a last-guess stat', () => {
  const html = read('index.html');
  const activities = read('js/classic-activities.js');
  const app = read('js/app.js');
  const mapView = read('js/map-view.js');
  assert.match(html, /id="classicLastRow"/);
  assert.match(html, /id="classicLastValue"/);
  assert.match(html, /id="gameLastRow"/);
  assert.match(html, /id="gameLastValue"/);
  assert.match(html, /id="classicDistanceKm"/);
  assert.match(html, /Vzdialenosť/);
  assert.match(html, /Skóre tipu/);
  assert.match(activities, /dom\.lastValue\.textContent = `\$\{score\} b\.`/);
  assert.match(activities, /columns: \[t\('Objekt'\), t\('Vzdialenosť'\), t\('Skóre tipu'\)\]/);
  assert.match(activities, /kilometresForDistance\(context\.mapKey, dist\)/);
  assert.match(activities, /formatKilometres\(data\.km, getLanguage\(\)\)/);
  assert.match(activities, /revealPoints\(\[point, \{ x: targetX, y: targetY \}\], \{[\s\S]*?paddingBottom: Math\.max\(72, bottomPadding\)/);
  assert.doesNotMatch(activities, /ensurePointsVisible/);
  assert.match(app, /dom\.gameLastValue\.textContent = `\$\{score\} b\.`/);
  assert.match(mapView, /fitAnimated\(/);
  assert.match(mapView, /fitBoundsZoom/);
  assert.match(mapView, /_animateCameraTo\(/);
  assert.match(mapView, /oneFingerZoomTarget/);
  // A right answer keeps the player's zoom. A wrong one zooms out, because the
  // right place can be off the zoomed-in map.
  const distanceAnswer = app.slice(
    app.indexOf('function answerDistance'),
    app.indexOf('function renderDistanceFeedback')
  );
  assert.match(distanceAnswer, /if \(!isOnScreen\(target\)\) resetViewAnimated\(\)/);
  const quizAnswer = app.slice(app.indexOf('function answerQuiz'), app.indexOf('function answerPuzzle'));
  assert.match(quizAnswer, /if \(!correct\) resetViewAnimated\(\)/);
  assert.match(read('js/rivers.js'), /if \(!correct\) game\.view\.fitAnimated\(\)/);
});

test('mission HUD height changes are animated instead of jumping', () => {
  const ui = read('js/classic-ui.js');
  const activities = read('js/classic-activities.js');
  const app = read('js/app.js');
  assert.match(ui, /export function animateHeightChange/);
  assert.match(ui, /element\.style\.transition = `height \$\{duration\}ms \$\{easing\}`/);
  assert.match(ui, /prefers-reduced-motion: reduce/);
  assert.match(activities, /animateHeightChange\(dom\.mission/);
  assert.match(activities, /setMissionTarget/);
  assert.match(app, /animateHeightChange\(dom\.gameMission/);
  assert.match(app, /setGameMissionTarget/);
});

test('the floating Next action stays docked at the bottom', () => {
  const activities = read('js/classic-activities.js');
  const app = read('js/app.js');
  assert.match(activities, /GAME\.mapView\?\._fitFrame/);
  assert.match(activities, /nextFloatPending/);
  assert.match(activities, /legendPending/);
  assert.match(activities, /placeDistanceLegend/);
  assert.match(activities, /new ResizeObserver\([\s\S]*?GAME\.mapView\?\.layout\(\)/);
  assert.match(activities, /function nextFloatBottomPadding\(\)/);
  assert.match(activities, /paddingBottom: Math\.max\(72, bottomPadding\)/);
  assert.doesNotMatch(activities, /positionNextFloat/);
  assert.doesNotMatch(activities, /['"]is-top['"]/);
  assert.doesNotMatch(app, /positionNextFloat/);
  assert.doesNotMatch(app, /['"]is-top['"]/);
});

test('Aim! results include kilometre breakdowns and average distance', () => {
  const html = read('index.html');
  const activities = read('js/classic-activities.js');
  const translations = read('js/translations.js');
  assert.match(html, /id="classicResultDistance"/);
  assert.match(html, /id="classicResultDistanceLabel"/);
  assert.match(html, /id="classicResultDistanceValue"/);
  assert.match(activities, /function averageKilometres\(\)/);
  assert.match(activities, /averageKm: averageKilometres\(\)/);
  assert.match(activities, /formatKilometres\(row\.kilometres, getLanguage\(\)\)/);
  assert.match(activities, /columns: \[t\('Objekt'\), t\('Vzdialenosť'\), t\('Skóre tipu'\)\]/);
  assert.match(activities, /dom\.resultDistanceValue\.textContent/);
  assert.match(translations, /'Priemerná vzdialenosť od správnej polohy': 'Average distance from the correct location'/);
});

test('Aim! holds a touch tap silently so gestures never flash a result', () => {
  const activities = read('js/classic-activities.js');
  const mapView = read('js/map-view.js');
  const answerTimer = /const DISTANCE_TOUCH_COMMIT_MS = (\d+);/.exec(activities);
  const tapWindow = /this\.interaction === 'click' \? (\d+) : 320/.exec(mapView);
  assert.ok(answerTimer && tapWindow);
  assert.ok(
    Number(tapWindow[1]) < Number(answerTimer[1]),
    `the ${tapWindow[1]} ms click double-tap window must end before the ${answerTimer[1]} ms answer timer`,
  );
  assert.match(activities, /function onDistanceClick\(point, event\)[\s\S]*?GAME\.pendingDistanceGuess = point;[\s\S]*?setTimeout\(commitPendingDistanceGuess, DISTANCE_TOUCH_COMMIT_MS\)/);
  assert.match(activities, /function commitPendingDistanceGuess\(\)/);
  assert.match(activities, /function cancelPendingDistanceGuess\(\)/);
  assert.match(activities, /map:doubletapstart', cancelPendingDistanceGuess/);
  assert.match(activities, /map:gesturestart', cancelPendingDistanceGuess/);
  assert.match(activities, /function nextDistanceQuestion\(\)[\s\S]*?cancelPendingDistanceGuess\(\)[\s\S]*?interaction = 'click'[\s\S]*?lastTap = null[\s\S]*?doubleTapDrag = null/);
  assert.doesNotMatch(activities, /distancePreview/);
  assert.doesNotMatch(activities, /pendingGuessMark/);
  assert.match(mapView, /map:doubletapstart/);
  assert.match(mapView, /map:gesturestart/);
  assert.match(mapView, /zoomAnimated\(/);
  assert.match(mapView, /_zoomFromDoubleTap[\s\S]*?zoomAnimated/);
});

test('search engine metadata, robots.txt and sitemap.xml are present', () => {
  const html = read('index.html');
  const robots = read('robots.txt');
  const sitemap = read('sitemap.xml');
  assert.match(html, /<link rel="canonical" href="https:\/\/mapik\.adriansliacky\.sk\/">/);
  assert.match(html, /<meta name="robots" content="index,follow/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(robots, /Sitemap: https:\/\/mapik\.adriansliacky\.sk\/sitemap\.xml/);
  assert.match(sitemap, /<loc>https:\/\/mapik\.adriansliacky\.sk\/<\/loc>/);
  const jsonLd = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(jsonLd, 'missing JSON-LD block');
  const data = JSON.parse(jsonLd[1]);
  assert.equal(data['@context'], 'https://schema.org');
  assert.ok(data['@graph'].some((item) => item['@type'] === 'WebApplication'));
  assert.match(read('404.html'), /<meta name="robots" content="noindex">/);
});

test('IndexNow key and deployment ping are configured', () => {
  const config = JSON.parse(read('indexnow.json'));
  assert.equal(config.host, 'mapik.adriansliacky.sk');
  assert.match(config.key, /^[a-f0-9]{32}$/);
  assert.equal(config.keyLocation, `https://mapik.adriansliacky.sk/${config.key}.txt`);
  assert.equal(read(`${config.key}.txt`).trim(), config.key);
  assert.match(config.urls[0], /^https:\/\/mapik\.adriansliacky\.sk\/$/);
  assert.match(JSON.parse(read('package.json')).scripts.deploy, /npm run indexnow$/);
});

test('Mapík is presented as an independent replacement, with its author and map credit', () => {
  const html = read('index.html');
  assert.match(html, /<h1 id="homeTitle"[^>]*>Mapík<\/h1>/);
  assert.match(html, /<title>[^<]*\| Mapík<\/title>/);
  assert.match(html, /Autor: <b><a href="https:\/\/adriansliacky\.sk\/">Adrian Sliacky<\/a><\/b>/);
  assert.match(html, /<dt>Autor<\/dt><dd><a href="https:\/\/adriansliacky\.sk\/">Adrian Sliacky<\/a><\/dd>/);
  assert.match(html, /<meta name="author" content="Adrian Sliacky">/);
  // Non-affiliation and the map credit appear in the footer and in About.
  assert.equal(html.match(/Mapík je nezávislý projekt\. S&nbsp;programom Editor máp 2 ani jeho autormi nesúvisí\./g)?.length, 2);
  assert.match(html, /Mapové podklady: © prispievatelia OpenStreetMap \(ODbL\)/);
  assert.match(html, /<dt>Mapové podklady<\/dt><dd>© prispievatelia OpenStreetMap \(ODbL\)/);
  const app = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])['@graph']
    .find((item) => item['@type'] === 'WebApplication');
  assert.equal(app.name, 'Mapík');
  assert.equal(app.author.name, 'Adrian Sliacky');
  assert.equal(app.isBasedOn, undefined);
  assert.equal(app.sameAs, undefined);
  assert.match(app.description, /náhrada programu Editor máp 2 \(2010\)/);
  // The old school repository and account must never appear anywhere on the site.
  for (const file of ['index.html', '404.html', 'manifest.webmanifest', 'package.json', 'llms.txt', 'en/index.html']) {
    const content = read(file);
    assert.doesNotMatch(content, /gymzv|editor-map-2-web/i, file);
    for (const match of content.matchAll(/https?:\/\/github\.com\/[^\s"'<>)]+/gi)) {
      assert.match(match[0], /^https:\/\/github\.com\/adriansliacky\/mapik(?:\/|$|\.)/, `${file}: ${match[0]}`);
    }
  }
  assert.ok(fs.existsSync(path.join(REPO, 'LICENSE')));
});

test('sound controls are discoverable and persisted', () => {
  const html = read('index.html');
  const app = read('js/app.js');
  const sound = read('js/sound.js');
  assert.match(html, /id="soundToggle"/);
  assert.match(html, /data-sound-toggle/);
  assert.match(html, /data-sound-checkbox/);
  assert.match(html, /data-sound-state/);
  assert.match(html, /aria-keyshortcuts="M"/);
  assert.match(html, /<kbd>M<\/kbd>/);
  assert.match(app, /initSound\(\)/);
  assert.match(app, /toggleMuted\(\)/);
  assert.match(sound, /mapik\.sound\.v1/);
  assert.match(sound, /AudioContext/);
});

test('language settings and automatic translation hooks are present', () => {
  const html = read('index.html');
  assert.match(html, /id="settingsBtn"/);
  assert.match(html, /id="settingsOverlay"/);
  assert.match(html, /data-language="auto"/);
  assert.match(html, /data-language="sk"/);
  assert.match(html, /data-language="en"/);
  assert.match(html, /id="homeTitle"[^>]*translate="no"/);
  assert.match(read('js/i18n.js'), /mapik\.language/);
  assert.match(read('js/i18n.js'), /MutationObserver/);
  assert.match(read('js/translations.js'), /GAME_MESSAGES_EN/);
});

test('every element a script asks for by id exists exactly once', () => {
  const html = read('index.html');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'duplicate ids');
  const known = new Set(ids);
  for (const name of fs.readdirSync(path.join(ROOT, 'js'))) {
    const source = read(path.join('js', name));
    const wanted = [
      ...source.matchAll(/(?:\$|querySelector)\('#([\w-]+)'/g),
      ...source.matchAll(/getElementById\('([\w-]+)'\)/g),
    ].map((match) => match[1]);
    for (const id of wanted) {
      // Some modules look up elements they create themselves.
      assert.ok(known.has(id) || source.includes(`id="${id}"`) || source.includes(`id = '${id}'`), `${name} needs missing #${id}`);
    }
  }
});

test('all interface text in the page has an English version', () => {
  const body = read('index.html')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/^[\s\S]*?<body/, '<body')
    .replace(/<(\w+)[^>]*(?:data-i18n-skip|data-i18n-html)[^>]*>[\s\S]*?<\/\1>/g, '');
  const texts = [
    ...[...body.matchAll(/>([^<>]+)</g)].map((match) => match[1]),
    ...[...body.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]+)"/g)].map((match) => match[1]),
  ].map((text) => text.replace(/\s+/g, ' ').trim());
  const names = /RNDr\.|Slovenčina|mxm\.blindmaps/; // people, the language and the 2010 app
  const missing = texts.filter((text) => /[áäčďéíĺľňóôŕšťúýž]/i.test(text) && !names.test(text) && translateCore(text, 'en') === text);
  assert.deepEqual([...new Set(missing)], []);
});

test('styles respect reduced motion and dark mode', () => {
  const css = read('css/base.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  for (const match of read('css/play.css').matchAll(/transition:[^;]*?(\d+)ms/g)) {
    assert.ok(Number(match[1]) <= 180, `slow transition: ${match[0]}`);
  }
});

test('the site is verified before it is published', () => {
  assert.match(JSON.parse(read('package.json')).scripts.deploy, /^npm run verify && .*wrangler@[\d.]+ deploy/);
});

test('the theme is chosen before the styles on every page', () => {
  for (const file of ['index.html', '404.html', 'en/index.html', 'slepa-mapa-slovenska/index.html', 'mesta-slovenska/index.html']) {
    const html = read(file);
    const script = html.indexOf('js/theme.js"></script>');
    assert.ok(script > 0 && script < html.indexOf('rel="stylesheet"'), file);
  }
  // A media query would miss the dark theme that js/theme.js turns on for extensions.
  for (const file of fs.readdirSync(path.join(ROOT, 'css'))) {
    assert.doesNotMatch(read(`css/${file}`), /prefers-color-scheme/, file);
  }
});

test('every view of the Slovakia map links the OpenStreetMap credit', () => {
  const html = read('index.html');
  const credits = [...html.matchAll(/<a class="map-credit"([^>]*)>([^<]*)<\/a>/g)];
  // River blind map, atlas, quick game, classic games and editor.
  assert.equal(credits.length, 5);
  for (const [, attributes, text] of credits) {
    assert.match(attributes, /href="https:\/\/www\.openstreetmap\.org\/copyright"/);
    assert.match(attributes, /rel="noopener"/);
    assert.equal(text, '© prispievatelia OpenStreetMap');
  }
  assert.equal(translateCore('© prispievatelia OpenStreetMap', 'en'), '© OpenStreetMap contributors');
});

test('code points at the new address; only the rename notes and migration helper name the old one', () => {
  for (const file of fs.readdirSync(path.join(ROOT, 'js'))) {
    if (file === 'moved.js' || file === 'boot.js') continue;
    const lines = read(`js/${file}`).split('\n').filter((line) => line.includes('em.adriansliacky.sk'));
    for (const line of lines) assert.match(line, /aboutFormerly/, `js/${file}: ${line.trim()}`);
  }
});
