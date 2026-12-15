import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { NOTICE_KEY } from '../js/notice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const html = read('index.html');
const until = /data-rename-until="([^"]+)"/.exec(html)[1];

/** Runs js/boot.js as the browser would, before first paint. */
function boot(now, storage, hash = '') {
  const dataset = { riversUntil: '2026-12-17T00:00:00+01:00', renameUntil: until };
  vm.runInNewContext(read('js/boot.js'), {
    document: { documentElement: { dataset } },
    localStorage: storage,
    location: { hash },
    Date: class extends Date { static now() { return now; } },
  });
  return 'renameNotice' in dataset;
}

const store = (value) => ({ getItem: (key) => (key === NOTICE_KEY ? value : null) });
const blocked = { getItem() { throw new Error('SecurityError'); } };

test('the rename notice shows until the end of February 2027 in Slovakia', () => {
  assert.equal(until, '2027-02-28T23:59:59+01:00');
  assert.equal(boot(Date.parse('2026-12-15T12:00:00Z'), store(null)), true);
  assert.equal(boot(Date.parse('2027-02-28T22:59:58Z'), store(null)), true);
  assert.equal(boot(Date.parse('2027-02-28T23:00:00Z'), store(null)), false);
});

test('a closed notice stays closed, and blocked storage does not break the page', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  assert.equal(boot(now, store('closed')), false);
  assert.equal(boot(now, store(null), '#from-em'), false);
  assert.equal(boot(now, blocked), true);
  assert.match(read('js/notice.js'), /localStorage\.setItem\(NOTICE_KEY, 'closed'\)/);
});

test('the notice is hidden without JavaScript and can be closed from the keyboard', () => {
  assert.match(read('css/home.css'), /\.rename-notice \{ display: none; \}/);
  assert.match(html, /<button type="button" id="renameNoticeClose"[^>]*aria-label="Zavrieť oznam"/);
});

test('boot migrates legacy editorMap2.* storage keys into mapik.* without overwriting', () => {
  const data = new Map([
    ['editorMap2.rivers.v1', '{"dunaj":2}'],
    ['editorMap2.language', 'en'],
    ['mapik.language', 'sk'],
  ]);
  const storage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
  boot(Date.parse('2026-12-15T12:00:00Z'), storage);
  assert.equal(data.get('mapik.rivers.v1'), '{"dunaj":2}');
  assert.equal(data.get('mapik.language'), 'sk');
  assert.equal(data.has('editorMap2.rivers.v1'), false);
  assert.equal(data.has('editorMap2.language'), false);
});
