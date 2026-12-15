/* Runs before first paint so the hero never flashes from one game to another.
 * The deadline is the data-rivers-until attribute on <html>. After it passes,
 * or without JavaScript, the hero is Traf sa! again.
 * The rename notice works the same way: shown until data-rename-until unless
 * the visitor closed it (js/notice.js).
 * Also migrates legacy localStorage keys to mapik.* and imports progress
 * transferred from em.adriansliacky.sk before app.js reads localStorage. */
(function () {
  var root = document.documentElement;
  root.dataset.hero = Date.now() < Date.parse(root.dataset.riversUntil) ? 'rivers' : 'aim';

  var LEGACY_KEY_MAP = {
    'editorMap2.rivers.v1': 'mapik.rivers.v1',
    'editorMap2.riversExam.v1': 'mapik.riversExam.v1',
    'editorMap2.activitySetup.v3': 'mapik.activitySetup.v3',
    'editorMap2.lastMap.v1': 'mapik.lastMap.v1',
    'editorMap2.language': 'mapik.language',
    'editorMap2.sound.v1': 'mapik.sound.v1',
  };
  var TRANSFER_KEYS = [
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
  var MIGRATED_KEY = 'mapik.migratedFromEm.v1';
  var DISMISSED_KEY = 'mapik.movedDialog.v1';
  var TRIED_KEY = 'mapik.emTransferTried';

  // One-time local key rename: move any legacy editorMap2.* keys to mapik.*
  // before app.js, rivers.js, i18n.js or sound.js read them.
  try {
    for (var oldKey in LEGACY_KEY_MAP) {
      if (!Object.prototype.hasOwnProperty.call(LEGACY_KEY_MAP, oldKey)) continue;
      var oldVal = localStorage.getItem(oldKey);
      if (oldVal != null) {
        var newKey = LEGACY_KEY_MAP[oldKey];
        if (localStorage.getItem(newKey) == null) localStorage.setItem(newKey, oldVal);
        if (typeof localStorage.removeItem === 'function') localStorage.removeItem(oldKey);
      }
    }
  } catch (e) {
    // Storage blocked: continue with defaults.
  }

  var hash = typeof location !== 'undefined' ? (location.hash || '') : '';
  var fromOld = hash === '#from-em'
    || hash.indexOf('#from-em-import=') === 0
    || hash === '#from-em-empty'
    || hash.indexOf('#from-em-manual-import=') === 0
    || hash === '#from-em-manual-empty';

  function stripHash() {
    try {
      if (typeof history !== 'undefined' && typeof location !== 'undefined') {
        history.replaceState(history.state, '', location.pathname + location.search);
      }
    } catch (e) {
      // Ignore if history is restricted.
    }
  }

  function decodeAndImport(encoded) {
    var count = 0;
    try {
      var pad = encoded.replace(/-/g, '+').replace(/_/g, '/');
      while (pad.length % 4) pad += '=';
      var bin = atob(pad);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (parsed && typeof parsed === 'object') {
        for (var j = 0; j < TRANSFER_KEYS.length; j++) {
          var k = TRANSFER_KEYS[j];
          var v = parsed[k];
          var dest = LEGACY_KEY_MAP[k] || k;
          if (typeof v === 'string' && v.length <= 32768 && localStorage.getItem(dest) == null) {
            localStorage.setItem(dest, v);
            count++;
          }
        }
      }
    } catch (e) {
      // Ignore malformed payloads.
    }
    return count;
  }

  if (fromOld) {
    var dismissed = false;
    var migrated = false;
    var hasProgress = false;
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === 'closed';
      migrated = localStorage.getItem(MIGRATED_KEY) === '1';
      hasProgress = Boolean(
        localStorage.getItem('trafSa.stats.v2')
        || localStorage.getItem('mapik.rivers.v1')
        || localStorage.getItem('mapik.riversExam.v1')
      );
    } catch (e) {
      // Storage blocked.
    }

    if (hash.indexOf('#from-em-import=') === 0 || hash.indexOf('#from-em-manual-import=') === 0) {
      var manual = hash.indexOf('#from-em-manual-import=') === 0;
      var payload = hash.slice(manual ? '#from-em-manual-import='.length : '#from-em-import='.length);
      var imported = decodeAndImport(payload);
      try { localStorage.setItem(MIGRATED_KEY, '1'); } catch (e) { /* ignore */ }
      stripHash();
      if (typeof window !== 'undefined') {
        window.__mapikFromEm = { show: manual || !dismissed, imported: imported, manual: manual };
      }
    } else if (hash === '#from-em-empty' || hash === '#from-em-manual-empty') {
      var isManualEmpty = hash === '#from-em-manual-empty';
      try { localStorage.setItem(MIGRATED_KEY, '1'); } catch (e) { /* ignore */ }
      stripHash();
      if (typeof window !== 'undefined') {
        window.__mapikFromEm = { show: isManualEmpty || !dismissed, imported: 0, manual: isManualEmpty };
      }
    } else if (hash === '#from-em') {
      var canBounce = false;
      try {
        canBounce = !migrated && !hasProgress
          && typeof location !== 'undefined' && location.hostname === 'mapik.adriansliacky.sk'
          && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(TRIED_KEY) !== '1';
      } catch (e) {
        canBounce = false;
      }
      if (canBounce) {
        try { sessionStorage.setItem(TRIED_KEY, '1'); } catch (e) { /* ignore */ }
        location.replace(
          'https://em.adriansliacky.sk/prenos?to=' + encodeURIComponent(location.pathname + location.search)
        );
        return;
      }
      stripHash();
      if (typeof window !== 'undefined') {
        window.__mapikFromEm = { show: !dismissed, imported: 0, manual: false };
      }
    }
  }

  var closed = false;
  try {
    closed = localStorage.getItem('mapik.renameNotice.v1') === 'closed';
  } catch (error) {
    // Storage can be blocked; then the notice shows until the deadline.
  }
  if (!closed && !fromOld && Date.now() < Date.parse(root.dataset.renameUntil)) {
    root.dataset.renameNotice = '';
  }
}());
