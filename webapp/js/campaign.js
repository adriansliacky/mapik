/* ------------------------------------------------------------------------- */
/* Limited-time hero                                                         */
/*                                                                           */
/* Until the deadline the home page leads with the river exam. Only the hero */
/* changes afterwards; the mode itself stays in the list of games.           */
/* ------------------------------------------------------------------------- */

const MAX_TIMEOUT = 2 ** 31 - 1;

/** Which game the hero shows at a moment. A broken deadline means Traf sa!. */
export function heroAt(now, until) {
  return now < Date.parse(until) ? 'rivers' : 'aim';
}

/** Last whole day of the campaign in Slovak time, e.g. "stredy 16. decembra". */
export function lastDay(until, lang) {
  const date = new Date(Date.parse(until) - 1);
  const locale = lang === 'en' ? 'en-GB' : 'sk-SK';
  const part = (options) => new Intl.DateTimeFormat(locale, { timeZone: 'Europe/Bratislava', ...options });
  if (lang === 'en') return part({ weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  const genitive = {
    pondelok: 'pondelka', utorok: 'utorka', streda: 'stredy', štvrtok: 'štvrtka', piatok: 'piatka', sobota: 'soboty', nedeľa: 'nedele',
  };
  const weekday = part({ weekday: 'long' }).format(date);
  return `${genitive[weekday] || weekday} ${part({ day: 'numeric', month: 'long' }).format(date)}`;
}

/** Keep <html data-hero> right, also in a tab left open past the deadline. */
export function watchHero(onChange) {
  const root = document.documentElement;
  const until = root.dataset.riversUntil;
  const update = () => {
    const next = heroAt(Date.now(), until);
    if (root.dataset.hero !== next) {
      root.dataset.hero = next;
      onChange(next);
    }
  };
  const left = Date.parse(until) - Date.now();
  if (left > 0 && left < MAX_TIMEOUT) setTimeout(update, left + 50);
  // Timers pause while a laptop sleeps, so check again on return to the tab.
  document.addEventListener('visibilitychange', update);
  update();
}
