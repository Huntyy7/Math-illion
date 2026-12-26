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

test('every picture grid has one right tile and enough look-alike misses at each level', () => {
  for (const q of visuals) {
    assert.equal(new Set(q.tiles.map((t) => t.id)).size, q.tiles.length, `${q.id} has a repeated tile id`);
    for (let i = 0; i < 300; i++) {
      const dealt = dealVisualGrid(q);
      assert.equal(new Set(dealt.map((t) => t.id)).size, 12, q.id);
      for (const level of LEVELS) {
        const hits = dealt.filter((t) => t.rarity === level);
        const misses = dealt.filter((t) => t.rarity === 'miss' && t.camoRarity === level);
        assert.equal(hits.length, 1, `${q.id} ${level} hits`);
        assert.equal(misses.length, level === 'epic' || level === 'mathillion' ? 2 : 1, `${q.id} ${level} misses`);
        for (const miss of misses) {
          assert.equal(miss.camoFamily, hits[0].camoFamily, `${q.id}: ${miss.id} should look like ${hits[0].id}`);
        }
      }
    }
  }
});
