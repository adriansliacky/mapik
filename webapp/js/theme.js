/* Picks the light or dark theme before the first paint and writes it to
 * <html data-theme>. It normally follows the system. Dark Reader and the forced
 * dark mode of Chromium browsers would recolour the light theme instead, which
 * leaves white land, faint names or black lines on black. The site has its own
 * dark theme, so it switches to that one and tells the tool to stand down. */
(function () {
  var root = document.documentElement;
  var system = window.matchMedia('(prefers-color-scheme: dark)');
  var forced = false;

  function apply() {
    root.dataset.theme = forced || system.matches ? 'dark' : 'light';
    if (!forced) return;
    // The address bar colours are tied to the system theme by a media query. The
    // dark one comes first in the HTML: Dark Reader resets only the first.
    document.querySelectorAll('meta[name="theme-color"][media*="light"]').forEach(function (meta) {
      meta.content = '#0c1b26';
    });
  }

  /* With forced dark on, even a plain light canvas is no longer white. */
  function browserForcesDark() {
    var probe = document.createElement('div');
    probe.style.cssText = 'display: none; background-color: canvas; color-scheme: light';
    root.appendChild(probe);
    var colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour !== 'rgb(255, 255, 255)';
  }

  /* Its filter modes invert the light theme as a whole, which works, so they are
   * left alone. The default and the static mode recolour the parts. */
  function darkReaderRecolours() {
    var mode = root.getAttribute('data-darkreader-mode');
    return mode === 'static' || (mode === 'dynamic' && root.getAttribute('data-darkreader-scheme') === 'dark');
  }

  function replaceDarkReader() {
    if (!darkReaderRecolours()) return;
    forced = true;
    apply();
    var staticSheet = document.querySelector('style#dark-reader-style'); // it ignores the lock
    if (staticSheet) staticSheet.remove();
    if (document.querySelector('meta[name="darkreader-lock"]')) return;
    var lock = document.createElement('meta');
    lock.name = 'darkreader-lock';
    document.head.appendChild(lock);
  }

  forced = browserForcesDark();
  apply();
  if (system.addEventListener) system.addEventListener('change', apply);
  // The extension may start after this script, or be switched on later.
  new MutationObserver(replaceDarkReader).observe(root, {
    attributes: true, attributeFilter: ['data-darkreader-mode', 'data-darkreader-scheme'],
  });
  replaceDarkReader();
}());
