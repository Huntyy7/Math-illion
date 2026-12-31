import test from 'node:test';
import assert from 'node:assert/strict';
import { explainAnswer } from '../js/explain.js';
import { renderSummary } from '../js/renderers.js';
import { scoreAnswer } from '../js/scoring.js';
import { TIERS, config, questions } from './helpers.mjs';

const numeric = questions.filter(({ type, inputMode }) =>
  ['number_gen', 'counterexample', 'venn'].includes(type) && ['numeric', 'fraction'].includes(inputMode));
const listed = (question) => TIERS.flatMap((tier) => question.tiers[tier] ?? []);
const isRight = (question, answer) => scoreAnswer(question, answer, config.rarityMeta).rarity !== 'miss';
const getText = ({ checks = [], reason }) => [...checks.map(([, why]) => why), reason].filter(Boolean);

/** Every right answer, then a wide range of guesses. */
function getGuesses(question) {
  const guesses = question.inputMode === 'fraction'
    ? Array.from({ length: 28 }, (_, b) => Array.from({ length: b + 2 }, (_, a) => `${a + 1}/${b + 1}`)).flat()
    : [...Array.from({ length: 1005 }, (_, i) => i + 1), 1024, 1296, 5000, 9999, 12000].map(String);
  return new Set([...listed(question).map(String), ...guesses]);
}

/** Works out one side of an equation such as "180 − 360 ÷ 12" or "2³ × 3". */
function work(side) {
  const sum = side
    .replace(/,/g, '')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => `**${[...run].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d)).join('')}`)
    .replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  assert.match(sum, /^[\d\s.()*/+-]+$/);
  return Function(`return ${sum.replace(/(\d)\s*\((?=\d)/g, '$1*(')}`)();
}

test('every number answer has a reason, which always agrees with the score', () => {
  for (const question of numeric) {
    for (const answer of getGuesses(question)) {
      const explained = explainAnswer(question, answer, isRight(question, answer));
      assert.ok(explained && getText(explained).length, `${question.id}: ${answer}`);
      const text = getText(explained).join(' | ');
      assert.doesNotMatch(text, /undefined|null|NaN|Infinity/, `${question.id}: ${answer}`);
      if (explained.checks) {
        assert.equal(explained.checks.length, question.thirdLabel ? 3 : 2, question.id);
      }
    }
  }
});

test('every sum in a reason is right', () => {
  let total = 0;
  const side = String.raw`[\d(][\d\s.,()⁰¹²³⁴⁵⁶⁷⁸⁹×÷+−/]*`;
  for (const question of numeric) {
    for (const answer of getGuesses(question)) {
      for (const text of getText(explainAnswer(question, answer, isRight(question, answer)))) {
        for (const part of text.replace(/°/g, '').split(/[.,:]? (?=[a-zI])|[.,;:] /)) {
          // Leaves out money, surds, cut-off decimals and "1 + 2 + 3 + …"
          const [sum] = part.match(new RegExp(`(?<![√£…] ?)${side}(= ${side})+$`)) ?? [];
          if (!sum || /[£√…%]/.test(part)) continue;
          const values = sum.split('=').map(work);
          for (const value of values) assert.ok(Math.abs(value - values[0]) < 0.01, `${question.id} ${answer}: ${text}`);
          total++;
        }
      }
    }
  }
  assert.ok(total > 10_000, `Only ${total} sums were checked`);
});

test('every Grid Hunt tile has a reason, right or wrong, and its sums are right', () => {
  const side = String.raw`[−-]?[\d(][\d\s.,()⁰¹²³⁴⁵⁶⁷⁸⁹×÷+−/]*`;
  let total = 0;
  for (const question of questions.filter(({ type }) => type === 'grid_hunt')) {
    for (const tile of question.tiles) {
      const reason = tile.why || tile.mathillionNote;
      assert.ok(reason && !/[$\\]/.test(reason), `${question.id}: ${tile.html}`);
      const html = show(question, tile.html, tile.rarity);
      assert.match(html, tile.rarity === 'miss' ? /Why it doesn’t work<\/strong> \S/ : /Why it works<\/strong> \S/, `${question.id}: ${tile.html}`);
      for (const part of (tile.why ?? '').split(/[.,:]? (?=[a-zA-Z])|[.,;:] /)) {
        const [sum] = /√/.test(part) ? [] : part.match(new RegExp(`${side}(= ${side})+$`)) ?? [];
        if (!sum) continue;
        const values = sum.split('=').map(work);
        for (const value of values) assert.ok(Math.abs(value - values[0]) < 0.006, `${question.id}: ${reason}`);
        total++;
      }
    }
  }
  assert.ok(total > 450, `Only ${total} sums were checked`);
});

test('answers that can’t be read have nothing to say', () => {
  const prime = numeric.find(({ id }) => id === 'NG001');
  for (const answer of ['', 'seven', '0', '-7', '99999999999']) assert.equal(explainAnswer(prime, answer, false), null, answer);
  assert.equal(explainAnswer(prime, '9', true), null, 'a reason never disagrees with the score');
  assert.equal(explainAnswer(prime, '7.5', false).reason, 'It needs to be a whole number');
});

const show = (question, answer, rarity = 'miss', extra = {}) => renderSummary({
  dayEntry: { day: 9 }, isToday: true, totalScore: 0, dayRecord: { bestScore: 0 }, rarityMeta: config.rarityMeta,
  history: [{ question, answer, answerDisplay: answer, result: { rarity, points: 0, css: rarity, label: rarity }, ...extra }]
});
const find = (id) => questions.find((question) => question.id === id);

test('the summary says why an answer works or doesn’t', () => {
  assert.match(show(find('NG001'), '7', 'common'), /Why it works<\/strong> The only factors of 7/);
  assert.match(show(find('NG001'), '9'), /Why it doesn’t work<\/strong> 3 goes into 9/);
  const venn = show(find('V002'), '7');
  assert.equal(venn.match(/class="is-missed"/g).length, 2);
  assert.doesNotMatch(show(find('V002'), '', 'miss', { skipped: true }), /is-m|Why it|last try/);
  assert.doesNotMatch(show(find('V002'), '', 'miss', { timedOut: true, triedAnswer: '' }), /is-m|Why it|last try/);
});

test('the last wrong try is explained when time runs out or it’s skipped', () => {
  for (const how of [{ timedOut: true }, { skipped: true }]) {
    const html = show(find('NG001'), '', 'miss', { ...how, triedAnswer: '91', triedDisplay: '91' });
    assert.match(html, /Your last try: 91[\s\S]*Why it doesn’t work<\/strong> 7 goes into 91/);
    assert.equal(show(find('V002'), '', 'miss', { ...how, triedAnswer: '7', triedDisplay: '7' }).match(/class="is-missed"/g).length, 2);
  }
  assert.doesNotMatch(show(find('CR001'), '', 'miss', { timedOut: true, triedAnswer: 'zebra', triedDisplay: 'zebra' }), /last try/);
});

test('the explained questions are all the number ones', () => assert.ok(numeric.length > 60));

test('a Checklist answer has a tick or cross on each rule', () => {
  for (const question of questions.filter(({ type }) => type === 'checklist')) {
    const marks = show(question, question.tiers.mathillion[0], 'mathillion').match(/class="is-met"/g) ?? [];
    assert.equal(marks.length, 5, question.id);
  }
});

test('every Visual Grid Hunt tile has a reason, right or wrong', () => {
  for (const question of questions.filter(({ type }) => type === 'visual_grid_hunt')) {
    for (const tile of question.tiles) {
      const html = show(question, tile.id, tile.rarity);
      assert.match(html, tile.rarity === 'miss' ? /Why it doesn’t work<\/strong> \S/ : /Why it works<\/strong> \S/, tile.id);
      assert.doesNotMatch(html, /camo|misconception|trap:|chiral/i, tile.id);
    }
  }
});

test('V019 checks each circle for a number written in words', () => {
  const question = find('V019');
  for (const word of listed(question)) assert.ok(explainAnswer(question, word, true), word);
  assert.deepEqual(explainAnswer(question, 'Twenty-one', false).checks.map(([isMet]) => isMet), [false, true]);
  assert.deepEqual(explainAnswer(question, 'three', false).checks.map(([isMet]) => isMet), [true, false]);
  assert.equal(explainAnswer(question, 'zebra', false), null);
});

test('other wrong tries say what the game said at the time', () => {
  const tries = {
    FG001: ['3,4', /3% of 4 is 0.12, not 12/],
    DE004: ['2+3', /must contain the variable /],
    NR001: ['2 + 3', /Your expression equals 5, not 36/],
    LC001: ['zebra', /must contain the letter P/],
    LR001: ['zebra', /Only use letters from the rack/]
  };
  for (const [id, [triedAnswer, reason]] of Object.entries(tries)) {
    const html = show(find(id), '', 'miss', { timedOut: true, triedAnswer, triedDisplay: triedAnswer });
    assert.match(html, /Your last try:/, id);
    assert.match(html, reason, id);
  }
  for (const [id, word] of [['LC001', 'pppp'], ['CR001', 'zebra']]) {
    assert.doesNotMatch(show(find(id), '', 'miss', { timedOut: true, triedAnswer: word, triedDisplay: word }), /last try|accepted answer/, id);
  }
});
