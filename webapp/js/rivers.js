/* ------------------------------------------------------------------------- */
/* Slepá mapa: rieky a nádrže — picker, game screen and results              */
/* ------------------------------------------------------------------------- */

import {
  ITEMS,
  RESERVOIRS,
  RIVERS,
  countWord,
  gradeExam,
  hardestMistakes,
  isKnown,
  isMistake,
  isReservoir,
  itemAt,
  itemById,
  itemsInSet,
  knownCount,
  nameOptions,
  normalizeProgress,
  recordAnswer,
  requeue,
  shuffle,
} from './rivers-core.js';
import { badgeSpots, clearTones, drawNames, isSmallMap, itemElement, linesOfKind, loadRivers, riverScene, setTone } from './rivers-map.js';
import { MapView } from './map-view.js';
import { getLanguage, t } from './i18n.js';
import { navigate, registerRoute } from './navigation.js';
import { playCorrect, playResult, playWrong } from './sound.js';
import {
  $,
  $$,
  announce,
  closeOverlay,
  confirmDialog,
  copyText,
  escapeHtml,
  formatClock,
  openOverlay,
  toast,
} from './classic-ui.js';

const PROGRESS_KEY = 'editorMap2.rivers.v1';
const EXAM_KEY = 'editorMap2.riversExam.v1';
const SVG_NS = 'http://www.w3.org/2000/svg';
const SHORT_ROUND = 10; // a long list of mistakes is practised in parts
const TAP_REACH = { mouse: 16, touch: 30 }; // px around a river that still counts

const TITLES = {
  find: 'Nájdi na mape',
  name: 'Urči názov',
  exam: 'Skúška nanečisto',
  learn: 'Prezrieť si mapu',
};

const isPractice = (format) => format === 'find' || format === 'name';
const kindOf = (id) => (isReservoir(id) ? 'reservoir' : 'river');

/** A name that stands on its own: the river Orava, but "vodná nádrž Orava". */
function fullName(id) {
  const { name } = itemById(id);
  return isReservoir(id) ? t('vodná nádrž {name}', { name }) : name;
}

const dom = {};
let progress = {};
let choice = { format: 'find', set: 'all', short: true };
let game = null; // the running round, null when the screen is closed
let loadToken = 0;

/* ------------------------------------------------------------------------- */
/* storage                                                                   */
/* ------------------------------------------------------------------------- */

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* the game works without storage, only progress is not kept */
  }
}

function saveAnswer(id, correct, picked) {
  progress = recordAnswer(progress, id, correct, picked);
  write(PROGRESS_KEY, progress);
  renderProgress();
}

/** A half-finished exam, reduced to ids that really exist. */
function readExam() {
  const raw = read(EXAM_KEY);
  const placements = {};
  if (!raw || typeof raw !== 'object') return placements;
  const used = new Set();
  for (const { id } of ITEMS) {
    const answer = Object.hasOwn(raw, id) ? raw[id] : null;
    if (typeof answer === 'string' && itemById(answer) && !used.has(answer)) {
      placements[id] = answer;
      used.add(answer);
    }
  }
  return placements;
}

/* ------------------------------------------------------------------------- */
/* picker                                                                    */
/* ------------------------------------------------------------------------- */

/** What a new round asks about. Many mistakes are cut to the hardest ones. */
function roundItems(set) {
  if (set !== 'mistakes') return itemsInSet(set);
  const mistakes = hardestMistakes(progress);
  return choice.short ? mistakes.slice(0, SHORT_ROUND) : mistakes;
}

function renderMistakes(items, total) {
  dom.shortField.hidden = total <= SHORT_ROUND;
  dom.short.checked = choice.short;
  dom.mistakesList.innerHTML = items.map(({ id }) => {
    const { wrong, mixed } = progress[id];
    const notes = [t('{count}× zle', { count: wrong })];
    if (mixed) notes.push(t('zamenené s: {name}', { name: itemById(mixed).name }));
    return `<li><strong class="river-word">${fullName(id)}</strong><span>${escapeHtml(notes.join(', '))}</span></li>`;
  }).join('');
}

function syncPicker() {
  const mistakes = itemsInSet('mistakes', progress);
  if (choice.set === 'mistakes' && !mistakes.length) choice.set = 'all';
  for (const input of $$('input[name="riversFormat"]', dom.setup)) input.checked = input.value === choice.format;
  for (const input of $$('input[name="riversSet"]', dom.setup)) {
    input.checked = input.value === choice.set;
    if (input.value === 'mistakes') input.disabled = !mistakes.length;
  }
  dom.mistakesCount.textContent = mistakes.length ? `${mistakes.length} ${countWord(mistakes)}` : 'zatiaľ žiadne';
  dom.setField.hidden = !isPractice(choice.format);
  const items = roundItems(choice.set);
  dom.mistakesPanel.hidden = choice.set !== 'mistakes';
  renderMistakes(choice.set === 'mistakes' ? items : [], mistakes.length);
  dom.setupStart.textContent = {
    learn: 'Otvoriť mapu',
    exam: Object.keys(readExam()).length ? 'Pokračovať v skúške' : 'Začať skúšku',
  }[choice.format] || `${t('Začať')}: ${t(`${items.length} ${countWord(items)}`)}`;
}

export function openRiversSetup(options = {}) {
  closeGame();
  showHome();
  syncPicker();
  openOverlay(dom.setup, $('input[name="riversFormat"]:checked', dom.setup));
  if (options.history !== false) navigate({ screen: 'rivers-setup' }, { replace: options.replace === true, silent: true });
}

function closeSetup() {
  closeOverlay(dom.setup);
  navigate({ screen: 'home' }, { replace: true, silent: true });
}

function bindPicker() {
  dom.setup.addEventListener('change', (event) => {
    if (event.target.name === 'riversFormat') choice.format = event.target.value;
    if (event.target.name === 'riversSet') choice.set = event.target.value;
    if (event.target === dom.short) choice.short = dom.short.checked;
    syncPicker();
  });
  $('form', dom.setup).addEventListener('submit', (event) => {
    event.preventDefault();
    closeOverlay(dom.setup);
    startRivers(choice, { replace: true });
  });
  dom.setupClose.addEventListener('click', closeSetup);
  dom.setup.addEventListener('click', (event) => {
    if (event.target === dom.setup) closeSetup();
  });
}

/* ------------------------------------------------------------------------- */
/* round                                                                     */
/* ------------------------------------------------------------------------- */

/**
 * @param {{format: string, set?: string, ids?: string[]}} params
 *   `ids` overrides the set, used to repeat a round or just its mistakes.
 */
export async function startRivers(params, options = {}) {
  const token = loadToken += 1;
  const format = TITLES[params.format] ? params.format : 'find';
  const set = isPractice(format) && params.set ? params.set : 'all';
  const ids = params.ids || roundItems(set).map((item) => item.id);
  closeOverlay(dom.result);
  if (!ids.length) {
    // For example a bookmarked "my mistakes" round with nothing left in it.
    openRiversSetup({ replace: true });
    return;
  }
  if (options.history !== false) {
    navigate({ screen: 'rivers-game', format, set }, { replace: options.replace === true, silent: true });
  }

  closeGame({ keepToken: true });
  for (const screen of $$('.screen')) screen.hidden = true;
  dom.screen.hidden = false;
  dom.screen.dataset.format = format;
  document.body.classList.add('game-active');
  const drill = set === 'mistakes';
  dom.title.textContent = drill ? 'Moje chyby' : TITLES[format];
  dom.prompt.textContent = 'Načítavam mapu…';
  dom.panel.replaceChildren();
  window.scrollTo({ top: 0 });

  let data;
  try {
    data = await loadRivers();
  } catch (error) {
    console.error(error);
    if (token !== loadToken) return;
    showLoadError(params);
    return;
  }
  if (token !== loadToken) return;

  game = {
    format,
    set,
    ids,
    drill, // mistake practice: a missed item returns until it is answered
    data,
    view: null,
    scene: null,
    queue: isPractice(format) ? shuffle(ids) : [],
    index: 0,
    asked: new Set(),
    answered: false,
    picked: null,
    options: [],
    right: 0,
    misses: [],
    placements: format === 'exam' ? readExam() : {},
    graded: null,
    spots: format === 'exam' ? badgeSpots(data) : null,
    names: [],
    nameScale: 0,
    nameTimer: 0,
    startedAt: performance.now(),
    result: null,
  };
  await mountMap(data);
  dom.screen.focus({ preventScroll: true });
  if (format === 'exam') startExam();
  else if (format === 'learn') startLearn();
  else ask();
}

function showLoadError(params) {
  dom.prompt.textContent = 'Mapu sa nepodarilo načítať. Skontroluj pripojenie a skús to znova.';
  dom.panel.innerHTML = '<div class="rivers-answer"><button type="button" class="btn-primary">Skúsiť znova</button></div>';
  $('button', dom.panel).addEventListener('click', () => startRivers(params, { history: false }));
}

async function mountMap(data) {
  const view = new MapView(dom.mapHost, {
    interaction: 'click',
    paddingX: 20,
    paddingY: 20,
    onMapClick: (point, event) => onMapTap(point, event.pointerType),
    onTransform: onMapTransform,
  });
  game.view = view;
  await view.load({ width: data.width, height: data.height }, null, riverScene(data));
  if (!game || game.view !== view) return;
  game.scene = view.scene;
  // The map's own overlay sits above the scene and scales with it.
  game.nameLayer = document.createElementNS(SVG_NS, 'g');
  game.badgeLayer = document.createElementNS(SVG_NS, 'g');
  view.overlay.append(game.nameLayer, game.badgeLayer);
  for (const { id } of ITEMS) itemElement(game.scene, id).setAttribute('role', 'button');
  openKind(null);
  syncLabels();
}

/** Only this kind can be picked and reached by keyboard; null opens both. */
function openKind(kind) {
  game.kind = kind;
  game.scene.dataset.kind = kind || 'all';
  for (const { id } of ITEMS) {
    const element = itemElement(game.scene, id);
    const open = !kind || kindOf(id) === kind;
    element.setAttribute('tabindex', open ? '0' : '-1');
    element.setAttribute('aria-hidden', String(!open));
  }
}

/** Screen-reader names must not give the answer away. */
function syncLabels() {
  const open = game.format === 'learn' || Boolean(game.graded);
  const label = (id, index) => {
    const given = game.placements[id];
    if (open) return fullName(id);
    if (given) return `${t(isReservoir(id) ? 'Pomenovaná nádrž' : 'Pomenovaná rieka')}: ${itemById(given).name}`;
    return `${t(isReservoir(id) ? 'Nádrž na mape' : 'Rieka na mape')} ${index + 1}`;
  };
  for (const list of [RIVERS, RESERVOIRS]) {
    list.forEach(({ id }, index) => itemElement(game.scene, id).setAttribute('aria-label', label(id, index)));
  }
}

function onMapTransform(view) {
  if (!game || game.view !== view || !game.nameLayer) return;
  const scale = view.effectiveScale();
  game.scene.style.setProperty('--u', 1 / scale); // keeps lines equally thick
  const badgeSize = (isSmallMap(game.data, scale) ? 0.72 : 1) / scale;
  for (const badge of game.badgeLayer.children) {
    badge.setAttribute('transform', `translate(${badge.dataset.x} ${badge.dataset.y}) scale(${badgeSize})`);
  }
  if (!game.names.length || Math.abs(scale / game.nameScale - 1) < 0.04) return;
  clearTimeout(game.nameTimer);
  game.nameTimer = setTimeout(redrawNames, 90);
}

function redrawNames() {
  if (!game?.nameLayer) return;
  game.nameScale = game.view.effectiveScale();
  const badges = Object.keys(game.placements).map((id) => game.spots[id]);
  drawNames(game.nameLayer, game.data, game.names, game.nameScale, badges);
}

function showNames(names) {
  game.names = names;
  redrawNames();
}

function tappedItem(point, pointerType) {
  const reach = (pointerType === 'mouse' ? TAP_REACH.mouse : TAP_REACH.touch) / game.view.effectiveScale();
  return itemAt(point, game.data, reach, game.kind);
}

function onMapTap(point, pointerType) {
  if (!game) return;
  const id = tappedItem(point, pointerType);
  if (game.format === 'learn') {
    if (id) selectLearn(id);
  } else if (game.format === 'exam') {
    if (id && !game.graded) selectExamItem(id);
  } else if (game.format === 'find' && !game.answered) {
    if (!id) {
      setHint(game.kind === 'reservoir'
        ? 'Tu žiadna nádrž nie je. Skús to znova bližšie k\u00a0bodu.'
        : 'Tu žiadna rieka netečie. Skús to znova bližšie k\u00a0modrej čiare.');
    // A finger covers several places, so a touch only proposes one.
    } else if (pointerType === 'mouse') answerFind(id);
    else proposeFind(id);
  }
}

function onRiverKey(event) {
  const element = event.target.closest?.('[data-river]');
  if (!element || !game || (event.key !== 'Enter' && event.key !== ' ')) return;
  const id = element.dataset.river;
  if (game.format === 'find' && game.answered) return; // Enter means "next" now
  event.preventDefault();
  event.stopPropagation();
  if (game.format === 'learn') selectLearn(id);
  else if (game.format === 'exam' && !game.graded) selectExamItem(id);
  else if (game.format === 'find') answerFind(id);
}

let hovered = null;

function onMapHover(event) {
  if (!game?.scene || event.pointerType !== 'mouse') return;
  const live = (game.format === 'find' && !game.answered) || game.format === 'learn' || (game.format === 'exam' && !game.graded);
  const id = live ? tappedItem(game.view.toMapPoint(event.clientX, event.clientY), 'mouse') : null;
  if (id === hovered) return;
  if (hovered) itemElement(game.scene, hovered)?.removeAttribute('data-hover');
  if (id) itemElement(game.scene, id).setAttribute('data-hover', '');
  hovered = id;
  dom.mapHost.classList.toggle('is-over-river', Boolean(id));
}

/* --- find and name ------------------------------------------------------- */

const targetId = () => game.queue[game.index];
const GIVE_UP = '<button type="button" class="btn-soft" data-give-up>Neviem</button>';

function ask() {
  const id = targetId();
  const reservoir = isReservoir(id);
  game.answered = false;
  game.picked = null;
  game.misclick = null;
  const retry = game.asked.has(id);
  clearTones(game.scene);
  showNames([]);
  openKind(kindOf(id));
  if (game.index) game.view.fitAnimated();
  if (game.format === 'find') {
    const place = t(reservoir ? 'Kde je vodná nádrž' : 'Kde tečie');
    const question = retry ? `${t('Ešte raz')}: ${place.charAt(0).toLowerCase()}${place.slice(1)}` : place;
    dom.prompt.innerHTML = `${question} <strong class="river-word" data-i18n-skip>${itemById(id).name}</strong>?`;
    dom.panel.innerHTML = `<div class="rivers-answer"><p class="rivers-hint" id="riversHint">${reservoir ? 'Klikni na bod na mape.' : 'Klikni na rieku na mape.'}</p>${GIVE_UP}</div>`;
    announce(`${question} ${itemById(id).name}?`);
  } else {
    dom.prompt.textContent = retry ? 'Ešte raz: ako sa volá?'
      : reservoir ? 'Ako sa volá zvýraznená nádrž?' : 'Ako sa volá zvýraznená rieka?';
    setTone(game.scene, id, 'target');
    game.options = nameOptions(id, linesOfKind(game.data, kindOf(id)), 4, Math.random, progress[id]?.mixed);
    dom.panel.innerHTML = `<div class="rivers-options" data-i18n-skip>${game.options
      .map((option, i) => `<button type="button" class="river-option" data-id="${option}" aria-keyshortcuts="${i + 1}">${itemById(option).name}</button>`)
      .join('')}</div><div class="rivers-answer">${GIVE_UP}</div>`;
    for (const button of $$('.river-option', dom.panel)) button.addEventListener('click', () => answerName(button.dataset.id));
  }
  $('[data-give-up]', dom.panel).addEventListener('click', giveUp);
  syncRoundHead();
}

function syncRoundHead() {
  const total = game.ids.length;
  const passed = game.index + (game.answered ? 1 : 0);
  // Returning questions make the queue longer, so a drill counts down instead.
  const left = new Set(game.queue.slice(passed)).size;
  dom.count.textContent = game.drill ? t('Ostáva: {count}', { count: left }) : `${game.index + 1} / ${total}`;
  dom.progress.style.transform = `scaleX(${(total - left) / total})`;
}

function setHint(text) {
  const hint = $('#riversHint', dom.panel);
  if (hint) hint.textContent = text;
}

function proposeFind(id) {
  game.picked = id;
  clearTones(game.scene);
  setTone(game.scene, id, 'target');
  const answer = $('.rivers-answer', dom.panel);
  if ($('[data-confirm]', answer)) return;
  $('#riversHint', answer).textContent = 'Toto je ona? Ak nie, ťukni na inú.';
  answer.insertAdjacentHTML('beforeend', '<button type="button" class="btn-primary" data-confirm>Áno, táto</button>');
  $('[data-confirm]', answer).addEventListener('click', () => answerFind(game.picked));
}

function answerFind(id) {
  finishQuestion(id, () => {
    clearTones(game.scene);
    setTone(game.scene, targetId(), 'correct');
  });
}

function answerName(id) {
  finishQuestion(id, () => {
    setTone(game.scene, targetId(), 'correct');
    for (const button of $$('.river-option', dom.panel)) {
      button.disabled = true;
      if (button.dataset.id === targetId()) button.dataset.tone = 'correct';
      else if (button.dataset.id === id) button.dataset.tone = 'wrong';
    }
  });
}

function giveUp() {
  if (game.format === 'find') answerFind(null);
  else answerName(null);
}

/** `id` is the player's answer, null when they gave up. */
function finishQuestion(id, paint) {
  if (!game || game.answered) return;
  const target = itemById(targetId());
  const correct = id === target.id;
  game.answered = true;
  if (correct) playCorrect();
  else playWrong();
  // Only the first try counts: in a drill the player has just seen the answer.
  if (!game.asked.has(target.id)) {
    game.asked.add(target.id);
    if (correct) game.right += 1;
    else game.misses.push({ id: target.id, picked: id });
    saveAnswer(target.id, correct, id);
  }
  if (!correct && game.drill) game.queue = requeue(game.queue, game.index);
  paint();
  const names = [{ id: target.id, tone: 'correct', force: true }];
  if (!correct && id) {
    setTone(game.scene, id, 'wrong');
    names.push({ id, tone: 'wrong', force: true });
  }
  showNames(names);
  if (!correct) game.view.fitAnimated(); // the right answer can be off the zoomed-in map
  renderFeedback(target, id, correct);
  syncRoundHead();
  dom.score.textContent = game.drill ? t('{count} na prvýkrát', { count: game.right }) : `${game.right} ${t('správne')}`;
}

function renderFeedback(target, pickedId, correct) {
  const name = fullName(target.id);
  const last = game.index + 1 >= game.queue.length;
  const onMap = game.format === 'find';
  let verdict;
  if (correct) verdict = t('Správne, je to {name}.', { name });
  else if (!pickedId) verdict = t(onMap ? 'Zelenou je {name}.' : 'Je to {name}.', { name });
  else if (onMap) verdict = t('Nie, toto je {picked}. Zelenou je {name}.', { picked: fullName(pickedId), name });
  else verdict = t('Nie, je to {name}.', { name });
  const answer = document.createElement('div');
  answer.className = 'rivers-answer';
  answer.innerHTML = `
    <div class="rivers-verdict" data-tone="${correct ? 'correct' : 'wrong'}" data-i18n-skip>
      <strong>${escapeHtml(verdict)}</strong>
      <span>${escapeHtml(getLanguage() === 'en' ? target.en : target.sk)}</span>
    </div>
    <button type="button" class="btn-primary" data-next>${last ? 'Vyhodnotiť' : 'Ďalej'}</button>`;
  $('.rivers-answer', dom.panel).replaceWith(answer);
  const next = $('[data-next]', answer);
  next.addEventListener('click', advance);
  next.focus({ preventScroll: true });
  announce(verdict);
}

function advance() {
  if (!game?.answered) return;
  if (game.index + 1 >= game.queue.length) {
    showRoundResult();
    return;
  }
  game.index += 1;
  ask();
}

/* --- learn --------------------------------------------------------------- */

function startLearn() {
  dom.prompt.textContent = 'Klikni na mapu alebo na názov.';
  dom.count.textContent = '';
  dom.progress.style.transform = 'scaleX(0)';
  dom.panel.innerHTML = `
    <div class="rivers-detail" id="riversDetail" aria-live="polite" data-i18n-skip></div>
    ${listMarkup()}
    <div class="rivers-panel-foot"><button type="button" class="btn-primary" data-train>Vyskúšať sa</button></div>`;
  for (const button of $$('.river-item', dom.panel)) button.addEventListener('click', () => selectLearn(button.dataset.id));
  $('[data-train]', dom.panel).addEventListener('click', () => openRiversSetup({ replace: true }));
  showNames(ITEMS.map(({ id }) => ({ id })));
}

function listMarkup() {
  const item = ({ id, no, name }) => `<li><button type="button" class="river-item" data-id="${id}"><span class="river-no">${no}</span><span>${name}</span></button></li>`;
  const group = (kind, title, items, rows) => `<h2>${title}</h2><ul data-kind="${kind}" style="--rows: ${rows}" data-i18n-skip>${items.map(item).join('')}</ul>`;
  return `<div class="river-list">${group('river', 'Rieky', RIVERS, 18)}${group('reservoir', 'Vodné nádrže', RESERVOIRS, 8)}</div>`;
}

/** Bring the rivers or the reservoirs to the top of the list. */
function scrollToKind(kind) {
  const list = $('.river-list', dom.panel);
  const heading = $(`[data-kind="${kind}"]`, list).previousElementSibling;
  list.scrollTop += heading.getBoundingClientRect().top - list.getBoundingClientRect().top;
}

function selectLearn(id) {
  const item = itemById(id);
  clearTones(game.scene);
  setTone(game.scene, id, 'target');
  for (const button of $$('.river-item', dom.panel)) {
    const active = button.dataset.id === id;
    button.setAttribute('aria-pressed', String(active));
    if (active) button.scrollIntoView({ block: 'nearest' });
  }
  $('#riversDetail', dom.panel).innerHTML = `<strong class="river-word">${fullName(id)}</strong> <span>${escapeHtml(getLanguage() === 'en' ? item.en : item.sk)}</span>`;
  showNames(ITEMS.map((entry) => ({ id: entry.id, force: entry.id === id, tone: entry.id === id ? 'target' : null })));
}

/* --- mock exam ----------------------------------------------------------- */

function startExam() {
  if (Object.keys(game.placements).length) toast('Pokračuješ v rozpracovanej skúške.');
  dom.panel.innerHTML = `
    ${listMarkup()}
    <div class="rivers-panel-foot">
      <button type="button" class="btn-soft" data-skip>Ďalšia bez názvu</button>
      <button type="button" class="btn-primary" data-hand-in>Odovzdať</button>
    </div>`;
  for (const button of $$('.river-item', dom.panel)) button.addEventListener('click', () => placeExamName(button.dataset.id));
  $('[data-skip]', dom.panel).addEventListener('click', selectNextUnnamed);
  $('[data-hand-in]', dom.panel).addEventListener('click', handInExam);
  syncExam();
}

function selectExamItem(id) {
  if (!game.picked || kindOf(game.picked) !== kindOf(id)) scrollToKind(kindOf(id));
  game.picked = id;
  syncExam();
}

function selectNextUnnamed() {
  const from = ITEMS.findIndex((item) => item.id === game.picked);
  for (let step = 1; step <= ITEMS.length; step += 1) {
    const { id } = ITEMS[(from + step) % ITEMS.length];
    if (!game.placements[id]) {
      selectExamItem(id);
      return;
    }
  }
}

function placeExamName(nameId) {
  if (game.graded) {
    selectGraded(nameId);
    return;
  }
  const holder = Object.keys(game.placements).find((id) => game.placements[id] === nameId);
  if (!game.picked) {
    // With nothing selected on the map, a used name shows where it went.
    if (holder) selectExamItem(holder);
    else toast('Najprv klikni na mapu, potom na názov.');
    return;
  }
  if (holder) delete game.placements[holder];
  if (holder !== game.picked) game.placements[game.picked] = nameId;
  game.picked = null;
  write(EXAM_KEY, Object.keys(game.placements).length ? game.placements : null);
  syncExam();
}

function syncExam() {
  const done = Object.keys(game.placements).length;
  const used = new Set(Object.values(game.placements));
  const given = game.picked && game.placements[game.picked];
  dom.prompt.textContent = game.picked
    ? isReservoir(game.picked) ? 'Vyber názov zvýraznenej nádrže.' : 'Vyber názov zvýraznenej rieky.'
    : done === ITEMS.length ? 'Všetko je pomenované. Skontroluj to a odovzdaj.' : 'Klikni na rieku alebo nádrž, ktorú spoznávaš.';
  dom.count.textContent = `${done} / ${ITEMS.length}`;
  dom.progress.style.transform = `scaleX(${done / ITEMS.length})`;
  clearTones(game.scene);
  for (const id of Object.keys(game.placements)) setTone(game.scene, id, 'placed');
  if (game.picked) setTone(game.scene, game.picked, 'target');
  for (const button of $$('.river-item', dom.panel)) {
    button.classList.toggle('is-used', used.has(button.dataset.id));
    button.setAttribute('aria-pressed', String(button.dataset.id === given));
    // Orava is in both lists, so only names of the selected kind can be used.
    button.disabled = Boolean(game.picked) && kindOf(button.dataset.id) !== kindOf(game.picked);
  }
  $('[data-skip]', dom.panel).disabled = done === ITEMS.length;
  drawBadges();
  syncLabels();
}

function drawBadges() {
  game.badgeLayer.replaceChildren();
  for (const [id, answer] of Object.entries(game.placements)) {
    const badge = document.createElementNS(SVG_NS, 'g');
    const [x, y] = game.spots[id];
    badge.setAttribute('class', 'river-badge');
    badge.dataset.x = x;
    badge.dataset.y = y;
    if (game.graded) badge.dataset.tone = answer === id ? 'correct' : 'wrong';
    badge.innerHTML = `<circle r="11"/><text text-anchor="middle" dy="4.5">${itemById(answer).no}</text>`;
    game.badgeLayer.append(badge);
  }
  onMapTransform(game.view);
}

async function handInExam() {
  if (game.graded) {
    openOverlay(dom.result, dom.resultAgain);
    return;
  }
  const missing = ITEMS.length - Object.keys(game.placements).length;
  if (missing) {
    const current = game;
    const ok = await confirmDialog({
      title: 'Odovzdať skúšku?',
      message: t('Bez názvu ostáva: {count}. Počíta sa to ako chyba.', { count: missing }),
      okLabel: 'Odovzdať',
      cancelLabel: 'Pokračovať',
    });
    if (!ok || game !== current) return;
  }
  const graded = gradeExam(game.placements);
  game.graded = graded;
  game.picked = null;
  write(EXAM_KEY, null);
  for (const row of graded.rows) progress = recordAnswer(progress, row.id, row.correct, row.answer);
  write(PROGRESS_KEY, progress);
  renderProgress();

  clearTones(game.scene);
  for (const row of graded.rows) setTone(game.scene, row.id, row.correct ? 'correct' : 'wrong');
  for (const button of $$('.river-item', dom.panel)) {
    const row = graded.rows.find((entry) => entry.id === button.dataset.id);
    button.classList.remove('is-used');
    button.disabled = false;
    button.dataset.tone = row.correct ? 'correct' : 'wrong';
  }
  $('[data-skip]', dom.panel).hidden = true;
  $('[data-hand-in]', dom.panel).textContent = 'Výsledok';
  dom.prompt.textContent = 'Správne názvy sú na mape. Čísla sú tvoje odpovede.';
  drawBadges();
  showNames(graded.rows.map((row) => ({ id: row.id, tone: row.correct ? 'correct' : 'wrong' })));
  syncLabels();

  const wrong = graded.rows.filter((row) => !row.correct);
  showResult({
    title: 'Skúška nanečisto',
    correct: graded.correct,
    total: graded.total,
    percent: graded.percent,
    rows: wrong.map((row) => ({ id: row.id, note: row.answer ? t('tvoja odpoveď: {name}', { name: fullName(row.answer) }) : t('bez názvu') })),
  });
}

function selectGraded(id) {
  showNames(game.graded.rows.map((row) => ({ id: row.id, tone: row.correct ? 'correct' : 'wrong', force: row.id === id })));
  for (const button of $$('.river-item', dom.panel)) button.setAttribute('aria-pressed', String(button.dataset.id === id));
  setTone(game.scene, id, game.graded.rows.find((row) => row.id === id).correct ? 'correct' : 'wrong');
  for (const element of $$('.river[data-pulse]', game.scene)) element.removeAttribute('data-pulse');
  itemElement(game.scene, id).setAttribute('data-pulse', '');
}

/* ------------------------------------------------------------------------- */
/* result                                                                    */
/* ------------------------------------------------------------------------- */

function showRoundResult() {
  const total = game.ids.length;
  const note = ({ id, picked }) => {
    const about = getLanguage() === 'en' ? itemById(id).en : itemById(id).sk;
    return picked ? `${about} ${t('Tvoja odpoveď: {name}.', { name: itemById(picked).name })}` : about;
  };
  showResult({
    title: game.drill ? 'Moje chyby' : TITLES[game.format],
    correct: game.right,
    total,
    percent: Math.round((game.right / total) * 100),
    rows: game.misses.map((miss) => ({ id: miss.id, note: note(miss) })),
  });
}

function resultText({ percent }) {
  if (game.drill) {
    return percent === 100
      ? 'Všetko na prvýkrát. Tieto názvy už medzi chybami nemáš.'
      : 'Tieto ostávajú medzi chybami, kým ich neurčíš na prvýkrát:';
  }
  if (percent === 100) return 'Bez jedinej chyby. Takto to má vyzerať aj na skúške.';
  return percent >= 75 ? 'Dobrý základ. Zopakuj si ešte tieto:' : 'Toto si ešte precvič:';
}

function showResult(result) {
  game.result = result;
  // A finished drill offers the mistakes it left out.
  const more = game.drill && !result.rows.length;
  result.practice = (more ? roundItems('mistakes') : result.rows).map((row) => row.id);
  const practice = result.practice.length;
  const time = formatClock((performance.now() - game.startedAt) / 1000);
  playResult(result.percent);
  dom.resultTitle.textContent = result.title;
  dom.resultScore.textContent = t('{correct} z {total}', result);
  dom.resultMeta.textContent = game.format === 'exam' ? `${result.percent} %` : `${result.percent} %, ${time}`;
  dom.resultText.textContent = resultText(result);
  dom.resultRows.innerHTML = result.rows
    .map((row) => `<li><strong class="river-word">${fullName(row.id)}</strong><span>${escapeHtml(row.note)}</span></li>`)
    .join('');
  dom.resultRows.hidden = !result.rows.length;
  dom.resultMistakes.hidden = !practice;
  dom.resultMistakes.textContent = `${t(more ? 'Ďalšie chyby' : 'Precvičiť chyby')} (${practice})`;
  dom.resultAgain.classList.toggle('btn-primary', !practice);
  dom.resultAgain.classList.toggle('btn-soft', Boolean(practice));
  dom.resultMap.hidden = game.format !== 'exam';
  openOverlay(dom.result, practice ? dom.resultMistakes : dom.resultAgain);
}

function bindResult() {
  // The dialog fades out after the round is gone, so a second click finds no game.
  dom.resultMistakes.addEventListener('click', () => {
    if (!game?.result) return;
    startRivers({ format: game.format === 'exam' ? 'find' : game.format, set: 'mistakes', ids: game.result.practice }, { replace: true });
  });
  // The same questions again, even when they are no longer among the mistakes.
  dom.resultAgain.addEventListener('click', () => {
    if (!game?.result) return;
    startRivers({ format: game.format, set: game.set, ids: game.ids }, { replace: true });
  });
  dom.resultSetup.addEventListener('click', () => {
    closeOverlay(dom.result);
    openRiversSetup({ replace: true });
  });
  dom.resultMap.addEventListener('click', () => closeOverlay(dom.result));
  dom.resultClose.addEventListener('click', closeResult);
  dom.resultShare.addEventListener('click', async () => {
    if (!game?.result) return;
    const { title, correct, total, percent } = game.result;
    const text = `${t('Slepá mapa: rieky a nádrže')}, ${t(title)}: ${correct}/${total} (${percent} %)`;
    try {
      if (navigator.share) await navigator.share({ text, url: `${location.origin}${location.pathname}?mode=rivers` });
      else if (await copyText(text)) toast('Výsledok je v schránke.', 'success');
      else toast('Výsledok sa nepodarilo skopírovať.', 'error');
    } catch (error) {
      if (error?.name !== 'AbortError') toast('Výsledok sa nepodarilo zdieľať.', 'error');
    }
  });
}

/** After an exam the graded map is worth reading; a finished round is not. */
function closeResult() {
  closeOverlay(dom.result);
  if (game?.format !== 'exam') leave();
}

/* ------------------------------------------------------------------------- */
/* leaving                                                                   */
/* ------------------------------------------------------------------------- */

function showHome() {
  for (const screen of $$('.screen')) screen.hidden = screen.id !== 'homeScreen';
  document.body.classList.remove('game-active');
}

function closeGame({ keepToken = false } = {}) {
  if (!keepToken) loadToken += 1;
  if (game) {
    clearTimeout(game.nameTimer);
    game.view?.destroy();
  }
  game = null;
  hovered = null;
  dom.score.textContent = '';
  dom.count.textContent = '';
  dom.mapHost.classList.remove('is-over-river');
  dom.screen.hidden = true;
}

function leave() {
  closeOverlay(dom.result);
  closeGame();
  navigate({ screen: 'home' }, { replace: true }); // the home route shows the page and places the focus
}

async function askLeave() {
  const started = game && isPractice(game.format) && (game.index > 0 || game.answered);
  if (started) {
    const current = game;
    const ok = await confirmDialog({
      title: 'Ukončiť tréning?',
      message: 'Odpovede, ktoré už máš, ostanú v tvojom postupe.',
      okLabel: 'Ukončiť',
      cancelLabel: 'Pokračovať',
    });
    if (!ok || game !== current) return;
  }
  leave();
}

/* ------------------------------------------------------------------------- */
/* progress on the home page                                                 */
/* ------------------------------------------------------------------------- */

function renderProgress() {
  if (!dom.homeProgress) return;
  const known = knownCount(progress);
  const mistakes = itemsInSet('mistakes', progress).length;
  dom.homeMistakes.hidden = !mistakes;
  dom.homeMistakes.textContent = `${t('Precvičiť chyby')} (${mistakes})`;
  dom.homeKnown.textContent = t('Slepá mapa: vieš {known} z {total}', { known, total: ITEMS.length });
  const row = ({ id, name }) => {
    const entry = progress[id];
    const state = isKnown(entry) ? 'known' : isMistake(entry) ? 'mistake' : entry ? 'started' : 'new';
    const label = { known: 'vieš', mistake: 'chyba', started: 'rozpracované', new: 'ešte nie' }[state];
    return `<li data-state="${state}">${name}<span class="sr-only">, ${t(label)}</span></li>`;
  };
  dom.homeProgress.innerHTML = RIVERS.map(row).join('');
  dom.homeReservoirs.innerHTML = RESERVOIRS.map(row).join('');
}

export function resetRiversProgress() {
  progress = {};
  write(PROGRESS_KEY, null);
  write(EXAM_KEY, null);
  renderProgress();
}

/* ------------------------------------------------------------------------- */
/* init                                                                      */
/* ------------------------------------------------------------------------- */

function onKeydown(event) {
  if (event.key === 'Escape') {
    if ($('#classicConfirmOverlay').classList.contains('is-open')) return;
    if (dom.setup.classList.contains('is-open')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeSetup();
    } else if (dom.result.classList.contains('is-open')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeResult();
    } else if (!dom.screen.hidden && !$('.overlay:not([hidden])')) {
      event.preventDefault();
      askLeave();
    }
    return;
  }
  if (!game || dom.screen.hidden || $('.overlay:not([hidden])')) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const onButton = event.target.closest?.('button, a, input');
  if ((event.key === 'Enter' || event.key === ' ') && !onButton && game.answered) {
    event.preventDefault();
    advance();
  } else if (game.format === 'name' && !game.answered && /^[1-4]$/.test(event.key)) {
    answerName(game.options[Number(event.key) - 1]);
  } else if (event.key === '+' || event.key === '=') game.view.zoomIn();
  else if (event.key === '-') game.view.zoomOut();
  else if (event.key === '0') game.view.fit();
  else if (event.key.startsWith('Arrow')) {
    const step = event.shiftKey ? 190 : 64;
    const [dx, dy] = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
    event.preventDefault();
    game.view.panBy(dx, dy);
  }
}

export function initRivers() {
  Object.assign(dom, {
    screen: $('#riversScreen'),
    title: $('#riversTitle'),
    count: $('#riversCount'),
    score: $('#riversScore'),
    progress: $('#riversProgress'),
    prompt: $('#riversPrompt'),
    mapHost: $('#riversMapHost'),
    panel: $('#riversPanel'),
    setup: $('#riversSetupOverlay'),
    setupClose: $('#riversSetupClose'),
    setupStart: $('#riversSetupStart'),
    setField: $('#riversSetField'),
    mistakesCount: $('#riversMistakesCount'),
    mistakesPanel: $('#riversMistakesPanel'),
    mistakesList: $('#riversMistakesList'),
    shortField: $('#riversShortField'),
    short: $('#riversShort'),
    result: $('#riversResultOverlay'),
    resultTitle: $('#riversResultTitle'),
    resultScore: $('#riversResultScore'),
    resultMeta: $('#riversResultMeta'),
    resultText: $('#riversResultText'),
    resultRows: $('#riversResultRows'),
    resultMistakes: $('#riversResultMistakes'),
    resultAgain: $('#riversResultAgain'),
    resultSetup: $('#riversResultSetup'),
    resultShare: $('#riversResultShare'),
    resultMap: $('#riversResultMap'),
    resultClose: $('#riversResultClose'),
    homeKnown: $('#riversKnown'),
    homeMistakes: $('#riversHomeMistakes'),
    homeProgress: $('#riversProgressList'),
    homeReservoirs: $('#reservoirsProgressList'),
  });
  progress = normalizeProgress(read(PROGRESS_KEY));
  renderProgress();
  bindPicker();
  bindResult();

  $('#riversBack').addEventListener('click', askLeave);
  $('#riversZoomIn').addEventListener('click', () => game?.view.zoomIn());
  $('#riversZoomOut').addEventListener('click', () => game?.view.zoomOut());
  $('#riversZoomFit').addEventListener('click', () => game?.view.fit());
  dom.mapHost.addEventListener('pointermove', onMapHover);
  dom.mapHost.addEventListener('keydown', onRiverKey);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-rivers]');
    if (!trigger) return;
    event.preventDefault();
    if (trigger.dataset.rivers === 'mistakes') {
      choice.set = 'mistakes';
      if (!isPractice(choice.format)) choice.format = 'find';
    }
    if (['setup', 'mistakes'].includes(trigger.dataset.rivers)) openRiversSetup();
    else startRivers({ format: trigger.dataset.rivers, set: 'all' });
  });
  window.addEventListener('i18n:change', () => {
    renderProgress();
    syncPicker();
  });
  window.addEventListener('route:change', (event) => {
    if (event.detail.route.screen !== 'rivers-game') closeGame();
  });
  registerRoute('rivers-setup', () => openRiversSetup({ history: false }));
  registerRoute('rivers-game', (route) => startRivers(route, { history: false }));
}
