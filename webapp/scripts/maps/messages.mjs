/* ------------------------------------------------------------------------- */
/* Game texts written for Mapík. The English versions are GAME_MESSAGES_EN    */
/* in js/translations.js; keep both in step.                                 */
/*                                                                           */
/* Tokens the games fill in: ENTITYTYPE (the question noun plus a space),    */
/* ENTITYNAME, CORRECTQ, TOTALQ, TOTALTIME, PERCENT, TOTALSCORE, SCORE.      */
/* Numbers arrive with a leading space; %20 is a kept space after a tag.     */
/* The games also rely on the words "otázok" and "bodov" in the totals.      */
/* &#160; keeps one-letter Slovak words on the line of the next word.        */
/* ------------------------------------------------------------------------- */

const em = (color, text) => `<b><font color="${color}">${text}</font></b>`;
const NAME = '#1d4e89';
const GOOD = '#1b7a3c';
const BAD = '#b3261e';
const NUM = '#7a3e12';

export const GAME_MESSAGES = {
  testTitle: 'Vyskúšaj sa!',
  testQuestion: `Nájdi na mape ENTITYTYPE${em(NAME, 'ENTITYNAME')}.`,
  correctTestAnswer: em(GOOD, 'Áno, presne tak!'),
  incorrectTestAnswer: `${em(BAD, 'Tentoraz nie.')}%20Zelená značka ukazuje správne miesto.`,
  nextTestQuestion: 'Pokračuj tlačidlom „Ďalej“.',
  lastTestQuestion: 'Klikni na „Ďalej“ a uvidíš výsledok.',
  testFinalScore: `Správne:${em(NUM, 'CORRECTQ')}%20z${em(NUM, 'TOTALQ')}%20otázok, čas${em(NUM, 'TOTALTIME')}, úspešnosť${em(NUM, 'PERCENT&#160;%')}.`,

  distanceTitle: 'Traf sa!',
  distanceQuestion: `Klikni čo najbližšie na ENTITYTYPE${em(NAME, 'ENTITYNAME')}.`,
  distanceFinalScore: `Spolu máš${em(NUM, 'TOTALSCORE')}%20bodov za${em(NUM, 'TOTALTIME')}, úspešnosť${em(NUM, 'PERCENT&#160;%')}.`,
  distanceAnswers: [
    { min: 85, max: 100, text: `${em(GOOD, 'Skvelý zásah!')}%20Body za tip:${em(GOOD, 'SCORE')}.` },
    { min: 60, max: 84, text: `${em(NAME, 'Blízko.')}%20Body za tip:${em(NAME, 'SCORE')}.` },
    { min: 1, max: 59, text: `${em(NAME, 'Ďaleko od cieľa.')}%20Body za tip:${em(NAME, 'SCORE')}.` },
    { min: 0, max: 0, text: `${em(BAD, 'Úplne mimo.')}%20Tentoraz bez bodu.` },
  ],

  puzzleTitle: 'Poskladaj!',
  puzzleTollerance: '15',
  puzzleQuestion: `Potiahni ENTITYTYPE${em(NAME, 'ENTITYNAME')}%20na správne miesto.`,
  puzzleMinSize: '20',
  correctPuzzleAnswer: em(GOOD, 'Sedí presne.'),
  incorrectPuzzleAnswer: em(BAD, 'ENTITYNAME patrí inam.'),
  nextPuzzleQuestion: 'Pokračuj tlačidlom „Ďalej“.',
  lastPuzzleQuestion: 'Klikni na „Ďalej“ a uvidíš výsledok.',
  puzzleFinalScore: `Na správnom mieste:${em(NUM, 'CORRECTQ')}%20z${em(NUM, 'TOTALQ')}%20ENTITYTYPE, čas${em(NUM, 'TOTALTIME')}, úspešnosť${em(NUM, 'PERCENT&#160;%')}.`,
};

/** Difficulty levels: the highest object level used and how many pins a question shows. */
export const LEVELS = [
  { label: 'ľahká', maxLevel: 1, numTargets: 3 },
  { label: 'stredná', maxLevel: 2, numTargets: 5 },
  { label: 'ťažká', maxLevel: 3, numTargets: 7 },
];
