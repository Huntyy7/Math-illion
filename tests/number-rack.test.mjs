import test from 'node:test';
import assert from 'node:assert/strict';
import { evalNumberRackPreview } from '../js/scoring.js';
import { questions, scoreById } from './helpers.mjs';

const check = (cases) => {
  for (const [id, answer, tier] of cases) assert.equal(scoreById(id, answer), tier, answer);
};

test('minus signs that change nothing do not count as subtraction', () => {
  check([
    ['NR001', '4×9', 'common'],
    ['NR001', '−(−(4×9))', 'common'],
    ['NR001', '−4×−9', 'common'],
    ['NR001', '11+9+3−(−13)', 'common'],
    ['NR001', '3×(7+5)', 'uncommon'],
    ['NR001', '−(−(3×(7+5)))', 'uncommon'],
    ['NR001', '3^2×(9+11)÷5', 'epic'],
    ['NR001', '−(−(3^2×(9+11)÷5))', 'epic'],
    ['NR008', '3÷6', 'common'],
    ['NR008', '−(−(3÷6))', 'common']
  ]);
});

test('real subtraction still counts', () => {
  check([
    ['NR001', '7^2−13', 'rare'],
    ['NR001', '−13+7^2', 'rare'],
    ['NR001', '(3^2+11)÷5×(13−4)', 'mathillion']
  ]);
});

test('the live preview counts the same operations as the scorer', () => {
  const question = questions.find((q) => q.id === 'NR001');
  const ops = (answer) => evalNumberRackPreview(question, answer).activeOps;
  assert.deepEqual(ops('−(−(4×9))'), ['×']);
  assert.deepEqual(ops('−(−11−9−3−13)'), ['+']);
  assert.deepEqual(ops('7^2−13'), ['−', '^']);
});

test('tiles cannot be reused or invented', () => {
  check([
    ['NR001', '4×9+7−7', 'miss'],
    ['NR001', '6×6', 'miss'],
    ['NR001', '36', 'miss'],
    ['NR001', '4×9+0', 'miss'],
    ['NR001', '4(9)', 'miss'],
    ['NR001', '4÷(5−2−3)', 'miss']
  ]);
});
