/* ------------------------------------------------------------------------- */
/* "We've moved" dialog & progress carryover                                 */
/*                                                                           */
/* em.adriansliacky.sk redirects every address here with #from-em appended   */
/* (redirect/worker.js). On the first arrival from the old address, boot.js  */
/* (or this module on generated search pages) bounces through /prenos on     */
/* em.adriansliacky.sk to carry over saved progress and preferences via the  */
/* URL fragment, then shows one dialog saying the site has a new name and    */
/* address. Once the visitor closes that dialog, future visits from the old  */
/* address land quietly without showing it again.                            */
/* ------------------------------------------------------------------------- */

import { NOTICE_KEY } from './notice.js';

export const MOVED_DISMISSED_KEY = 'mapik.movedDialog.v1';
export const MIGRATED_KEY = 'mapik.migratedFromEm.v1';

export const LEGACY_KEY_MAP = {
  'editorMap2.rivers.v1': 'mapik.rivers.v1',
  'editorMap2.riversExam.v1': 'mapik.riversExam.v1',
  'editorMap2.activitySetup.v3': 'mapik.activitySetup.v3',
  'editorMap2.lastMap.v1': 'mapik.lastMap.v1',
  'editorMap2.language': 'mapik.language',
  'editorMap2.sound.v1': 'mapik.sound.v1',
};

export const TRANSFER_KEYS = [
  'trafSa.settings.v2',
  'trafSa.stats.v2',
  'editorMap2.rivers.v1',
  'editorMap2.riversExam.v1',
  'editorMap2.activitySetup.v3',
  'editorMap2.lastMap.v1',
  'editorMap2.language',
  'editorMap2.sound.v1',
  'mapik.rivers.v1',
  'mapik.riversExam.v1',
  'mapik.activitySetup.v3',
  'mapik.lastMap.v1',
  'mapik.language',
  'mapik.sound.v1',
];

const MARK = '#from-em';
const TRIED_KEY = 'mapik.emTransferTried';

const TEXT = {
  sk: {
    title: 'Nová adresa, nový názov',
    body: [
      'Táto stránka predtým fungovala na adrese em.adriansliacky.sk pod názvom Editor máp&nbsp;2. Teraz sa volá <b translate="no">Mapík</b> a&nbsp;nájdeš ju tu, na <b translate="no">mapik.adriansliacky.sk</b>.',
      'Hry, mapy aj editor fungujú ako doteraz. Ulož si novú adresu do záložiek.',
    ],
    imported: 'Tvoj uložený postup a&nbsp;nastavenia zo starej adresy sme preniesli.',
    manualTitle: 'Prenos postupu',
    manualImported: 'Tvoj uložený postup a&nbsp;nastavenia zo starej adresy em.adriansliacky.sk sú prenesené.',
    manualEmpty: 'Na starej adrese em.adriansliacky.sk sme v&nbsp;tomto prehliadači nenašli žiadny uložený postup.',
    ok: 'Rozumiem',
    close: 'Zavrieť',
  },
  en: {
    title: 'New address, new name',
    body: [
      'This site used to run at em.adriansliacky.sk under the name Editor máp&nbsp;2. It’s now called <b translate="no">Mapik</b> and lives here, at <b translate="no">mapik.adriansliacky.sk</b>.',
      'The games, maps and editor work as before. Bookmark the new address.',
    ],
    imported: 'Your saved progress and settings from the old address have been carried over.',
    manualTitle: 'Carry over progress',
    manualImported: 'Your saved progress and settings from em.adriansliacky.sk have been carried over.',
    manualEmpty: 'No saved progress was found on em.adriansliacky.sk in this browser.',
    ok: 'Got it',
    close: 'Close',
  },
};

/** Decode a base64url UTF-8 JSON payload from /prenos. Returns null on error. */
export function decodeTransferPayload(encoded) {
  if (typeof encoded !== 'string' || !encoded || encoded.length > 131072) return null;
  try {
    let pad = encoded.replace(/-/g, '+').replace(/_/g, '/');
    while (pad.length % 4) pad += '=';
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Write only allowlisted string keys that are not already present in storage. */
export function applyTransferPayload(payload, storage) {
  if (!payload || !storage) return 0;
  let imported = 0;
  for (const key of TRANSFER_KEYS) {
    const value = payload[key];
    if (typeof value !== 'string' || value.length > 32768) continue;
    const dest = LEGACY_KEY_MAP[key] || key;
    if (storage.getItem(dest) == null) {
      storage.setItem(dest, value);
      imported += 1;
    }
  }
  return imported;
}

function showMovedDialog({ imported = 0, manual = false } = {}) {
  const root = document.documentElement;
  const t = TEXT[root.lang === 'en' ? 'en' : 'sk'];

  // The dialog says everything the rename banner would, so retire the banner.
  delete root.dataset.renameNotice;
  try {
    localStorage.setItem(NOTICE_KEY, 'closed');
  } catch (error) {
    // Storage blocked: the banner may come back on the next visit; harmless.
  }

  const overlay = document.createElement('div');
  overlay.className = 'overlay moved-overlay is-open';
  overlay.setAttribute('data-i18n-skip', '');
  overlay.innerHTML = `
    <div class="dialog confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="movedTitle">
      <div class="dialog-head">
        <h2 id="movedTitle"></h2>
        <button type="button" class="dialog-x" data-close>×</button>
      </div>
      <div class="dialog-body"></div>
      <div class="dialog-actions">
        <button type="button" class="btn-primary" data-close></button>
      </div>
    </div>`;
  overlay.querySelector('h2').textContent = manual ? t.manualTitle : t.title;
  const x = overlay.querySelector('.dialog-x');
  x.setAttribute('aria-label', t.close);
  x.title = t.close;

  const paragraphs = manual
    ? [imported > 0 ? t.manualImported : t.manualEmpty]
    : (imported > 0 ? [...t.body, t.imported] : t.body);
  overlay.querySelector('.dialog-body').innerHTML = paragraphs.map((p) => `<p>${p}</p>`).join('');
  const ok = overlay.querySelector('.btn-primary');
  ok.textContent = t.ok;

  const before = document.activeElement;
  const close = () => {
    if (!manual) {
      try {
        localStorage.setItem(MOVED_DISMISSED_KEY, 'closed');
      } catch {
        // Storage blocked: silent ignore.
      }
    }
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    if (!document.querySelector('.overlay.is-open')) document.body.classList.remove('overlay-open');
    if (before && before !== document.body && document.contains(before)) before.focus();
  };
  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      // Keep focus inside: the dialog has just two buttons.
      event.preventDefault();
      (document.activeElement === ok ? x : ok).focus();
    }
  };
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey, true);
  document.body.classList.add('overlay-open');
  document.body.append(overlay);
  ok.focus();
}

function wireManualCarryoverButton() {
  const btn = document.querySelector('#importOldProgressBtn');
  if (!btn) return;
  const until = Date.parse(document.documentElement.dataset.renameUntil || '');
  let migrated = false;
  try {
    migrated = localStorage.getItem(MIGRATED_KEY) === '1';
  } catch {
    migrated = true;
  }
  const onProd = location.hostname === 'mapik.adriansliacky.sk';
  if (!migrated && onProd && (!until || Date.now() < until)) {
    btn.hidden = false;
    btn.addEventListener('click', () => {
      location.href = `https://em.adriansliacky.sk/prenos?to=${encodeURIComponent(location.pathname + location.search)}&manual=1`;
    });
  }
}

function run() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // On index.html, boot.js already ran before app.js so imported progress was
  // in place before the first render. On generated search pages, handle the
  // hash directly here.
  const fromBoot = window.__mapikFromEm;
  if (fromBoot) {
    delete window.__mapikFromEm;
    if (fromBoot.show) showMovedDialog(fromBoot);
    wireManualCarryoverButton();
    return;
  }

  const hash = location.hash || '';
  const isImport = hash.startsWith('#from-em-import=') || hash.startsWith('#from-em-manual-import=');
  const isEmpty = hash === '#from-em-empty' || hash === '#from-em-manual-empty';
  const isPlain = hash === MARK;

  if (isImport || isEmpty || isPlain) {
    let dismissed = false;
    let migrated = false;
    try {
      dismissed = localStorage.getItem(MOVED_DISMISSED_KEY) === 'closed';
      migrated = localStorage.getItem(MIGRATED_KEY) === '1';
    } catch {
      // Storage blocked.
    }

    if (isPlain) {
      let canBounce = false;
      try {
        canBounce = !migrated
          && location.hostname === 'mapik.adriansliacky.sk'
          && sessionStorage.getItem(TRIED_KEY) !== '1';
      } catch {
        canBounce = false;
      }
      if (canBounce) {
        try { sessionStorage.setItem(TRIED_KEY, '1'); } catch { /* ignore */ }
        location.replace(
          `https://em.adriansliacky.sk/prenos?to=${encodeURIComponent(location.pathname + location.search)}`
        );
        return;
      }
      history.replaceState(history.state, '', location.pathname + location.search);
      if (!dismissed) showMovedDialog({ imported: 0, manual: false });
    } else if (isImport) {
      const manual = hash.startsWith('#from-em-manual-import=');
      const raw = hash.slice(manual ? '#from-em-manual-import='.length : '#from-em-import='.length);
      let imported = 0;
      try {
        imported = applyTransferPayload(decodeTransferPayload(raw), localStorage);
        localStorage.setItem(MIGRATED_KEY, '1');
      } catch {
        // Storage blocked.
      }
      history.replaceState(history.state, '', location.pathname + location.search);
      if (manual || !dismissed) showMovedDialog({ imported, manual });
    } else if (isEmpty) {
      const manual = hash === '#from-em-manual-empty';
      try { localStorage.setItem(MIGRATED_KEY, '1'); } catch { /* ignore */ }
      history.replaceState(history.state, '', location.pathname + location.search);
      if (manual || !dismissed) showMovedDialog({ imported: 0, manual });
    }
  }

  wireManualCarryoverButton();
}

run();
