/* ------------------------------------------------------------------------- */
/* "We've moved" dialog                                                      */
/*                                                                           */
/* em.adriansliacky.sk redirects every address here with #from-em appended   */
/* (redirect/worker.js). Visitors who arrive that way get one dialog saying  */
/* the site has a new name and address. The fragment never reaches a server, */
/* so search engines and caches see the plain address.                       */
/* Self-contained, so the generated search pages can load it too.            */
/* ------------------------------------------------------------------------- */

import { NOTICE_KEY } from './notice.js';

const MARK = '#from-em';

const TEXT = {
  sk: {
    title: 'Nová adresa, nový názov',
    body: [
      'Táto stránka predtým fungovala na adrese em.adriansliacky.sk pod názvom Editor máp&nbsp;2. Teraz sa volá <b translate="no">Mapík</b> a&nbsp;nájdeš ju tu, na <b translate="no">mapik.adriansliacky.sk</b>.',
      'Hry, mapy aj editor fungujú ako doteraz. Ulož si novú adresu do záložiek.',
      'Postup uložený na starej adrese sa sem nepreniesol.',
    ],
    ok: 'Rozumiem',
    close: 'Zavrieť',
  },
  en: {
    title: 'New address, new name',
    body: [
      'This site used to run at em.adriansliacky.sk under the name Editor máp&nbsp;2. It’s now called <b translate="no">Mapik</b> and lives here, at <b translate="no">mapik.adriansliacky.sk</b>.',
      'The games, maps and editor work as before. Bookmark the new address.',
      'Progress you saved on the old address doesn’t carry over.',
    ],
    ok: 'Got it',
    close: 'Close',
  },
};

function showMovedDialog() {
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
  overlay.querySelector('h2').textContent = t.title;
  const x = overlay.querySelector('.dialog-x');
  x.setAttribute('aria-label', t.close);
  x.title = t.close;
  overlay.querySelector('.dialog-body').innerHTML = t.body.map((p) => `<p>${p}</p>`).join('');
  const ok = overlay.querySelector('.btn-primary');
  ok.textContent = t.ok;

  const before = document.activeElement;
  const close = () => {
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

if (location.hash === MARK) {
  // Drop the mark so a reload or a shared link doesn't show the dialog again.
  history.replaceState(history.state, '', location.pathname + location.search);
  showMovedDialog();
}
