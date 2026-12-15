/* ------------------------------------------------------------------------- */
/* Rename notice                                                             */
/*                                                                           */
/* Tells returning visitors that the site is now Mapík at a new address.     */
/* js/boot.js decides before first paint whether it shows; this module only */
/* closes it and remembers that.                                             */
/* ------------------------------------------------------------------------- */

export const NOTICE_KEY = 'mapik.renameNotice.v1';

export function initRenameNotice() {
  const root = document.documentElement;
  const notice = document.querySelector('#renameNotice');
  const close = document.querySelector('#renameNoticeClose');
  if (!notice || !close) return;
  close.addEventListener('click', () => {
    try {
      localStorage.setItem(NOTICE_KEY, 'closed');
    } catch (error) {
      console.warn('The notice is closed for this visit only; storage is blocked.', error);
    }
    // The button disappears with the notice, so keep focus at the top of the page.
    document.querySelector('#homeScreen .brand')?.focus();
    const done = () => delete root.dataset.renameNotice;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      done();
      return;
    }
    notice.classList.add('is-leaving');
    notice.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 250); // in case the transition never runs
  });
}
