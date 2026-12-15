/* ------------------------------------------------------------------------- */
/* Home hero: one live question on the map                                   */
/* ------------------------------------------------------------------------- */

import { CITIES } from './cities.js';
import { lastDay, watchHero } from './campaign.js';
import { getLanguage, t } from './i18n.js';
import { nameOptions, itemById, itemsInSet, shuffle } from './rivers-core.js';
import { clearTones, drawNames, loadRivers, riverScene, setTone } from './rivers-map.js';
import { distanceBetween, formatKilometres, kilometresForDistance } from './scoring.js';
import { $, $$, escapeHtml } from './classic-ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

let data = null;
let svg = null;
let layer = null;
let queue = [];
let answered = false;
let answer = null;

const hero = () => document.documentElement.dataset.hero;
const scale = () => svg.getBoundingClientRect().width / data.width || 1;

function nextQuestion() {
  if (!queue.length) {
    queue = hero() === 'rivers'
      // A river has to be long enough to recognise at this size.
      ? shuffle(itemsInSet('main').filter(({ id }) => data.rivers[id].flat().length > 40)).map((river) => river.id)
      : shuffle(CITIES.filter((city) => city.level === '1'));
  }
  answer = queue.pop();
  answered = false;
  clearTones(svg);
  layer.replaceChildren();
  if (hero() === 'rivers') askRiver();
  else askCity();
}

function askRiver() {
  setTone(svg, answer, 'target');
  $('#heroQuestion').textContent = 'Ktorá rieka je zvýraznená?';
  const box = $('#heroAnswers');
  box.innerHTML = nameOptions(answer, data.rivers, 3)
    .map((id) => `<button type="button" class="river-option" data-id="${id}" data-i18n-skip>${itemById(id).name}</button>`)
    .join('');
  for (const button of $$('.river-option', box)) button.addEventListener('click', () => answerRiver(button.dataset.id));
}

function answerRiver(id) {
  if (answered) return;
  answered = true;
  const correct = id === answer;
  const { name } = itemById(answer);
  setTone(svg, answer, 'correct');
  drawNames(layer, data, [{ id: answer, tone: 'correct', force: true }], scale());
  $('#heroQuestion').textContent = correct ? t('Správne, je to {name}.', { name }) : t('Nie, je to {name}.', { name });
  for (const button of $$('#heroAnswers .river-option')) {
    button.disabled = true;
    if (button.dataset.id === answer) button.dataset.tone = 'correct';
    else if (button.dataset.id === id) button.dataset.tone = 'wrong';
  }
  addNext('Ďalšia rieka');
}

function askCity() {
  $('#heroQuestion').innerHTML = `${t('Kde leží')} <strong data-i18n-skip>${escapeHtml(answer.label)}</strong>? ${t('Klikni na mapu.')}`;
  $('#heroAnswers').replaceChildren();
}

function answerCity(event) {
  if (hero() !== 'aim' || answered || !data) return;
  answered = true;
  const box = svg.getBoundingClientRect();
  const guess = {
    x: ((event.clientX - box.left) / box.width) * data.width,
    y: ((event.clientY - box.top) / box.height) * data.height,
  };
  const unit = 1 / scale();
  const add = (name, attributes) => {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    layer.append(element);
    return element;
  };
  add('line', { class: 'hero-miss', x1: guess.x, y1: guess.y, x2: answer.x, y2: answer.y });
  add('circle', { class: 'hero-guess', cx: guess.x, cy: guess.y, r: 7 * unit });
  add('circle', { class: 'hero-city', cx: answer.x, cy: answer.y, r: 6 * unit });
  const right = answer.x > data.width * 0.75;
  add('text', {
    class: 'hero-city-name',
    x: answer.x + (right ? -12 : 12) * unit,
    y: answer.y - 10 * unit,
    'text-anchor': right ? 'end' : 'start',
    'font-size': 16 * unit,
  }).textContent = answer.label;
  const km = formatKilometres(kilometresForDistance('slovensko', distanceBetween(guess, answer)), getLanguage());
  $('#heroQuestion').textContent = t('Vedľa o {km} km.', { km });
  addNext('Ďalšie mesto');
}

function addNext(label) {
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'btn-soft';
  next.textContent = label;
  next.addEventListener('click', nextQuestion);
  $('#heroAnswers').append(next);
}

function syncDeadline() {
  $('#heroDeadline').textContent = t('Na úvodnej stránke do {day}. Medzi hrami ostáva natrvalo.', {
    day: lastDay(document.documentElement.dataset.riversUntil, getLanguage()),
  });
}

export async function initHero() {
  syncDeadline();
  watchHero(() => {
    queue = [];
    if (data) nextQuestion();
  });
  window.addEventListener('i18n:change', () => {
    syncDeadline();
    if (data) nextQuestion();
  });
  try {
    data = await loadRivers();
  } catch (error) {
    console.error(error); // the buttons beside the map work without it
    $('.hero-quiz').hidden = true;
    return;
  }
  const map = $('#heroMap');
  map.innerHTML = riverScene(data);
  svg = $('svg', map);
  layer = document.createElementNS(SVG_NS, 'g');
  svg.append(layer);
  svg.addEventListener('click', answerCity);
  nextQuestion();
}
