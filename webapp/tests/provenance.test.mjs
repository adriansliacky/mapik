// The site must not ship files copied from the 2010 program. Map data is
// rebuilt from open sources by scripts/build-maps.mjs (see DATA_SOURCES.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOFTWARE = join(ROOT, '..', 'software');

const SIGNATURES = /STUDIO MAX MEDIA|mxm\.blindmaps/i;

/** Files published to Cloudflare: everything in webapp/ minus .assetsignore. */
function shippedFiles() {
  const ignored = readFileSync(join(ROOT, '.assetsignore'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.replace(/^\//, '').replace(/\/$/, ''));
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const rel = relative(ROOT, path).split(sep).join('/');
      if (entry.name === 'node_modules' || entry.name.startsWith('.git')) continue;
      if (ignored.some((pattern) => rel === pattern || rel.startsWith(`${pattern}/`))) continue;
      if (entry.isDirectory()) walk(path);
      else out.push(rel);
    }
  };
  walk(ROOT);
  return out;
}

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

test('no shipped file names the 2010 program in its data', () => {
  const hits = shippedFiles()
    .filter((rel) => SIGNATURES.test(readFileSync(join(ROOT, rel), 'latin1')));
  assert.deepEqual(hits, []);
});

test('no shipped file is a byte copy of a file in software/', { skip: !existsSync(SOFTWARE) && 'software/ is not present' }, () => {
  const original = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else original.set(sha256(path), relative(SOFTWARE, path));
    }
  };
  walk(SOFTWARE);
  const copies = shippedFiles()
    .map((rel) => [rel, original.get(sha256(join(ROOT, rel)))])
    .filter(([, match]) => match);
  assert.deepEqual(copies, []);
});
