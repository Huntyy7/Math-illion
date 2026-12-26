import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from './helpers.mjs';
import { dealVisualGrid } from '../js/renderers.js';

const visuals = questions.filter((q) => q.type === 'visual_grid_hunt');
const LEVELS = ['common', 'uncommon', 'rare', 'epic', 'mathillion'];

test('each Math-illion answer belongs to only one question', () => {
  const owner = new Map();
  for (const q of questions.filter((q) => q.inputMode === 'text')) {
    for (const answer of q.tiers?.mathillion || []) {
      const key = answer.toLowerCase();
      assert.equal(owner.get(key), undefined, `${answer} is the Math-illion for ${owner.get(key)} and ${q.id}`);
      owner.set(key, q.id);
    }
  }
});

test('every picture grid deals 7 right tiles and one miss from each level', () => {
  const HITS = { common: 1, uncommon: 2, rare: 2, epic: 1, mathillion: 1 };
  for (const q of visuals) {
    assert.equal(new Set(q.tiles.map((t) => t.id)).size, q.tiles.length, `${q.id} has a repeated tile id`);
    const missesSeen = new Set();
    for (let i = 0; i < 300; i++) {
      const dealt = dealVisualGrid(q);
      assert.equal(new Set(dealt.map((t) => t.id)).size, 12, q.id);
      for (const level of LEVELS) {
        const hits = dealt.filter((t) => t.rarity === level);
        const misses = dealt.filter((t) => t.rarity === 'miss' && t.camoRarity === level);
        assert.equal(hits.length, HITS[level], `${q.id} ${level} hits`);
        assert.equal(misses.length, 1, `${q.id} ${level} misses`);
        missesSeen.add(misses[0].id);
      }
    }
    assert.equal(missesSeen.size, q.tiles.filter((t) => t.rarity === 'miss').length, `${q.id}: every miss can be dealt`);
  }
});
