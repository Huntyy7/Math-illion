import test from 'node:test';
import assert from 'node:assert/strict';
import { findFractionStart, serializeCalcList } from '../js/keypad.js';
import { scoreById } from './helpers.mjs';

const toks = (...vals) => vals.map((val) => ({ type: 'tok', val }));
const frac = (num, den) => ({ type: 'frac', num: toks(...num), den: toks(...den) });
const sq = { type: 'pow', body: toks('2') };

test('fractions keep their on-screen meaning', () => {
  const cases = [
    [[frac(['1'], ['2'])], '1/2'],
    [[frac(['1'], ['2']), ...toks('x')], '(1/2)x'],
    [[frac(['1', '6'], ['2']), sq], '(16/2)^2'],
    [[...toks('8', '÷'), frac(['1'], ['2'])], '8÷(1/2)'],
    [[...toks('x', '+'), frac(['1'], ['2']), ...toks('=')], 'x+1/2='],
    [[frac(['x', '+', '1'], ['2'])], '((x+1)/(2))']
  ];
  for (const [list, expected] of cases) assert.equal(serializeCalcList(list), expected);
});

test('a digit after a power stays out of the exponent', () => {
  assert.equal(serializeCalcList([...toks('x'), sq, ...toks('3')]), 'x^(2)3');
});

test('fraction key lifts the whole preceding term', () => {
  const start = (...vals) => findFractionStart(toks(...vals), vals.length);
  assert.equal(start('(', 'x', '+', '1', ')'), 0);
  assert.equal(start('2', '+', 'sin(', '3', '0', ')'), 2);
  assert.equal(start('5', '+', '3', 'x'), 2);
  assert.equal(start('(', '3'), 1);
  assert.equal(start('1', ')'), 2);
});

test('correct fraction answers are accepted', () => {
  const halfX = serializeCalcList([frac(['1'], ['2']), ...toks('x', '=', '2', '.', '5')]);
  assert.notEqual(scoreById('DE001', halfX), 'miss');
  assert.notEqual(scoreById('DE002', serializeCalcList([frac(['1', '6'], ['2']), sq])), 'miss');
});

test('a multiplied power keeps its brackets, so 2^(2x) is not read as 2² × x', () => {
  const power = (body) => serializeCalcList([...toks('2'), { type: 'pow', body: toks(body) }]);
  assert.equal(power('2x'), '2^(2x)');
  assert.equal(power('x'), '2^x');
  assert.equal(power('10'), '2^10');
});
