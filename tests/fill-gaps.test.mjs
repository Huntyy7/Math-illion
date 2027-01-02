import test from 'node:test';
import assert from 'node:assert/strict';
import { createGaps, isGapsFull, pressGapKey, renderGaps, showGaps } from '../js/fillGaps.js';
import { scoreRound } from '../server/rounds.js';
import { questions, score, TIERS } from './helpers.mjs';

const gaps = questions.filter((q) => q.type === 'fill_gaps');
const byLayout = (layout) => gaps.find((q) => q.layout === layout);
const listed = (q) => TIERS.flatMap((tier) => q.tiers[tier]);

const isWhole = Number.isInteger;
const hcf = (a, b) => (b ? hcf(b, a % b) : a);
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const pairs = (max, get) => range(1, max).flatMap((a) => range(1, max).map((b) => get(a, b)));

// Finds every right answer from the question's wording, without using the game's code.
// Each gives all the sets of numbers to try, then the rule they must follow
const RULES = {
  percent: [() => range(1, 1200).map((p) => [p, 1200 / p]), ([, n]) => isWhole(n)],
  cuboid: [() => pairs(720, (a, b) => [a, b, 720 / a / b]), ([a, b, c]) => isWhole(c) && a <= b && b <= c],
  fractions: [() => pairs(50, (a, b) => [a, b, (a * b) / (a + b)]), ([a, b, c]) => isWhole(c) && a <= b],
  trapezium: [() => pairs(20, (a, b) => [a, b, 72 / (a + b)]), ([a, b, h]) => isWhole(h) && a < b && h <= 20],
  mean: [() => pairs(28, (a, b) => [a, b, 28 - a - b]), ([a, b, c]) => a >= 4 && a <= b && b <= c],
  bracket: [() => pairs(100, (a, b) => [a, b, 100 / a - 3 * b]), ([a, , c]) => a > 1 && isWhole(c) && c > 0],
  recurring: [() => pairs(30, (a, b) => [a, b, (9 * a) / b]), ([a, b, c]) => a < b && isWhole(c)],
  ratio: [() => pairs(100, (a, b) => [a, b]), ([a, b]) => a <= b && hcf(a, b) === 1 && 100 % (a + b) === 0],
  lcm: [() => pairs(60, (a, b) => [a, b]), ([a, b]) => a <= b && (a * b) / hcf(a, b) === 60],
  isosceles: [() => range(1, 89).map((b) => [180 - 2 * b, b, b]), ([a, b]) => a !== b && a % 3 === 0 && b % 3 === 0],
  outcomes: [() => pairs(14, (a, b) => [a, b, 2 ** a * 6 ** b]), ([, , n]) => n <= 10000],
  roots: [() => pairs(50, (a, b) => [a, b, Math.sqrt(a * b)]), ([a, b, c]) => a < b && isWhole(c)],
  sale: [() => range(1, 99).map((off) => [7200 / (100 - off), off]), ([price]) => isWhole(price)],
  sequence: [() => range(1, 54).map((b) => [55 - 2 * b, b, 55 - b]), ([a]) => a > 0],
  powers: [() => pairs(50, (a, c) => [a, c * c - a ** 3, c]), ([, b]) => b >= 1 && b <= 50],
  journey: [() => pairs(420, (speed, hours) => [hours, (25200 / speed) - 60 * hours, speed]), ([, m]) => isWhole(m) && m >= 1 && m <= 59],
  // Once two of the gaps are known, the totals of 15 matches and 30 goals fix two more
  goals: [() => pairs(15, (a, b) => range(1, 15).map((c) => {
    const e = 30 - b - 2 * c - 3 * (15 - a - b - c);
    return [a, b, c, 15 - a - b - c - e, e];
  })).flat(), (f) => Math.min(...f) >= 1]
};

test('every right answer is listed once, and nothing else is', () => {
  assert.equal(gaps.length, Object.keys(RULES).length);
  for (const q of gaps) {
    const [all, isRight] = RULES[q.layout];
    const right = all().filter(isRight).map((numbers) => numbers.join(','));
    assert.deepEqual(listed(q).sort(), right.sort(), q.id);
  }
});

test('every question lasts 60 seconds and has at least 20 answers, mostly epic', () => {
  for (const q of gaps) {
    assert.equal(q.timeLimit, 60, q.id);
    assert.ok(listed(q).length >= 20, q.id);
    assert.ok(q.tiers.common.length <= 3, q.id);
    assert.ok(q.tiers.epic.length >= q.tiers.uncommon.length, q.id);
  }
});

test('numbers can only be swapped where the order makes no difference', () => {
  for (const q of gaps) {
    const [a, b, ...rest] = q.tiers.mathillion[0].split(',');
    const isSame = a === b || Boolean(q.anyOrder);
    assert.equal(score(q, [b, a, ...rest].join(',')).rarity === 'mathillion', isSame, q.id);
  }
  assert.equal(score(byLayout('cuboid'), '10,9,8').matchedDisplay, '8,9,10');
  assert.equal(score(byLayout('trapezium'), '3,8,6').rarity, 'miss');
  assert.equal(score(byLayout('percent'), '25,48').rarity, 'uncommon');
});

test('wrong answers say what is wrong', () => {
  for (const [layout, answer, feedback] of [
    ['percent', '7,8', '7% of 8 is 0.56, not 12.'],
    ['cuboid', '7,8,9', 'That box’s volume is 504 cm³, not 720\u00a0cm³.'],
    ['fractions', '7,8,9', '1/7 + 1/8 isn’t 1/9.'],
    ['fractions', '7,8,51', 'Use whole numbers up to 50.'],
    ['trapezium', '7,8,9', 'That trapezium’s area is 67.5 cm², not 36\u00a0cm².'],
    ['trapezium', '6,6,6', 'The top and bottom must be different lengths.'],
    ['mean', '7,8,9', 'The mean of 4, 7, 8, 9 is 7, not 8.'],
    ['mean', '3,10,15', '4 must be the smallest number.'],
    ['bracket', '7,8,9', 'When $x = 3$, that’s worth 231, not 100.'],
    ['bracket', '1,30,10', 'The number outside the bracket must be more than 1.'],
    ['recurring', '7,8,9', '7/8 isn’t 0.999…'],
    ['recurring', '1,3,33', 'Use whole numbers up to 30.'],
    ['ratio', '7,8', 'In the ratio 7 : 8, £100 splits into £46.67 and £53.33.'],
    ['ratio', '2,2', '2 : 2 can be simplified.'],
    ['lcm', '7,8', 'The lowest common multiple of 7 and 8 is 56, not 60.'],
    ['isosceles', '7,8,9', 'Those three angles don’t make a triangle.'],
    ['isosceles', '60,60,60', 'That one is equilateral.'],
    ['isosceles', '45,90,45', 'Those angles don’t match the marked sides.'],
    ['outcomes', '3,2,7', '3 coins and 2 dice have 288 outcomes, not 7.'],
    ['outcomes', '7,8,9', 'That makes more than 10,000 outcomes.'],
    ['roots', '7,8,9', '√7 × √8 isn’t 9.'],
    ['sale', '7,8', '£7 with 8% off is £6.44, not £72.'],
    ['sequence', '7,8,9', '7 + 8 is 15, so the third term can’t be 9.'],
    ['powers', '7,8,9', '7³ + 8 isn’t equal to 9².'],
    ['journey', '2,30,100', 'In that time at 100 km/h, the train travels 250 km, not 420\u00a0km.'],
    ['journey', '4,60,84', 'Use 1 to 59 minutes.'],
    ['goals', '3,3,3,3,4', 'That’s 16 matches, not 15.'],
    ['goals', '3,3,3,4,2', 'That’s a mean of 1.93 goals, not 2.']
  ]) {
    const result = score(byLayout(layout), answer);
    assert.equal(result.points, 0, answer);
    assert.equal(result.feedback, feedback);
  }
});

test('empty gaps and answers the game could not send score nothing', () => {
  for (const q of gaps) {
    for (const answer of ['', ',', '1', '1,,2', '0,0,0', '-1,2,3', '1,2,3,4', '99999,1,1', 'a,b,c', '1.5,2,3', '01,2,3']) {
      assert.equal(score(q, answer).points, 0, `${q.id}: ${answer}`);
    }
  }
});

test('answers are written out in full', () => {
  for (const [layout, answer, text] of [
    ['percent', '1,1200', '1% of 1,200'],
    ['bracket', '10,1,7', '$10(x + 7)$'],
    ['recurring', '12,27,4', '$\\frac{12}{27} = 0.\\dot{4}$'],
    ['outcomes', '1,1,12', '1 coin and 1 dice: 12'],
    ['sale', '7200,99', '£7,200 with 99% off'],
    ['mean', '8,8,12', '4, 8, 8, 12'],
    ['journey', '1,24,300', '1 h 24 min at 300 km/h'],
    ['goals', '1,7,2,1,4', '1, 7, 2, 1, 4']
  ]) assert.equal(showGaps(byLayout(layout), answer), text);
});

test('every question draws one box for each gap', () => {
  for (const q of gaps) {
    assert.equal(renderGaps(q).match(/data-action="select-gap"/g).length, q.gaps.length, q.id);
  }
});

test('the keypad fills the selected gap, with no leading zeros or long numbers', () => {
  const state = createGaps(byLayout('percent'));
  for (const key of ['0', '1', '2', 'delete', '0', '0', '0', '9', 'next', '5']) pressGapKey(state, key);
  assert.deepEqual(state, { values: ['1000', '5'], selected: 1 });
  assert.ok(isGapsFull(state));
  pressGapKey(state, 'next');
  assert.equal(state.selected, 0);
});

test('the server scores the answer it is sent', () => {
  const schedule = [{ day: 1, date: '2030-01-01', questions: gaps.slice(0, 5).map((q) => q.id) }];
  const answers = gaps.slice(0, 5).map((q, i) => ({ questionId: q.id, answer: i ? q.tiers.mathillion[0] : '7,8' }));
  const result = scoreRound({ day: 1, answers }, { now: new Date('2030-01-01T12:00:00Z'), schedule });
  assert.equal(result.score, 400);
  assert.deepEqual(result.found[0], { questionId: 'FG002', rarity: 'mathillion', answer: '8,9,10' });
});
