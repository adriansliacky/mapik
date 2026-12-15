/* Fullscreen buttons. The whole page goes fullscreen, so it stays that way from
 * one screen to the next. */

import { $$, toast } from './classic-ui.js';

const root = document.documentElement;
const request = root.requestFullscreen || root.webkitRequestFullscreen;
const exit = document.exitFullscreen || document.webkitExitFullscreen;
const active = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

// Safari on an iPhone has no fullscreen for pages. A page added to the home
// screen opens without the browser bars, so the button explains that instead.
const isPhoneSafari = /iPhone|iPod/.test(navigator.userAgent);
const isInstalled = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

function sync() {
  const on = active();
  for (const button of $$('[data-fullscreen]')) {
    const label = on ? 'Ukončiť celú obrazovku' : 'Celá obrazovka';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('is-on', on);
  }
}

async function toggle() {
  if (!request) {
    toast('iPhone to v prehliadači nedovolí. Ťukni na Zdieľať a Pridať na plochu, potom sa hra otvorí bez líšt.', '', 7000);
    return;
  }
  try {
    if (active()) await exit.call(document);
    else await request.call(root, { navigationUI: 'hide' });
  } catch (error) {
    console.warn(error);
    toast('Celú obrazovku sa nepodarilo zapnúť.', 'error');
  }
}

export function initFullscreen() {
  if (!request && (!isPhoneSafari || isInstalled)) return; // the buttons stay hidden
  for (const button of $$('[data-fullscreen]')) {
    button.hidden = false;
    button.addEventListener('click', toggle);
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  sync();
}
