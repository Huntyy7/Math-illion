import test from 'node:test';
import assert from 'node:assert/strict';
import { countSweep, isSweepTileRight, SWEEP_FOUND } from '../js/scoring.js';
import { dealSweep } from '../js/cleanSweep.js';
import { DEFAULT_DISCOVERY_FILTERS, renderDiscoveryResults } from '../js/renderers.js';
import { normalizeImportedStats } from '../js/stats.js';
import { scoreRound } from '../server/rounds.js';
import { questions, score } from './helpers.mjs';

const sweeps = questions.filter((q) => q.type === 'clean_sweep');
const primes = sweeps.find((q) => q.id === 'CS001');
const answer = (...numbers) => JSON.stringify(numbers.map((n) => `$${n}$`));

test('every play deals 12 different tiles with 6 right, and none from the play before', () => {
  assert.ok(sweeps.length >= 15);
  for (const q of sweeps) {
    assert.equal(new Set(q.tiles.map((tile) => tile.html)).size, q.tiles.length, `${q.id} has a repeated tile`);
    let last = new Set();
    for (let i = 0; i < 40; i++) {
      const board = dealSweep(q);
      assert.equal(new Set(board).size, 12, q.id);
      assert.equal(board.filter(isSweepTileRight).length, 6, q.id);
      assert.ok(!board.some((tile) => last.has(tile)), `${q.id} repeated a tile straight away`);
      last = new Set(board);
    }
  }
});

test('the rarity depends on how many right tiles are found, and one wrong tile scores 0', () => {
  const right = [2, 3, 5, 7, 11, 13];
  const points = right.map((_, i) => score(primes, answer(...right.slice(0, i + 1))).points);
  assert.deepEqual(points, [10, 30, 30, 60, 85, 100]);

  const miss = score(primes, answer(2, 3, 5, 7, 11, 51));
  assert.equal(miss.points, 0);
  assert.equal(miss.feedback, '1 of your 6 tiles was wrong.');
  assert.equal(score(primes, answer(4)).feedback, 'Your tile was wrong.');
  assert.equal(score(primes, answer(2, 3, 5)).feedback, 'No mistakes. There were 3 more to find.');
});

test('answers the game could never send score 0', () => {
  for (const bad of ['', 'hello', '{}', 'null', '5', answer(2, 2), answer(2, 3, 5, 7, 11, 13, 17), answer(9999)]) {
    assert.equal(score(primes, bad).points, 0, bad);
  }
  assert.deepEqual(countSweep(primes, answer(2, 4)), { picked: 2, wrong: 1 });
});

// Works out the answers separately, so a tile at the wrong level is caught
const RULES = {
  CS001: (n) => n > 1 && Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0).length === 2,
  CS012: (n) => n > 0 && (n + 3) % 7 === 0
};
for (const [id, isRight] of Object.entries(RULES)) {
  test(`${id}'s tiles are all marked correctly`, () => {
    for (const tile of sweeps.find((q) => q.id === id).tiles) {
      const n = Number(tile.html.replaceAll('$', ''));
      assert.ok(Number.isFinite(n), tile.html);
      assert.equal(isSweepTileRight(tile), isRight(n), tile.html);
    }
  });
}

test('the server scores the longest possible answers, and never saves the tiles', () => {
  for (const q of sweeps) {
    const longest = q.tiles.filter(isSweepTileRight).map((t) => t.html).sort((a, b) => b.length - a.length).slice(0, 6);
    const schedule = [{ day: 1, date: '2026-01-01', questions: [q.id] }];
    const round = { day: 1, answers: [{ questionId: q.id, answer: JSON.stringify(longest), timeTakenSec: 40 }] };
    const result = scoreRound(round, { schedule });
    assert.equal(result.score, 100, q.id);
    assert.deepEqual(result.found, [{ questionId: q.id, rarity: 'mathillion', answer: SWEEP_FOUND }]);
  }
});

test('Discoveries keeps the best rarity reached, and ticks off the ones below it', () => {
  const stats = normalizeImportedStats({
    version: 4, days: {}, foundAnswers: { CS001: { common: [SWEEP_FOUND], rare: [SWEEP_FOUND] } }
  });
  assert.deepEqual(stats.foundAnswers.CS001, { rare: [SWEEP_FOUND] });

  const show = (rarity) => renderDiscoveryResults({
    stats, days: [], questionMap: new Map([[primes.id, primes]]), filters: { ...DEFAULT_DISCOVERY_FILTERS, rarity }
  });
  assert.equal(show('').match(/✓/g).length, 3);
  assert.match(show('missing:common'), /No questions match/);
  assert.match(show('missing:epic'), /Tap the prime numbers/);
  assert.match(show('found:uncommon'), /Tap the prime numbers/);
});
