import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLetterConstraint } from '../js/scoring.js';
import { days, questions, score, TIERS } from './helpers.mjs';

test('question IDs are unique', () => {
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
});

const STRANDS = [
  'Number',
  'Algebra',
  'Ratio & Proportion',
  'Geometry & Measures',
  'Probability & Statistics',
  'Cross-Strand'
];

test('every question has a strand, tier, difficulty and time limit', () => {
  for (const q of questions) {
    assert.ok(STRANDS.includes(q.strand), `${q.id} has unknown strand: ${q.strand}`);
    assert.ok(['Foundation', 'Crossover', 'Higher'].includes(q.tier), `${q.id} has unknown tier: ${q.tier}`);
    assert.ok([1, 2, 3].includes(q.difficulty), `${q.id} needs a difficulty of 1, 2 or 3`);
    assert.ok(q.timeLimit > 0, `${q.id} has no time limit`);
  }
});

test('every scheduled question exists', () => {
  const ids = new Set(questions.map((q) => q.id));
  for (const day of days) {
    for (const id of day.questions) assert.ok(ids.has(id), `day ${day.day}: ${id}`);
  }
});

test('every listed answer and alias scores at its tier and obeys its letter rule', () => {
  for (const q of questions.filter((item) => item.tiers)) {
    const listed = [
      ...TIERS.flatMap((tier) => (q.tiers[tier] || []).map((answer) => [answer, tier])),
      ...Object.entries(q.aliases || {}).map(([alias, entry]) => [
        alias,
        TIERS.includes(entry) ? entry : TIERS.find((tier) => q.tiers[tier]?.includes(entry)) ?? q.aliases[entry]
      ])
    ];
    for (const [answer, tier] of listed) {
      assert.equal(score(q, answer).rarity, tier, `${q.id}: ${answer}`);
      assert.ok(validateLetterConstraint(q, answer).valid, `${q.id}: ${answer} breaks its rule`);
    }
  }
});

test('an alias that names another answer names one that exists', () => {
  for (const q of questions) {
    for (const [alias, entry] of Object.entries(q.aliases || {})) {
      if (TIERS.includes(entry)) continue;
      const isListed = TIERS.some((tier) => q.tiers[tier]?.includes(entry));
      assert.ok(isListed || TIERS.includes(q.aliases[entry]), `${q.id}: ${alias} names ${entry}`);
      assert.equal(score(q, alias).matchedDisplay.toLowerCase(), entry.toLowerCase(), `${q.id}: ${alias}`);
    }
  }
});

test('an answer and its plural count as one discovery, unless they score differently', () => {
  for (const q of questions.filter((item) => item.tiers && item.inputMode === 'text')) {
    const found = new Map();
    for (const answer of [...TIERS.flatMap((tier) => q.tiers[tier] ?? []), ...Object.keys(q.aliases ?? {})]) {
      const { rarity, matchedDisplay } = score(q, answer);
      found.set(`${rarity} ${answer.toLowerCase()}`, matchedDisplay);
    }
    for (const [key, display] of found) {
      if (found.has(`${key}s`)) assert.equal(found.get(`${key}s`), display, `${q.id}: ${key}`);
    }
  }
});

test('every number rack example hits its target', () => {
  for (const q of questions.filter((item) => item.type === 'number_rack')) {
    for (const answer of q.curated) {
      assert.notEqual(score(q, answer).rarity, 'miss', `${q.id}: ${answer}`);
    }
  }
});

test('every question with listed answers has exactly one Absolutely Obsurd answer', () => {
  for (const q of questions.filter((item) => item.tiers)) {
    assert.equal(q.tiers.mathillion?.length, 1, q.id);
  }
});

test('every question lists its topics, and every topic links at least two questions', () => {
  const uses = new Map();
  for (const q of questions) {
    assert.ok(Array.isArray(q.topics), `${q.id} needs a topics list (it can be empty)`);
    for (const topic of q.topics) uses.set(topic, (uses.get(topic) ?? 0) + 1);
  }
  for (const [topic, count] of uses) assert.ok(count > 1, `only one question uses "${topic}": check the spelling`);
});
