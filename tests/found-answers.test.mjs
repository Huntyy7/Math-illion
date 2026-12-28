import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyServerStats, loadGuestStats, loadStats, openAccount, recordFoundAnswer, replaceStats,
  updateFoundAnswers
} from '../js/stats.js';
import { SWEEP_FOUND } from '../js/scoring.js';
import { config, questions, score } from './helpers.mjs';

const createStore = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key)
  };
};
const save = (foundAnswers) =>
  localStorage.setItem('mathillion_stats_v3', JSON.stringify({ version: 4, season: 1, days: {}, foundAnswers }));
const update = () => updateFoundAnswers(questions, config.rarityMeta);

// Googol is Epic now, so these are answers found before its rarity changed
const OLD = { LC020: { mathillion: ['Googol'], common: ['Circle'] } };
const NEW = { LC020: { epic: ['Googol'], common: ['Circle'] } };
const copy = (value) => structuredClone(value);

test.beforeEach(() => {
  globalThis.localStorage = createStore();
  globalThis.sessionStorage = createStore();
});

test('an answer moves to its new rarity, and finding it again is not new', () => {
  save(OLD);
  update();
  assert.deepEqual(loadStats().foundAnswers, NEW);
  const { isNewDiscovery } = recordFoundAnswer({ questionId: 'LC020', rarity: 'epic', answerDisplay: 'Googol' });
  assert.equal(isNewDiscovery, false);
});

test('an answer saved under two rarities is listed once', () => {
  save({ LC020: { mathillion: ['Googol'], epic: ['Googol'] } });
  update();
  assert.deepEqual(loadStats().foundAnswers, { LC020: { epic: ['Googol'] } });
});

test('other names and spellings of one answer count once', () => {
  save({
    CR002: { epic: ['Cumulative frequency curve', 'Cumulative frequency graph', 'Ogive'], common: ['Bar graph'] },
    LC008: { common: ['Mode', 'Modes'] },
    CR020: { common: ['Pound', 'Sterling', 'Egyptian pound'] }
  });
  update();
  assert.deepEqual(loadStats().foundAnswers, {
    CR002: { epic: ['Cumulative frequency graph'], common: ['Bar chart'] },
    LC008: { common: ['Mode'] },
    CR020: { common: ['Pound', 'Egyptian pound'] }
  });
});

test('a regular shape is a separate discovery', () => {
  const found = { CR001: { uncommon: ['Pentagon', 'Regular pentagon'] } };
  save(found);
  update();
  assert.deepEqual(loadStats().foundAnswers, found);
});

test('removed answers, removed questions and Clean Sweep stay as they were', () => {
  const found = {
    LC020: { rare: ['Not an answer now'] }, OLD001: { epic: ['Something'] }, CS001: { rare: [SWEEP_FOUND] }
  };
  save(found);
  update();
  assert.deepEqual(loadStats().foundAnswers, found);
});

test('backups and account stats are updated too, and guest stats behind an account', () => {
  save(OLD);
  openAccount({ username: 'Test-Name-1', token: 't', staySignedIn: false, season: 1 });
  update();
  assert.deepEqual(loadGuestStats().foundAnswers, NEW);
  applyServerStats({ username: 'Test-Name-1', season: 1, days: {}, foundAnswers: copy(OLD) });
  assert.deepEqual(loadStats().foundAnswers, NEW);
  replaceStats({ ...loadStats(), foundAnswers: copy(OLD) });
  assert.deepEqual(loadStats().foundAnswers, NEW);
});

test('answers whose rarity has not changed never move', () => {
  const found = {};
  const add = (question, input, text = input) => {
    const result = score(question, input);
    if (!result.points) return false;
    const list = ((found[question.id] ??= {})[result.rarity] ??= []);
    const value = result.matchedId || result.matchedDisplay || text;
    if (!list.includes(value)) list.push(value);
    return true;
  };
  for (const question of questions) {
    if (question.type === 'clean_sweep') continue;
    for (const tile of question.tiles ?? []) add(question, tile);
    for (const list of Object.values(question.answers ?? question.tiers ?? {})) {
      for (const answer of Array.isArray(list) ? list : []) {
        add(question, String(answer?.display ?? answer?.text ?? answer?.value ?? answer));
      }
    }
  }
  for (const [id, answer] of [
    ['DE001', 'sin(6x)=0.5'], ['DE002', '4!×2+16'], ['DE002', '2^(3!)'], ['DE003', '6÷√(2)'],
    ['DE004', '(4x+12)/(2)'], ['DE005', '2^x+log(100)'], ['DE010', '(sin(30))/(3cos(60))'],
    ['NR001', '4×9'], ['NR001', '−(−(3×(7+5)))'], ['NR001', '3^2×(9+11)÷5'], ['NR008', '3÷6']
  ]) {
    assert.ok(add(questions.find((q) => q.id === id), answer), `${id}: ${answer}`);
  }
  const types = new Set(questions.filter((q) => found[q.id]).map((q) => q.type));
  assert.equal(types.size, new Set(questions.map((q) => q.type)).size - 1, 'every type but Clean Sweep');

  save(found);
  update();
  const sort = (all) =>
    Object.entries(all).flatMap(([id, tiers]) =>
      Object.entries(tiers).flatMap(([tier, list]) => list.map((answer) => `${id} ${tier} ${answer}`))).sort();
  assert.deepEqual(sort(loadStats().foundAnswers), sort(found));
});
