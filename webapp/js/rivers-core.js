/* ------------------------------------------------------------------------- */
/* Slepá mapa: rieky a nádrže — data and rules                               */
/*                                                                           */
/* Based on exercise 10 of the school worksheet "Hydrosféra SR". The module  */
/* is free of DOM access so every rule can be tested in Node.                */
/* ------------------------------------------------------------------------- */

/**
 * The 35 rivers of the worksheet. `no` is the number printed next to the name.
 * Their courses come from OpenStreetMap; scripts/build-maps.mjs writes them to
 * data/rivers.json.
 */
export const RIVERS = [
  { no: 1, id: 'bodrog', name: 'Bodrog', sk: 'Vzniká sútokom Latorice a Ondavy.', en: 'Formed where the Latorica and Ondava meet.' },
  { no: 2, id: 'dunaj', name: 'Dunaj', sk: 'Tvorí južnú hranicu s Maďarskom.', en: 'Forms the southern border with Hungary.' },
  { no: 3, id: 'ipel', name: 'Ipeľ', sk: 'Hraničná rieka, vlieva sa do Dunaja.', en: 'A border river, flows into the Dunaj.' },
  { no: 4, id: 'hornad', name: 'Hornád', sk: 'Preteká cez Spišskú Novú Ves a Košice.', en: 'Flows through Spišská Nová Ves and Košice.' },
  { no: 5, id: 'hron', name: 'Hron', sk: 'Tečie stredom Slovenska cez Banskú Bystricu a Zvolen do Dunaja.', en: 'Crosses central Slovakia through Banská Bystrica and Zvolen to the Dunaj.' },
  { no: 6, id: 'kysuca', name: 'Kysuca', sk: 'Tečie cez Čadcu, vlieva sa do Váhu pri Žiline.', en: 'Flows through Čadca and joins the Váh near Žilina.' },
  { no: 7, id: 'laborec', name: 'Laborec', sk: 'Tečie cez Humenné a Michalovce do Latorice.', en: 'Flows through Humenné and Michalovce to the Latorica.' },
  { no: 8, id: 'latorica', name: 'Latorica', sk: 'Priteká z Ukrajiny, s Ondavou vytvára Bodrog.', en: 'Comes from Ukraine and forms the Bodrog with the Ondava.' },
  { no: 9, id: 'maly-dunaj', name: 'Malý Dunaj', sk: 'Rameno Dunaja od Bratislavy, vlieva sa do Váhu pri Kolárove.', en: 'A branch of the Dunaj from Bratislava that joins the Váh at Kolárovo.' },
  { no: 10, id: 'morava', name: 'Morava', sk: 'Tvorí západnú hranicu, vlieva sa do Dunaja pri Devíne.', en: 'Forms the western border and joins the Dunaj at Devín.' },
  { no: 11, id: 'nitra', name: 'Nitra', sk: 'Tečie cez Prievidzu, Topoľčany a Nitru do Váhu.', en: 'Flows through Prievidza, Topoľčany and Nitra to the Váh.' },
  { no: 12, id: 'ondava', name: 'Ondava', sk: 'Tečie na východe zo severu na juh, s Latoricou vytvára Bodrog.', en: 'Runs north to south in the east and forms the Bodrog with the Latorica.' },
  { no: 13, id: 'orava', name: 'Orava', sk: 'Vyteká z Oravskej priehrady, vlieva sa do Váhu.', en: 'Leaves the Orava reservoir and joins the Váh.' },
  { no: 14, id: 'poprad', name: 'Poprad', sk: 'Tečie na sever do Poľska, patrí k úmoriu Baltského mora.', en: 'Flows north to Poland and drains to the Baltic Sea.' },
  { no: 15, id: 'slana', name: 'Slaná', sk: 'Tečie cez Rožňavu do Maďarska.', en: 'Flows through Rožňava to Hungary.' },
  { no: 16, id: 'tisa', name: 'Tisa', sk: 'Krátky úsek v najjuhovýchodnejšom cípe Slovenska.', en: 'A short stretch in the far south-eastern corner of Slovakia.' },
  { no: 17, id: 'topla', name: 'Topľa', sk: 'Tečie cez Bardejov a Vranov nad Topľou do Ondavy.', en: 'Flows through Bardejov and Vranov nad Topľou to the Ondava.' },
  { no: 18, id: 'torysa', name: 'Torysa', sk: 'Tečie cez Prešov, vlieva sa do Hornádu pod Košicami.', en: 'Flows through Prešov and joins the Hornád below Košice.' },
  { no: 19, id: 'vah', name: 'Váh', sk: 'Najdlhšia slovenská rieka, vlieva sa do Dunaja v Komárne.', en: 'The longest Slovak river, joins the Dunaj in Komárno.' },
  { no: 20, id: 'bebrava', name: 'Bebrava', sk: 'Tečie cez Bánovce nad Bebravou do Nitry.', en: 'Flows through Bánovce nad Bebravou to the Nitra.' },
  { no: 21, id: 'bodva', name: 'Bodva', sk: 'Tečie juhozápadne od Košíc do Maďarska.', en: 'Runs south-west of Košice to Hungary.' },
  { no: 22, id: 'cirocha', name: 'Cirocha', sk: 'Tečie cez Sninu, vlieva sa do Laborca v Humennom.', en: 'Flows through Snina and joins the Laborec in Humenné.' },
  { no: 23, id: 'dudvah', name: 'Dudváh', sk: 'Tečie súbežne s Váhom, západne od neho.', en: 'Runs parallel to the Váh, west of it.' },
  { no: 24, id: 'dunajec', name: 'Dunajec', sk: 'Hraničná rieka s Poľskom v Pieninách.', en: 'The border river with Poland in the Pieniny mountains.' },
  { no: 25, id: 'hnilec', name: 'Hnilec', sk: 'Tečie súbežne s Hornádom, južne od neho, do nádrže Ružín.', en: 'Runs parallel to the Hornád, south of it, to the Ružín reservoir.' },
  { no: 26, id: 'krupinica', name: 'Krupinica', sk: 'Tečie cez Krupinu, vlieva sa do Ipľa pri Šahách.', en: 'Flows through Krupina and joins the Ipeľ near Šahy.' },
  { no: 27, id: 'myjava', name: 'Myjava', sk: 'Tečie cez Myjavu a Senicu do Moravy.', en: 'Flows through Myjava and Senica to the Morava.' },
  { no: 28, id: 'rajcianka', name: 'Rajčianka', sk: 'Tečie z juhu na sever, vlieva sa do Váhu v Žiline.', en: 'Runs south to north and joins the Váh in Žilina.' },
  { no: 29, id: 'rimava', name: 'Rimava', sk: 'Tečie cez Rimavskú Sobotu do Slanej.', en: 'Flows through Rimavská Sobota to the Slaná.' },
  { no: 30, id: 'sikenica', name: 'Sikenica', sk: 'Tečie východne od Levíc, vlieva sa do Hrona.', en: 'Runs east of Levice and joins the Hron.' },
  { no: 31, id: 'slatina', name: 'Slatina', sk: 'Vlieva sa do Hrona vo Zvolene.', en: 'Joins the Hron in Zvolen.' },
  { no: 32, id: 'trnavka', name: 'Trnávka', sk: 'Na mape sú dve: pri Trnave a pri Trebišove. Uznáva sa každá.', en: 'There are two on the map: near Trnava and near Trebišov. Either one counts.' },
  { no: 33, id: 'turiec', name: 'Turiec', sk: 'Tečie Turčianskou kotlinou cez Martin do Váhu.', en: 'Flows through the Turiec basin and Martin to the Váh.' },
  { no: 34, id: 'uh', name: 'Uh', sk: 'Priteká z Ukrajiny, vlieva sa do Laborca.', en: 'Comes from Ukraine and joins the Laborec.' },
  { no: 35, id: 'zitava', name: 'Žitava', sk: 'Tečie cez Zlaté Moravce do Nitry.', en: 'Flows through Zlaté Moravce to the Nitra.' },
];

/**
 * The 16 reservoirs of the same worksheet, outlined from OpenStreetMap. Number 41 shares its
 * name with the river Orava, so questions always say which kind they ask for.
 */
export const RESERVOIRS = [
  { no: 36, kind: 'reservoir', id: 'gabcikovo', name: 'Gabčíkovo', sk: 'Na Dunaji pod Bratislavou, s najväčšou vodnou elektrárňou na Slovensku.', en: 'On the Dunaj below Bratislava, with the largest hydroelectric plant in Slovakia.' },
  { no: 37, kind: 'reservoir', id: 'kralova', name: 'Kráľová', sk: 'Na dolnom Váhu medzi Sereďou a Šaľou.', en: 'On the lower Váh between Sereď and Šaľa.' },
  { no: 38, kind: 'reservoir', id: 'liptovska-mara', name: 'Liptovská Mara', sk: 'Na Váhu pri Liptovskom Mikuláši.', en: 'On the Váh near Liptovský Mikuláš.' },
  { no: 39, kind: 'reservoir', id: 'nosice', name: 'Nosice', sk: 'Na Váhu pri Púchove, volá sa aj Priehrada mládeže.', en: 'On the Váh near Púchov, also called Priehrada mládeže.' },
  { no: 40, kind: 'reservoir', id: 'nova-bystrica', name: 'Nová Bystrica', sk: 'Na Kysuciach na rieke Bystrica, nádrž na pitnú vodu.', en: 'In the Kysuce region on the Bystrica river, a drinking water reservoir.' },
  { no: 41, kind: 'reservoir', id: 'oravska-priehrada', name: 'Orava', sk: 'Na severe pri Námestove. Vyteká z nej rieka Orava.', en: 'In the north near Námestovo. The river Orava flows out of it.' },
  { no: 42, kind: 'reservoir', id: 'ruzin', name: 'Ružín', sk: 'Na Hornáde pri Margecanoch, severozápadne od Košíc.', en: 'On the Hornád near Margecany, north-west of Košice.' },
  { no: 43, kind: 'reservoir', id: 'slnava', name: 'Sĺňava', sk: 'Na Váhu pri Piešťanoch.', en: 'On the Váh at Piešťany.' },
  { no: 44, kind: 'reservoir', id: 'starina', name: 'Starina', sk: 'Na Ciroche za Sninou, najväčšia nádrž na pitnú vodu na Slovensku.', en: 'On the Cirocha beyond Snina, the largest drinking water reservoir in Slovakia.' },
  { no: 45, kind: 'reservoir', id: 'velka-domasa', name: 'Veľká Domaša', sk: 'Na Ondave medzi Stropkovom a Vranovom nad Topľou.', en: 'On the Ondava between Stropkov and Vranov nad Topľou.' },
  { no: 46, kind: 'reservoir', id: 'zemplinska-sirava', name: 'Zemplínska šírava', sk: 'Na východe pri Michalovciach, napája ju kanál z Laborca.', en: 'In the east near Michalovce, fed by a canal from the Laborec.' },
  { no: 47, kind: 'reservoir', id: 'hrinova', name: 'Hriňová', sk: 'Na hornom toku Slatiny pod Poľanou.', en: 'On the upper Slatina below the Poľana mountains.' },
  { no: 48, kind: 'reservoir', id: 'palcmanska-masa', name: 'Palcmanská Maša', sk: 'Na hornom Hnilci v Slovenskom raji, pri Dedinkách.', en: 'On the upper Hnilec in the Slovak Paradise, near Dedinky.' },
  { no: 49, kind: 'reservoir', id: 'motova', name: 'Môťová', sk: 'Na Slatine pri Zvolene.', en: 'On the Slatina near Zvolen.' },
  { no: 50, kind: 'reservoir', id: 'cierny-vah', name: 'Čierny Váh', sk: 'V Liptove na Čiernom Váhu, patrí k prečerpávacej elektrárni.', en: 'In the Liptov region on the Čierny Váh, part of a pumped-storage power plant.' },
  { no: 51, kind: 'reservoir', id: 'malinec', name: 'Málinec', sk: 'Na hornom Ipli severne od Lučenca, nádrž na pitnú vodu.', en: 'On the upper Ipeľ north of Lučenec, a drinking water reservoir.' },
];

/** Everything on the worksheet, numbered 1 to 51. */
export const ITEMS = [...RIVERS, ...RESERVOIRS];

const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
const LAST_MAIN = 19; // the worksheet's first box ends with the Váh

export const FORMATS = ['find', 'name', 'exam', 'learn'];
export const SETS = ['main', 'small', 'rivers', 'reservoirs', 'all', 'mistakes'];

export function itemById(id) {
  return BY_ID.get(id) || null;
}

export function isReservoir(id) {
  return BY_ID.get(id)?.kind === 'reservoir';
}

export function shuffle(list, rng = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Rivers and reservoirs in one practice set, in worksheet order. */
export function itemsInSet(set, progress = {}) {
  if (set === 'main') return RIVERS.filter((river) => river.no <= LAST_MAIN);
  if (set === 'small') return RIVERS.filter((river) => river.no > LAST_MAIN);
  if (set === 'rivers') return RIVERS.slice();
  if (set === 'reservoirs') return RESERVOIRS.slice();
  if (set === 'mistakes') return ITEMS.filter((item) => isMistake(progress[item.id]));
  return ITEMS.slice();
}

/* --- geometry ------------------------------------------------------------ */

function distanceToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Shortest distance from a map point to a river made of polylines. */
export function distanceToRiver(point, lines) {
  let best = Infinity;
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      best = Math.min(best, distanceToSegment(point.x, point.y, line[i - 1], line[i]));
    }
  }
  return best;
}

/** Id of the river under a tap, or null when nothing is within reach. */
export function nearestRiver(point, rivers, reach) {
  let best = null;
  let bestDistance = reach;
  for (const [id, lines] of Object.entries(rivers)) {
    const distance = distanceToRiver(point, lines);
    if (distance <= bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}

/** Even-odd test for a closed outline. */
function isInside({ x, y }, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const [ax, ay] = ring[i - 1];
    const [bx, by] = ring[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Id of the reservoir under a tap. Its marker and its whole area count. */
export function nearestReservoir(point, reservoirs, reach) {
  let best = null;
  let bestDistance = reach;
  for (const [id, { at, shape }] of Object.entries(reservoirs)) {
    const distance = shape.some((ring) => isInside(point, ring)) ? 0 : Math.hypot(point.x - at[0], point.y - at[1]);
    if (distance <= bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * What a tap means. A question about one `kind` never picks the other. When
 * both are open the closer one wins, with a head start for the reservoir,
 * because it lies on a river and would otherwise always lose.
 */
export function itemAt(point, data, reach, kind = null) {
  if (kind === 'river') return nearestRiver(point, data.rivers, reach);
  if (kind === 'reservoir') return nearestReservoir(point, data.reservoirs, reach * 1.5);
  const river = nearestRiver(point, data.rivers, reach);
  if (!river) return nearestReservoir(point, data.reservoirs, reach);
  return nearestReservoir(point, data.reservoirs, distanceToRiver(point, data.rivers[river]) + reach * 0.3) || river;
}

/* --- questions ----------------------------------------------------------- */

/**
 * Answer choices for one highlighted item. Wrong choices come from its own kind
 * (`lines` holds only that kind) and lie close to it, because those are the
 * ones people mix up. `always` is the name the player last confused with it.
 */
export function nameOptions(targetId, lines, count = 4, rng = Math.random, always = null) {
  const line = lines[targetId].flat();
  const gaps = Object.entries(lines)
    .filter(([id]) => id !== targetId)
    .map(([id, own]) => {
      const points = own.flat();
      const average = points.reduce((sum, [x, y]) => sum + distanceToRiver({ x, y }, [line]), 0) / points.length;
      return { id, average };
    })
    .sort((a, b) => a.average - b.average);
  const wrong = shuffle(gaps.slice(0, 7).map((entry) => entry.id), rng).slice(0, count - 1);
  if (always && always !== targetId && lines[always] && !wrong.includes(always)) wrong[0] = always;
  return shuffle([targetId, ...wrong], rng);
}

const RETRY_GAP = 3;

/** Mistake practice: a missed item comes back after a few other questions. */
export function requeue(queue, index, gap = RETRY_GAP) {
  const next = queue.slice();
  next.splice(index + 1 + gap, 0, queue[index]); // splice stops at the end of the queue
  return next;
}

/** Grade the mock exam. `placements` maps an item on the map to a chosen name. */
export function gradeExam(placements) {
  const rows = ITEMS.map(({ id }) => {
    const answer = placements[id] || null;
    return { id, answer, correct: answer === id };
  });
  const correct = rows.filter((row) => row.correct).length;
  return { rows, correct, total: rows.length, percent: Math.round((correct / rows.length) * 100) };
}

/* --- progress ------------------------------------------------------------ */

const KNOWN_STREAK = 2;

/** A wrong answer worth remembering: another item of the same kind. */
const isMixUp = (id, picked) => typeof picked === 'string' && picked !== id && BY_ID.has(picked) && isReservoir(picked) === isReservoir(id);

/** Copy only well-formed counters out of untrusted stored data. */
export function normalizeProgress(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
  for (const { id } of ITEMS) {
    const entry = Object.hasOwn(raw, id) ? raw[id] : null;
    if (!entry || typeof entry !== 'object') continue;
    const next = { right: count(entry.right), wrong: count(entry.wrong), streak: count(entry.streak) };
    if (isMixUp(id, entry.mixed)) next.mixed = entry.mixed;
    if (next.right || next.wrong) out[id] = next;
  }
  return out;
}

/** `picked` is what the player answered instead, null when they did not know. */
export function recordAnswer(progress, id, correct, picked = null) {
  const entry = progress[id] || { right: 0, wrong: 0, streak: 0 };
  const next = correct
    ? { ...entry, right: entry.right + 1, streak: entry.streak + 1 }
    : { ...entry, wrong: entry.wrong + 1, streak: 0 };
  if (!correct && isMixUp(id, picked)) next.mixed = picked;
  return { ...progress, [id]: next };
}

/** An item counts as known after two correct answers in a row. */
export function isKnown(entry) {
  return Boolean(entry && entry.streak >= KNOWN_STREAK);
}

/** An item stays among the mistakes until it is answered correctly again. */
export function isMistake(entry) {
  return Boolean(entry && entry.wrong > 0 && entry.streak === 0);
}

/** Current mistakes, the ones answered wrong most often first. */
export function hardestMistakes(progress) {
  return itemsInSet('mistakes', progress).sort((a, b) => progress[b.id].wrong - progress[a.id].wrong);
}

export function knownCount(progress) {
  return ITEMS.filter(({ id }) => isKnown(progress[id])).length;
}

/** Slovak counting form for a set: 1 rieka, 2 nádrže, 5 otázok when mixed. */
export function countWord(items) {
  const reservoirs = items.filter((item) => item.kind === 'reservoir').length;
  const [one, few, many] = !reservoirs ? ['rieka', 'rieky', 'riek']
    : reservoirs === items.length ? ['nádrž', 'nádrže', 'nádrží'] : ['otázka', 'otázky', 'otázok'];
  if (items.length === 1) return one;
  return items.length >= 2 && items.length <= 4 ? few : many;
}
