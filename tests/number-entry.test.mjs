import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score, scoreById } from './helpers.mjs';

test('ordinary ways of typing a number are accepted', () => {
  for (const typed of ['127', ' 127 ', '+127', '0127', '127.', '127.0']) {
    assert.equal(scoreById('NG001', typed), 'mathillion', typed);
  }
  for (const typed of ['2000', '2,000', '2 000']) {
    assert.equal(scoreById('LC003', typed), 'rare', typed);
  }
  assert.equal(scoreById('LC011', '1,000,000'), 'epic');
  assert.notEqual(scoreById('NG007', '60°'), 'miss');
});

test('misplaced dots, commas and signs do not turn into another number', () => {
  for (const typed of ['.127', '1.2.7', '12.7.', '1,2,7', '1 2 7', '--127', '127-', '-127', "12'7"]) {
    assert.equal(scoreById('NG001', typed), 'miss', typed);
  }
  assert.equal(scoreById('NG001', '2, 3'), 'miss');
  assert.equal(scoreById('LC011', '4.07.'), 'miss');
});

test('unsimplified fractions are told to simplify', () => {
  for (const [id, typed] of [['V003', '26/42'], ['V003', '(10)/(16)'], ['V006', '26/32']]) {
    const result = score(questions.find((q) => q.id === id), typed);
    assert.equal(result.rarity, 'miss');
    assert.match(result.feedback, /simplify/, `${id}: ${typed}`);
  }
  assert.equal(scoreById('V003', '13/21'), 'mathillion');
});
