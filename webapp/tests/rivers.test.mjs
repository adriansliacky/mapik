import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { heroAt, lastDay } from '../js/campaign.js';
import {
  ITEMS,
  RESERVOIRS,
  RIVERS,
  countWord,
  distanceToRiver,
  gradeExam,
  hardestMistakes,
  isKnown,
  isMistake,
  itemAt,
  knownCount,
  nameOptions,
  nearestRiver,
  normalizeProgress,
  recordAnswer,
  requeue,
  itemsInSet,
} from '../js/rivers-core.js';
import { linesOfKind, placeName } from '../js/rivers-map.js';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const data = JSON.parse(read('data/rivers.json'));

test('the list follows the worksheet: 35 rivers and 16 reservoirs numbered 1 to 51', () => {
  assert.deepEqual(ITEMS.map((item) => item.no), Array.from({ length: 51 }, (_, i) => i + 1));
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, 51);
  assert.equal(RIVERS.length, 35);
  assert.deepEqual(RESERVOIRS.map((item) => item.name), [
    'Gabčíkovo', 'Kráľová', 'Liptovská Mara', 'Nosice', 'Nová Bystrica', 'Orava', 'Ružín', 'Sĺňava', 'Starina', 'Veľká Domaša',
    'Zemplínska šírava', 'Hriňová', 'Palcmanská Maša', 'Môťová', 'Čierny Váh', 'Málinec',
  ]);
  assert.equal(new Set(RIVERS.map((river) => river.name)).size, 35);
  for (const item of ITEMS) assert.ok(item.sk && item.en, `${item.name} has no description`);
  assert.equal(itemsInSet('main').length, 19);
  assert.equal(itemsInSet('small').length, 16);
  assert.equal(itemsInSet('rivers').length, 35);
  assert.equal(itemsInSet('reservoirs').length, 16);
  assert.equal(itemsInSet('all').length, 51);
});

test('every river has a line inside the map', () => {
  assert.deepEqual(Object.keys(data.rivers).sort(), RIVERS.map((river) => river.id).sort());
  for (const [id, lines] of Object.entries(data.rivers)) {
    for (const line of lines) {
      assert.ok(line.length >= 2, `${id} has an empty line`);
      for (const [x, y] of line) assert.ok(x >= 0 && x <= data.width && y >= 0 && y <= data.height, `${id} leaves the map`);
    }
  }
});

test('every reservoir lies on the river it belongs to', () => {
  const dams = {
    gabcikovo: 'dunaj', kralova: 'vah', 'liptovska-mara': 'vah', nosice: 'vah', 'oravska-priehrada': 'orava', ruzin: 'hornad', slnava: 'vah',
    starina: 'cirocha', 'velka-domasa': 'ondava', hrinova: 'slatina', 'palcmanska-masa': 'hnilec', motova: 'slatina', malinec: 'ipel',
  };
  assert.deepEqual(Object.keys(data.reservoirs).sort(), RESERVOIRS.map((item) => item.id).sort());
  for (const [id, river] of Object.entries(dams)) {
    const points = [data.reservoirs[id].at, ...data.reservoirs[id].shape.flat()];
    const gap = Math.min(...points.map(([x, y]) => distanceToRiver({ x, y }, data.rivers[river])));
    assert.ok(gap < 5, `${id} is ${gap.toFixed(1)} units from ${river}`);
  }
});

/** Points where a tributary has to reach the river it flows into. */
test('tributaries reach the right river', () => {
  const joins = {
    vah: 'dunaj', morava: 'dunaj', hron: 'dunaj', ipel: 'dunaj', 'maly-dunaj': 'vah', nitra: 'vah', kysuca: 'vah', orava: 'vah',
    turiec: 'vah', rajcianka: 'vah', bebrava: 'nitra', zitava: 'nitra', slatina: 'hron', sikenica: 'hron', krupinica: 'ipel',
    rimava: 'slana', hnilec: 'hornad', torysa: 'hornad', topla: 'ondava', cirocha: 'laborec', uh: 'laborec', laborec: 'latorica',
    latorica: 'bodrog', ondava: 'bodrog', myjava: 'morava',
  };
  for (const [from, to] of Object.entries(joins)) {
    const ends = data.rivers[from].flatMap((line) => [line[0], line.at(-1)]);
    const gap = Math.min(...ends.map(([x, y]) => distanceToRiver({ x, y }, data.rivers[to])));
    assert.ok(gap < 12, `${from} ends ${gap.toFixed(1)} units from ${to}`);
  }
});

test('a tap picks the nearest river within reach', () => {
  const [x, y] = data.rivers.hron[0][Math.floor(data.rivers.hron[0].length / 2)];
  assert.equal(nearestRiver({ x: x + 1, y }, data.rivers, 10), 'hron');
  assert.equal(nearestRiver({ x: 5, y: 5 }, data.rivers, 10), null);
});

test('a tap never picks the wrong kind for the question', () => {
  for (const { id } of RESERVOIRS) {
    const [x, y] = data.reservoirs[id].at;
    assert.equal(itemAt({ x, y }, data, 10, 'reservoir'), id);
    assert.equal(itemAt({ x, y }, data, 10), id, `${id} cannot be picked in the exam`);
    const river = itemAt({ x, y }, data, 10, 'river');
    assert.ok(!river || RIVERS.some((item) => item.id === river));
  }
  // In the exam every river keeps a stretch that no reservoir covers.
  for (const { id } of RIVERS) {
    assert.ok(data.rivers[id].flat().some(([x, y]) => itemAt({ x, y }, data, 8) === id), `${id} cannot be picked in the exam`);
  }
});

test('name questions contain the answer once and only its own kind', () => {
  for (const { id } of RESERVOIRS) {
    const options = nameOptions(id, linesOfKind(data, 'reservoir'));
    assert.equal(new Set(options).size, 4);
    assert.ok(options.includes(id) && options.every((option) => RESERVOIRS.some((item) => item.id === option)));
  }
  for (const { id } of RIVERS) {
    const options = nameOptions(id, data.rivers);
    assert.equal(options.length, 4);
    assert.equal(new Set(options).size, 4);
    assert.ok(options.includes(id));
  }
});

test('the exam is graded per name and blanks count as mistakes', () => {
  const all = Object.fromEntries(ITEMS.map(({ id }) => [id, id]));
  assert.equal(gradeExam(all).percent, 100);
  assert.deepEqual({ ...gradeExam({}), rows: null }, { rows: null, correct: 0, total: 51, percent: 0 });
  const swapped = gradeExam({ ...all, uh: 'latorica', latorica: 'uh' });
  assert.equal(swapped.correct, 49);
  assert.deepEqual(swapped.rows.filter((row) => !row.correct).map((row) => row.id), ['latorica', 'uh']);
});

test('a river is known after two right answers and a mistake until the next one', () => {
  let progress = recordAnswer({}, 'vah', false);
  assert.ok(isMistake(progress.vah));
  assert.deepEqual(itemsInSet('mistakes', progress).map((river) => river.id), ['vah']);
  progress = recordAnswer(progress, 'vah', true);
  assert.ok(!isMistake(progress.vah) && !isKnown(progress.vah));
  progress = recordAnswer(progress, 'vah', true);
  assert.equal(knownCount(progress), 1);
  assert.equal(knownCount(recordAnswer(progress, 'vah', false)), 0);
});

test('a missed item returns a few questions later and never gets lost', () => {
  assert.deepEqual(requeue(['a', 'b', 'c', 'd', 'e', 'f'], 0), ['a', 'b', 'c', 'd', 'a', 'e', 'f']);
  assert.deepEqual(requeue(['a', 'b', 'c'], 1), ['a', 'b', 'c', 'b']);
  assert.deepEqual(requeue(['a'], 0), ['a', 'a']);
});

test('mistakes remember what they were confused with, hardest first', () => {
  let progress = recordAnswer({}, 'vah', false, 'hron');
  progress = recordAnswer(progress, 'nitra', false, 'zitava');
  progress = recordAnswer(progress, 'nitra', false);
  assert.equal(progress.vah.mixed, 'hron');
  assert.equal(progress.nitra.mixed, 'zitava', 'giving up keeps the last confusion');
  assert.deepEqual(hardestMistakes(progress).map((item) => item.id), ['nitra', 'vah']);
  assert.equal(recordAnswer({}, 'orava', false, 'oravska-priehrada').orava.mixed, undefined, 'another kind is not a choice');
  assert.deepEqual(normalizeProgress(progress), progress);
  assert.equal(normalizeProgress({ vah: { wrong: 1, mixed: '<b>' } }).vah.mixed, undefined);
});

test('name questions always offer the name it was confused with', () => {
  for (let i = 0; i < 50; i += 1) {
    const options = nameOptions('bodrog', data.rivers, 4, Math.random, 'morava');
    assert.ok(options.includes('bodrog') && options.includes('morava'));
    assert.equal(new Set(options).size, 4);
  }
});

test('stored progress is cleaned before use', () => {
  assert.deepEqual(normalizeProgress(null), {});
  assert.deepEqual(normalizeProgress('x'), {});
  assert.deepEqual(
    normalizeProgress({ vah: { right: 2, wrong: -1, streak: '9' }, nope: { right: 1 }, hron: 5 }),
    { vah: { right: 2, wrong: 0, streak: 0 } }
  );
});

test('Slovak counting forms', () => {
  assert.deepEqual([1, 2, 4, 5, 35].map((n) => countWord(RIVERS.slice(0, n))), ['rieka', 'rieky', 'rieky', 'riek', 'riek']);
  assert.deepEqual([1, 3, 16].map((n) => countWord(RESERVOIRS.slice(0, n))), ['nádrž', 'nádrže', 'nádrží']);
  assert.equal(countWord(ITEMS), 'otázok');
});

test('the hero returns to Traf sa! when Wednesday ends in Slovakia', () => {
  const until = /data-rivers-until="([^"]+)"/.exec(read('index.html'))[1];
  assert.equal(heroAt(Date.parse('2026-12-16T22:59:59Z'), until), 'rivers');
  assert.equal(heroAt(Date.parse('2026-12-16T23:00:00Z'), until), 'aim');
  assert.equal(heroAt(Date.now(), 'not a date'), 'aim');
  assert.equal(lastDay(until, 'sk'), 'stredy 16. decembra');
  assert.equal(lastDay(until, 'en'), 'Wednesday 16 December');
  // Without JavaScript, and after the deadline, the page shows Traf sa!.
  assert.match(read('index.html'), /<html[^>]*data-hero="aim"/);
});

test('names on the map avoid names that are already placed', () => {
  const size = 16;
  const first = placeName(data.rivers.vah, 'Váh', size);
  assert.ok(first.clear);
  const second = placeName(data.rivers.vah, 'Váh', size, { taken: first.points });
  assert.ok(second.clear);
  for (const [x, y] of second.points) {
    assert.ok(first.points.every(([a, b]) => Math.hypot(a - x, b - y) >= size));
  }
});
