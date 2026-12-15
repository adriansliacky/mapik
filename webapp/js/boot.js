/* Runs before first paint so the hero never flashes from one game to another.
 * The deadline is the data-rivers-until attribute on <html>. After it passes,
 * or without JavaScript, the hero is Traf sa! again.
 * The rename notice works the same way: shown until data-rename-until unless
 * the visitor closed it (js/notice.js). */
(function () {
  var root = document.documentElement;
  root.dataset.hero = Date.now() < Date.parse(root.dataset.riversUntil) ? 'rivers' : 'aim';
  var closed = false;
  try {
    closed = localStorage.getItem('mapik.renameNotice.v1') === 'closed';
  } catch (error) {
    // Storage can be blocked; then the notice shows until the deadline.
  }
  var fromOld = typeof location !== 'undefined' && location.hash === '#from-em';
  if (!closed && !fromOld && Date.now() < Date.parse(root.dataset.renameUntil)) {
    root.dataset.renameNotice = '';
  }
}());
