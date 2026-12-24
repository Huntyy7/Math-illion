import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDisplayStreak,
  getStatsSummary,
  loadStats,
  recordRunComplete,
  recordRunStart
} from '../js/stats.js';
import { questions, score } from './helpers.mjs';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value))
};

const play = (day, points, options = {}) => {
  const { attemptNumber } = recordRunStart({ day, date: `2027-01-0${day}` });
  return recordRunComplete({
    day,
    date: `2027-01-0${day}`,
    score: points,
    attemptNumber,
    isToday: true,
    ...options
  });
};

test.beforeEach(() => store.clear());

test('first score is kept while best score improves', () => {
  play(1, 100);
  const { dayRecord, isNewBest } = play(1, 250);
  assert.equal(dayRecord.firstScore, 100);
  assert.equal(dayRecord.bestScore, 250);
  assert.equal(dayRecord.attempts, 2);
  assert.ok(isNewBest);
});

test('streak grows on consecutive days and restarts after a gap', () => {
  play(1, 10);
  play(2, 10);
  assert.equal(loadStats().currentStreak, 2);
  assert.equal(getDisplayStreak(loadStats(), 4), 0);
  play(4, 10);
  assert.equal(loadStats().currentStreak, 1);
  assert.equal(loadStats().bestStreak, 2);
});

test('archive runs do not affect the streak', () => {
  play(1, 10, { isToday: false });
  assert.equal(loadStats().currentStreak, 0);
});

test('visual grid results are grouped under their own strand', () => {
  const question = questions.find((q) => q.id === 'VGH001');
  const tile = question.tiles.find((t) => t.rarity === 'epic');
  play(1, 85, { history: [{ question, result: score(question, tile), timeTakenSec: 9 }] });
  const { byStrand } = getStatsSummary();
  assert.deepEqual(byStrand.map((row) => row.key), ['Geometry & Measures']);
  assert.equal(byStrand[0].all.totalPoints, 85);
});
