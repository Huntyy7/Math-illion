import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, getRulesMet, readChecklist, renderChecklist, renderChecklistPad, showChecklist } from '../js/checklist.js';
import { createGaps, isGapsFull, pressGapKey } from '../js/fillGaps.js';
import { getLeadInSeconds, renderQuestion } from '../js/renderers.js';
import { scoreRound } from '../server/rounds.js';
import { config, questions, score } from './helpers.mjs';

const checklists = questions.filter((q) => q.type === 'checklist');
const byLayout = (layout) => checklists.find((q) => q.layout === layout);
const best = (q) => q.tiers.mathillion[0];

const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
/** Every set of numbers between the limits. With one pair of limits, sets are in size order. */
const inOrder = (length, from, to) =>
  length ? inOrder(length - 1, from, to).flatMap((a) => range(a.at(-1) ?? from, to).map((n) => [...a, n])) : [[]];
const inAnyOrder = (...limits) =>
  limits.reduce((sets, [from, to]) => sets.flatMap((a) => range(from, to).map((n) => [...a, n])), [[]]);

// For each question, the answers to try and every one that should match all five rules.
// The lists were found separately, by the program that was used to design the questions
const FULL = {
  fiveNumbers: [() => inOrder(5, 1, 20), '1,2,4,8,16 1,2,4,10,16 1,2,4,12,16 1,2,4,14,16 1,2,4,16,16'],
  sequence: [() => inAnyOrder([1, 30], [1, 200]), '1,41 3,27 3,33 3,37 5,17'],
  counters: [() => inAnyOrder([1, 60], [1, 60]), '8,2 9,3 12,4 15,6'],
  triangle: [() => inOrder(2, 1, 178).map(([a, b]) => [a, b, 180 - a - b]).filter(([, b, c]) => c >= b), '35,60,85 45,60,75 55,60,65'],
  ratio: [() => inAnyOrder([1, 120], [1, 120]), '81,50 99,50 99,70'],
  dice: [() => inOrder(6, 1, 12), '1,2,3,6,8,9 1,3,4,5,6,8 1,3,4,5,6,10 1,3,4,6,7,8'],
  standardForm: [() => inAnyOrder([100, 2000], [1, 9]).map(([a, p]) => [a / 100, p]), '8.28,4 8.46,4 8.64,4 8.82,4'],
  upThenDown: [() => inAnyOrder([1, 100], [1, 100]), '25,20 35,25 55,35'],
  // The middle numbers can't be big, or the median would be too
  fourNumbers: [() => inOrder(3, 1, 12).map((a) => [...a, 132 - a[0] - a[1] - a[2]]), '1,1,2,128 1,2,4,125 1,2,8,121 1,3,8,120'],
  quadratic: [() => inAnyOrder([1, 40], [1, 300]), '13,30 15,44 19,78'],
  cylinder: [() => inAnyOrder([1, 40], [1, 60]), '2,15 3,6 3,8'],
  twoNumbers: [() => inOrder(2, 190, 310).filter(([a, b]) => a !== b), '220,284 232,236 244,260 268,272'],
  primeFactors: [() => inAnyOrder([1, 9], [1, 9], [1, 9]), '1,2,3 3,2,1 3,4,1 5,2,1'],
  rightTriangle: [() => inOrder(2, 1, 60), '15,20 16,30 18,24 20,21'],
  cuboid: [() => inOrder(3, 1, 40), '2,3,18 2,4,15 2,5,12 3,4,12'],
  gears: [() => inAnyOrder([1, 110], [1, 110]), '52,15 60,17 68,19 76,21'],
  // There’s no end to the answers here, so these are the box plots that start from 10 or 11 or 12
  boxPlot: [
    () => inAnyOrder([10, 12], [9, 27], [9, 37], [18, 37]).flatMap((a) => [-1, 0, 1].map((n) => [...a, 3 * a[0] + n])),
    range(10, 12).flatMap((low) => range(Math.max(low, 12), 3 * low - 10).flatMap((lq) =>
      range(lq + 6, lq + 10).map((median) => [low, lq, median, lq + 10, 3 * low].join(','))))
      .filter((a) => !a.startsWith('10,')).join(' ')
  ]
};

test('exactly the right answers match all five rules', () => {
  assert.equal(checklists.length, 17);
  for (const q of checklists) {
    const [all, expected] = FULL[q.layout];
    const full = all().map((a) => a.join(',')).filter((answer) => getRulesMet(q, answer)?.every(Boolean));
    assert.deepEqual(full.sort(), expected.split(' ').sort(), q.id);
    for (const answer of full) assert.equal(score(q, answer).points, answer === best(q) ? 100 : 85, `${q.id}: ${answer}`);
  }
});

test('every question has five rules, 60 seconds to answer and 10 seconds to read', () => {
  for (const q of checklists) {
    assert.equal(LAYOUTS[q.layout].rules.length, 5, q.id);
    assert.equal(q.timeLimit, 60, q.id);
    assert.equal(getLeadInSeconds(q), 10, q.id);
  }
  for (const q of questions.filter(({ type }) => type !== 'checklist')) assert.equal(getLeadInSeconds(q), 5, q.id);
});

test('each match scores more, and matching nothing can be tried again', () => {
  for (const [layout, answer, points, feedback] of [
    ['fiveNumbers', '1,1,1,1,1', 0, 'That doesn’t match any of the rules.'],
    ['fiveNumbers', '1,1,1,1,2', 10, 'You matched 1 of the 5 rules.'],
    ['fiveNumbers', '1,1,2,15,16', 30, 'You matched 3 of the 5 rules.'],
    ['ratio', '90,75', 10, 'You matched 2 of the 5 rules.'],
    ['ratio', '90,70', 30, 'You matched 3 of the 5 rules.'],
    ['ratio', '99,80', 60, 'You matched 4 of the 5 rules.'],
    ['ratio', '99,50', 85, 'You matched all 5 rules!'],
    ['ratio', '99,70', 100, 'You matched all 5 rules!']
  ]) {
    const result = score(byLayout(layout), answer);
    assert.deepEqual([result.points, result.feedback], [points, feedback], `${layout}: ${answer}`);
  }
});

test('answers that aren’t allowed say why', () => {
  for (const [layout, answer, feedback] of [
    ['triangle', '60,60,70', 'Those angles don’t make a triangle.'],
    ['upThenDown', '120,20', 'Use percentages up to 100.'],
    ['twoNumbers', '220,220', 'Your two numbers must be different.'],
    ['primeFactors', '12,2,1', 'Use powers from 1 to 9.'],
    ['standardForm', '8.64,4.5', 'The power must be a whole number.'],
    ['standardForm', '8.64,99', 'Use a power up to 20.'],
    ['boxPlot', '12,13,20,19,36', 'Your numbers can’t go down from left to right.']
  ]) {
    const result = score(byLayout(layout), answer);
    assert.deepEqual([result.points, result.feedback], [0, feedback]);
    assert.equal(getRulesMet(byLayout(layout), answer), null);
  }
});

test('order only matters where it changes the answer', () => {
  for (const q of checklists) {
    const swapped = best(q).split(',').reverse().join(',');
    assert.equal(score(q, swapped).rarity === 'mathillion', Boolean(LAYOUTS[q.layout].anyOrder), q.id);
  }
  assert.equal(score(byLayout('dice'), '8,6,5,4,3,1').matchedDisplay, '1,3,4,5,6,8');
});

test('empty boxes and answers the game could not send score nothing', () => {
  for (const q of checklists) {
    for (const answer of ['', ',', '1', '1,,2', '0,0,0', '-1,2,3', '99999,1,1', 'a,b', '01,2', '1.555,2', '1.,2', '1e3,2']) {
      assert.equal(readChecklist(q, answer), null, `${q.id}: ${answer}`);
      assert.equal(score(q, answer).points, 0);
    }
  }
  assert.equal(readChecklist(byLayout('ratio'), '1.5,2'), null);
});

test('answers are written out in full', () => {
  for (const [layout, answer, text] of [
    ['fiveNumbers', '16,8,4,2,1', '1, 2, 4, 8, 16'],
    ['sequence', '1,41', '$n^2 + n + 41$'],
    ['quadratic', '13,30', '$x^2 + 13x + 30$'],
    ['standardForm', '8.60,4', '$8.6 \\times 10^{4}$'],
    ['primeFactors', '5,2,1', '$2^{5} \\times 3^{2} \\times 5^{1}$'],
    ['counters', '15,6', '15 red, 6 blue'],
    ['upThenDown', '25,20', 'Up 25%, down 20%']
  ]) assert.equal(showChecklist(byLayout(layout), answer), text);
});

test('the rules and boxes are in view during the countdown, and only the keypad is covered', () => {
  for (const q of checklists) {
    const html = renderQuestion({ dayNumber: 1, question: q, index: 0, total: 5, rarityMeta: config.rarityMeta });
    const [open, covered] = html.split('id="leadin-stage"');
    assert.equal(open.match(/class="rule-box"/g).length, 5, q.id);
    assert.equal(open.match(/data-action="select-gap"/g).length, q.gaps.length, q.id);
    assert.ok(covered.includes('id="gap-pad"') && covered.includes('10 second countdown'), q.id);
    assert.ok(!renderChecklist(q, String).includes('gap-key'));
  }
});

test('only standard form has a decimal point, and a number can’t end with one', () => {
  for (const q of checklists) {
    assert.equal(renderChecklistPad(q).includes('data-key="."'), q.layout === 'standardForm', q.id);
  }
  const state = createGaps(byLayout('standardForm'));
  for (const key of ['.', '8', '.', '.', 'next', '4']) pressGapKey(state, key);
  assert.deepEqual(state.values, ['8.', '4']);
  assert.equal(isGapsFull(state), false);
  for (const key of ['next', '6', '4', '5']) pressGapKey(state, key);
  assert.deepEqual(state.values, ['8.64', '4']);
  assert.ok(isGapsFull(state));
});

test('the server scores the answer it is sent', () => {
  const five = checklists.slice(0, 5);
  const schedule = [{ day: 1, date: '2030-01-01', questions: five.map((q) => q.id) }];
  const answers = five.map((q) => ({ questionId: q.id, answer: best(q) }));
  answers[4].answer = '90,70';
  const result = scoreRound({ day: 1, answers }, { now: new Date('2030-01-01T12:00:00Z'), schedule });
  assert.equal(result.score, 430);
  assert.deepEqual(result.found[2], { questionId: 'CL003', rarity: 'mathillion', answer: '15,6' });
});
