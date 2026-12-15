import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildFiles, placeCount } from '../scripts/build-pages.mjs';
import { isCrawler, languageFromAddress } from '../js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mapik.adriansliacky.sk/';
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const files = buildFiles();
const pages = { 'index.html': read('index.html'), ...Object.fromEntries(Object.entries(files).filter(([file]) => file.endsWith('.html'))) };
const addressOf = (file) => SITE + file.replace(/index\.html$/, '');
const attribute = (html, pattern) => pattern.exec(html)?.[1];

test('generated pages, sitemap and llms.txt are up to date', () => {
  for (const [file, content] of Object.entries(files)) {
    assert.equal(read(file), content, `${file} is out of date, run npm run build:pages`);
  }
});

test('every page has its own title, description, heading and address', () => {
  const titles = new Set();
  for (const [file, html] of Object.entries(pages)) {
    const title = attribute(html, /<title>([^<]+)<\/title>/);
    const description = attribute(html, /<meta name="description" content="([^"]+)"/);
    assert.ok(title.length <= 60, `${file}: title has ${title.length} characters`);
    assert.ok(description.length >= 100 && description.length <= 160, `${file}: description has ${description.length} characters`);
    assert.match(html, /<h1[ >]/, `${file}: no h1`);
    assert.equal(attribute(html, /<link rel="canonical" href="([^"]+)"/), addressOf(file));
    assert.ok(!html.includes('{app}') && !html.includes('{root}'), `${file}: unfilled address`);
    titles.add(title);
  }
  assert.equal(titles.size, Object.keys(pages).length);
});

test('language versions point at each other', () => {
  const alternates = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((match) => [match[1], match[2]]));
  for (const [file, html] of Object.entries(pages)) {
    const own = alternates(html);
    const lang = attribute(html, /<html lang="(\w+)"/);
    assert.equal(own[lang], addressOf(file), file);
    const other = `${own[lang === 'sk' ? 'en' : 'sk'].slice(SITE.length)}index.html`;
    assert.deepEqual(alternates(pages[other]), own, `${file} and ${other}`);
  }
});

test('local links, images and structured data of the pages work', () => {
  for (const [file, html] of Object.entries(pages)) {
    for (const [, target] of html.matchAll(/(?:href|src)="([^"#:]*)"/g)) {
      const clean = target.split('?')[0];
      const full = path.join(ROOT, path.dirname(file), clean, /(^|\/)$|\.\.$/.test(clean) ? 'index.html' : '');
      assert.ok(fs.existsSync(full), `${file}: missing ${target}`);
    }
    const image = attribute(html, /property="og:image" content="([^"]+)"/);
    const png = fs.readFileSync(path.join(ROOT, image.slice(SITE.length)));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], image);
    const data = JSON.parse(attribute(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/));
    assert.equal(data['@context'], 'https://schema.org');
  }
});

test('the sitemap and IndexNow list every page', () => {
  const expected = Object.keys(pages).map(addressOf).sort();
  assert.deepEqual([...files['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]).sort(), expected);
  assert.deepEqual(JSON.parse(files['indexnow.json']).urls.sort(), expected);
});

test('crawlers get the declared language and links can choose one', () => {
  assert.ok(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'));
  assert.ok(isCrawler('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'));
  assert.ok(isCrawler('Mozilla/5.0; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot'));
  assert.ok(isCrawler('Mozilla/5.0; compatible; GPTBot/1.2; +https://openai.com/gptbot'));
  assert.ok(isCrawler('Mozilla/5.0 (compatible; ClaudeBot/1.0)'));
  assert.ok(isCrawler('Mozilla/5.0 (compatible; PerplexityBot/1.0)'));
  assert.ok(!isCrawler('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'));
  assert.ok(!isCrawler('Mozilla/5.0 (Linux; Android 15; CUBOT X70) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36'));
  assert.equal(languageFromAddress('?lang=en&mode=rivers'), 'en');
  assert.equal(languageFromAddress('?lang=<b>'), null);
  assert.equal(languageFromAddress(''), null);
});

test('map place counts leave out graticule lines, scale bars and borders', () => {
  const mef = `<mapdata>
    <nodelist label="Svet">
      <node label="štáty" markSymbol="region">
        <node label="Česko" markX="1" markY="2" markSymbol="region"/>
        <node label="Poľsko" markX="3" markY="4" markSymbol="region"/>
      </node>
      <node label="zemepisná sieť" markSymbol="legend">
        <node label="20° s. š." markX="5" markY="6" markSymbol="legend"/>
      </node>
      <node label="mierka mapy" markX="7" markY="8" markSymbol="legend"/>
    </nodelist>
  </mapdata>`;
  assert.equal(placeCount(mef), 2);
  const english = files['en/index.html'];
  const world = /map=svet">World<\/a> <span>(\d+) places<\/span>/.exec(english);
  assert.ok(world, 'the English page lists the world map');
  assert.equal(Number(world[1]), placeCount(read('data/maps/svet.mef')));
});
