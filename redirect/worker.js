// The old address em.adriansliacky.sk: every path goes to the same path on
// Mapík with a permanent redirect, query string kept. The #from-em fragment
// tells the page to show the "new address, new name" dialog (webapp/js/moved.js).
// Fragments never reach servers, so search engines see the plain address.
// Google's verification file is a static asset and is served before this runs.

const TARGET = 'https://mapik.adriansliacky.sk';

export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    return new Response(null, {
      status: 301,
      headers: {
        Location: `${TARGET}${pathname}${search}#from-em`,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  },
};
