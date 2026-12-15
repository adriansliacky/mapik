// The old address em.adriansliacky.sk:
// - Every real path redirects 301 to the same path and query on Mapík with
//   #from-em appended (fragments never reach servers, so crawlers see plain 301s).
// - /prenos is a tiny noindex helper page that reads this origin's saved game
//   progress from localStorage and hands it back to mapik.adriansliacky.sk in a
//   URL fragment (never sent to any server).
// - Google's verification file is a static asset and is served before this runs.

const TARGET = 'https://mapik.adriansliacky.sk';

const TRANSFER_KEYS = [
  'trafSa.settings.v2',
  'trafSa.stats.v2',
  'editorMap2.rivers.v1',
  'editorMap2.riversExam.v1',
  'editorMap2.activitySetup.v3',
  'editorMap2.lastMap.v1',
  'editorMap2.language',
  'editorMap2.sound.v1',
];

function safeTargetPath(raw) {
  if (typeof raw !== 'string') return '/';
  if (!raw.startsWith('/') || raw.startsWith('//') || /[\r\n]/.test(raw)) return '/';
  return raw;
}

function transferHtml(toPath, manual) {
  const keysJson = JSON.stringify(TRANSFER_KEYS);
  const targetUrl = JSON.stringify(`${TARGET}${toPath}`);
  const prefix = manual ? 'from-em-manual' : 'from-em';
  return `<!doctype html>
<html lang="sk">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<title>Mapík</title>
</head>
<body>
<noscript><p><a href="${TARGET}/">Mapík</a></p></noscript>
<script>
(function () {
  var target = ${targetUrl};
  var keys = ${keysJson};
  var data = {};
  var count = 0;
  try {
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = localStorage.getItem(k);
      if (v != null && v.length <= 32768) {
        data[k] = v;
        count++;
      }
    }
  } catch (e) {
    // Storage blocked: continue without data.
  }
  if (!count) {
    location.replace(target + '#${prefix}-empty');
    return;
  }
  try {
    var bytes = new TextEncoder().encode(JSON.stringify(data));
    var bin = '';
    for (var j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    var b64 = btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    location.replace(target + '#${prefix}-import=' + b64);
  } catch (e) {
    location.replace(target + '#${prefix}-empty');
  }
}());
</script>
</body>
</html>`;
}

export default {
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/prenos') {
      const to = safeTargetPath(url.searchParams.get('to'));
      const manual = url.searchParams.get('manual') === '1';
      return new Response(transferHtml(to, manual), {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'Referrer-Policy': 'no-referrer',
        },
      });
    }
    return new Response(null, {
      status: 301,
      headers: {
        Location: `${TARGET}${url.pathname}${url.search}#from-em`,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  },
};
