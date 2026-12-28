import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score, scoreById, TIERS } from './helpers.mjs';

const byId = (id) => questions.find((q) => q.id === id);
const suggest = (id, answer) => score(byId(id), answer).suggestion;
const textQuestions = questions.filter((q) => q.inputMode === 'text' && q.tiers);
const allAnswers = textQuestions.flatMap((q) => [
  ...TIERS.flatMap((tier) => q.tiers[tier] || []),
  ...Object.keys(q.aliases || {})
]);

test('"Did you mean" catches obvious spelling mistakes', () => {
  assert.equal(suggest('CR001', 'rombus'), 'Rhombus');
  assert.equal(suggest('CR001', 'paralelogram'), 'Parallelogram');
  assert.equal(suggest('CR001', 'circels'), 'Circle');
  assert.equal(suggest('CR010', 'pythagorus'), 'Pythagoras');
  assert.equal(suggest('CR018', 'hypotnuse'), 'Hypotenuse');
  assert.equal(suggest('CR019', 'coprim'), 'Coprime');
});

test('"Did you mean" gives nothing away', () => {
  assert.equal(suggest('V001', 'factors'), null);
  assert.equal(suggest('V001', 'vector'), null);
  assert.equal(suggest('V001', 'regular decagon'), null);
  assert.equal(suggest('CR011', 'radius'), null);
  assert.equal(suggest('CR010', 'ruler'), null);
  assert.equal(suggest('CR001', 'fractazz'), null);
});

test('a correctly spelled answer to one question is never called a typo in another', () => {
  for (const q of textQuestions) {
    for (const answer of new Set(allAnswers)) {
      const { suggestion } = score(q, answer);
      assert.equal(
        suggestion,
        null,
        `${q.id}: "${answer}" suggests "${suggestion}" (add the word to js/realWords.js)`
      );
    }
  }
});

test('plurals, spacing and a leading "a" or "the" score the same', () => {
  assert.equal(scoreById('CR001', 'squares'), 'common');
  assert.equal(scoreById('CR001', 'a square'), 'common');
  assert.equal(scoreById('CR001', 'equilateraltriangle'), 'rare');
  assert.equal(scoreById('CR005', 'octahedra'), 'epic');
  assert.equal(scoreById('CR002', 'bar charts'), 'common');
  assert.equal(scoreById('CR018', 'lines of symmetry'), 'rare');
  assert.equal(scoreById('CR013', 'angles of elevation'), 'epic');
});

test('looser matching still respects letter rules and "be more specific"', () => {
  assert.equal(scoreById('LC014', 'fractions'), 'miss');
  assert.equal(scoreById('LC016', 'mid point'), 'miss');
  assert.equal(scoreById('LR007', 'nets'), 'miss');
  assert.equal(score(byId('V001'), 'a triangle').ambiguous, true);
});

test('answers missing from the banks are now accepted', () => {
  const added = {
    CR001: ['crescent', 'heart', 'tridecagon'],
    CR010: ['Riemann', 'David Hilbert', 'Emmy Noether', 'Cantor', 'Galois', 'Mirzakhani'],
    CR011: ['square centimetre', 'metres per second'],
    CR019: ['add', 'multiply', 'prime number', 'fraction', 'decimal'],
    CR020: ['leone', 'CFA franc', 'Caribbean guilder'],
    LC009: ['y-axis'],
    LR002: ['addition'],
    LR007: ['integration'],
    LR008: ['operation'],
    V001: ['half circle', 'regular enneagon']
  };
  for (const [id, answers] of Object.entries(added)) {
    for (const answer of answers) assert.notEqual(scoreById(id, answer), 'miss', `${id}: ${answer}`);
  }
});

test('answers that do not fit their question are refused', () => {
  for (const answer of ['cumulative frequency curve', 'ogive', 'bar chart', 'histogram']) {
    assert.equal(scoreById('CR016', answer), 'miss', answer);
  }
  for (const answer of ['frustum', 'polyhedron', 'annulus']) {
    assert.equal(scoreById('CR018', answer), 'miss', answer);
  }
  assert.equal(scoreById('CR020', 'Bulgarian lev'), 'miss');
  assert.equal(scoreById('CR016', 'hyperbola'), 'epic');
  assert.equal(scoreById('CR016', 'inverse proportion'), 'mathillion');
});

test('CR016 (graphs and curves) shares no answers with CR002 (data diagrams)', () => {
  const diagrams = byId('CR002');
  const all = [...TIERS.flatMap((t) => diagrams.tiers[t]), ...Object.keys(diagrams.aliases)];
  // "Circle graph" is a pie chart in CR002 and the graph of a circle in CR016
  for (const answer of all.filter((a) => a !== 'Circle graph')) {
    assert.equal(scoreById('CR016', answer), 'miss', answer);
  }
});

test('compound units can be typed in several ways, but must be right', () => {
  for (const answer of ['g/cm³', 'g/cm3', 'g/cm^3', 'gcm⁻³', 'G / CM3']) {
    assert.equal(scoreById('CR029', answer), 'uncommon', answer);
  }
  for (const answer of ['m/s', 'M/S', 'ms⁻¹', 'ms-1', 'ms^-1', 'kph', 'kmph']) {
    assert.equal(scoreById('CR029', answer), 'common', answer);
  }
  for (const answer of ['ms', 'ms1', 'kgm3', 'm/s3', 'metres per second']) {
    assert.equal(scoreById('CR029', answer), 'miss', answer);
    assert.equal(suggest('CR029', answer), null, answer);
  }
});

test('the newer letter rules explain what went wrong', () => {
  const feedback = (id, answer) => score(byId(id), answer).feedback;
  assert.match(feedback('LC021', 'circle'), /between FACTOR and GRAPH/);
  assert.match(feedback('LC021', 'function machine'), /single word/);
  assert.match(feedback('LC022', 'square'), /between SAMPLE and SQUARE/);
  assert.match(feedback('LC023', 'circle'), /start and end with the same letter/);
  assert.match(feedback('LC026', 'cube'), /same letter three or more times/);
});
