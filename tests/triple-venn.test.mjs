import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score, TIERS } from './helpers.mjs';
import { renderQuestion } from '../js/renderers.js';

const triples = questions.filter((q) => q.thirdLabel);
const byId = (id) => questions.find((q) => q.id === id);
const listed = (q) => TIERS.flatMap((tier) => q.tiers[tier]);

const multiple = (k) => (n) => n % k === 0;
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const DATA = [40, 60, 290];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** The probability of landing on a number that fits, on a fair spinner numbered from 1 to n. */
const chance = (n, fits) => Array.from({ length: n }, (_, i) => i + 1).filter(fits).length / n;

// Each question's circles as rules, and the numbers to try
const RULES = {
  V024: [999, multiple(7), multiple(2), (n) => String(n).includes('5')],
  V025: [199, multiple(4), multiple(6), multiple(10)],
  V028: [2000, (n) => mean([...DATA, n]) < mean(DATA), (n) => median([...DATA, n]) > median(DATA),
    (n) => Number.isInteger(mean([...DATA, n]))],
  V029: [359, (n) => n > 90 && n < 180, multiple(10),
    (n) => n < 180 && 360 % (180 - n) === 0 && 360 / (180 - n) >= 3],
  V030: [59, (x) => 3 * x - 5 > 40, (x) => x * x < 1000, (x) => x >= 5 && (x - 5) % 4 === 0],
  V031: [300, (kmh) => kmh / 3.6 > 5, (kmh) => Number.isInteger(kmh / 6), (kmh) => kmh < (70 * 8) / 5],
  V032: [99, (n) => chance(n, (i) => i % 2 === 0) < 1 / 2, (n) => 3 * chance(n, (i) => i % 3 === 0) === 1,
    (n) => chance(n, (i) => Number.isInteger(Math.sqrt(i))) < 1 / 5]
};

test('three-circle number questions list every right answer and no wrong ones', () => {
  for (const [id, [max, ...rules]] of Object.entries(RULES)) {
    const q = byId(id);
    const thatFit = (count) => Array.from({ length: max }, (_, i) => i + 1)
      .filter((n) => rules.filter((rule) => rule(n)).length === count);
    const answers = listed(q).map(Number).sort((a, b) => a - b);
    assert.deepEqual(answers, thatFit(q.exactlyTwo ? 2 : 3), id);
    if (q.exactlyTwo) assert.deepEqual(q.fitsAllThree.map(Number), thatFit(3), id);
  }
});

test('V026 lists every recurring fraction between a half and 1', () => {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const expected = [];
  for (let d = 2; d <= 15; d++) {
    for (let n = 1; n < d; n++) {
      if (gcd(n, d) === 1 && 2 * n > d && 10 ** 9 % d) expected.push(`${n}/${d}`);
    }
  }
  assert.deepEqual(listed(byId('V026')).sort(), expected.sort());
});

test('every V027 answer has an R and at least 7 letters', () => {
  for (const word of listed(byId('V027'))) {
    assert.match(word, /r/i);
    assert.ok(word.replace(/[^a-z]/gi, '').length >= 7, word);
  }
});

test('an answer that fits all three circles is told why it misses', () => {
  for (const q of triples.filter((q) => q.exactlyTwo)) {
    for (const answer of q.fitsAllThree) {
      const result = score(q, answer);
      assert.equal(result.rarity, 'miss');
      assert.match(result.feedback, /all three circles/);
    }
  }
  assert.equal(score(byId('V029'), '120°').rarity, 'miss');
  assert.equal(score(byId('V029'), '165°').rarity, 'mathillion');
});

test('the diagram shows three circles, with one or three parts shaded', () => {
  for (const q of questions.filter((q) => q.type === 'venn')) {
    const html = renderQuestion({ question: q, index: 0, total: 5, dayNumber: 1 });
    const count = (part) => html.split(`class="${part}"`).length - 1;
    assert.equal(count('venn-circle'), q.thirdLabel ? 3 : 2, q.id);
    assert.equal(count('venn-lens'), q.exactlyTwo ? 3 : 1, q.id);
    assert.equal(html.includes('<u>exactly two</u>'), Boolean(q.exactlyTwo), q.id);
  }
});
