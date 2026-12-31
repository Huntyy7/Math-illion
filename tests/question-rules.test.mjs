import test from 'node:test';
import assert from 'node:assert/strict';
import { questions } from './helpers.mjs';
import { dealTextGrid, dealVisualGrid } from '../js/renderers.js';

const LEVELS = ['common', 'uncommon', 'rare', 'epic', 'mathillion'];

test('each Absolutely Obsurd answer belongs to only one question', () => {
  const owner = new Map();
  for (const q of questions.filter((q) => q.inputMode === 'text')) {
    for (const answer of q.tiers?.mathillion || []) {
      const key = answer.toLowerCase();
      assert.equal(owner.get(key), undefined, `${answer} is the top answer for ${owner.get(key)} and ${q.id}`);
      owner.set(key, q.id);
    }
  }
});

const count = (tiles, keep) =>
  Object.fromEntries(LEVELS.map((level) => [level, tiles.filter((t) => keep(t) === level).length]));

function checkDeals(type, deal, size, hits, misses) {
  for (const q of questions.filter((q) => q.type === type)) {
    const key = (t) => t.id || t.html;
    assert.equal(new Set(q.tiles.map(key)).size, q.tiles.length, `${q.id} has a repeated tile`);
    const dealtEver = new Set();
    for (let i = 0; i < 300; i++) {
      const board = deal(q);
      assert.equal(new Set(board.map(key)).size, size, q.id);
      assert.deepEqual(count(board, (t) => t.rarity), hits, `${q.id} right tiles`);
      assert.deepEqual(count(board, (t) => t.rarity === 'miss' && t.camoRarity), misses, `${q.id} misses`);
      board.forEach((t) => dealtEver.add(key(t)));
    }
    assert.equal(dealtEver.size, q.tiles.length, `${q.id}: every tile can be dealt`);
  }
}

test('picture grids deal 6 right tiles and 6 misses at set levels', () => {
  checkDeals('visual_grid_hunt', dealVisualGrid, 12,
    { common: 1, uncommon: 2, rare: 1, epic: 1, mathillion: 1 },
    { common: 1, uncommon: 1, rare: 1, epic: 1, mathillion: 2 });
});

test('text grids deal 8 right tiles and 8 misses at set levels', () => {
  checkDeals('grid_hunt', dealTextGrid, 16,
    { common: 2, uncommon: 2, rare: 2, epic: 1, mathillion: 1 },
    { common: 1, uncommon: 1, rare: 2, epic: 2, mathillion: 2 });
});

test('number questions from batch 3 list every right answer and no wrong ones', () => {
  const upTo = (max, rule) => Array.from({ length: max }, (_, i) => i + 1).filter(rule);
  const coins = [1, 2, 5, 10, 20, 50, 100, 200];
  const amounts = new Set(coins.flatMap((a) => coins.flatMap((b) => coins.map((c) => a + b + c))));
  const rules = {
    NG022: upTo(999, (n) => Math.round(Math.sqrt(n)) === 13),
    NG023: upTo(1000, (n) => Number.isInteger(1e9 / n)),
    NG024: upTo(600, (n) => amounts.has(n)),
    NG025: upTo(199, (n) => !Number.isInteger(Math.sqrt(n)) &&
      upTo(14, (k) => k > 1 && n % (k * k) === 0).length > 0),
    NG026: upTo(99, (n) => n >= 9 && n % 3 === 0)
  };
  for (const [id, expected] of Object.entries(rules)) {
    const listed = LEVELS.flatMap((level) => questions.find((q) => q.id === id).tiers[level]).map(Number);
    assert.deepEqual(listed.sort((a, b) => a - b), expected, id);
  }
});

test('V023 accepts every answer over 40 in the times tables, and nothing else', () => {
  const v023 = questions.find((q) => q.id === 'V023');
  const products = new Set();
  for (let a = 1; a <= 12; a++) for (let b = 1; b <= 12; b++) if (a * b > 40) products.add(a * b);
  const listed = LEVELS.flatMap((level) => v023.tiers[level]).map(Number);
  assert.deepEqual(listed.sort((a, b) => a - b), [...products].sort((a, b) => a - b));
});

test('V014 accepts every obtuse multiple of 6 or 7, and nothing else', () => {
  const v014 = questions.find((q) => q.id === 'V014');
  const listed = LEVELS.flatMap((level) => v014.tiers[level]).map(Number).sort((a, b) => a - b);
  const expected = Array.from({ length: 89 }, (_, i) => i + 91).filter((n) => n % 6 === 0 || n % 7 === 0);
  assert.deepEqual(listed, expected);
});

test('ratio questions list every right answer and no wrong ones', () => {
  const upTo = (max, rule) => Array.from({ length: max }, (_, i) => i + 1).filter(rule);
  const hcf = (a, b) => (b ? hcf(b, a % b) : a);
  const isPrime = (n) => n > 1 && upTo(n, (d) => n % d === 0).length === 2;
  const rules = {
    NG020: upTo(240, (n) => n > 10 && 240 % n === 0),
    NG027: upTo(100, (n) => isPrime(n / hcf(n, 100))),
    NG028: upTo(99, (n) => hcf(n, 30) === 1),
    CE015: upTo(199, (n) => n % 7 === 0 && n % 2 === 0)
  };
  for (const [id, expected] of Object.entries(rules)) {
    const listed = LEVELS.flatMap((level) => questions.find((q) => q.id === id).tiers[level]).map(Number);
    assert.deepEqual(listed.sort((a, b) => a - b), expected, id);
  }
});

const getTiles = (id) => questions.find((q) => q.id === id).tiles;
const readValue = (tex) => Number(tex.replace(/\\frac\{(\d+)\}\{(\d+)\}/, (_, a, b) => a / b));

test('CS016: only the right tiles make an amount smaller', () => {
  for (const { html, level } of getTiles('CS016')) {
    const [a, b] = html.split('<br>then ').map((part) => readValue(part.replace(/\$|\\times\\,/g, '')));
    const isRight = ['easy', 'medium', 'hard', 'top'].includes(level);
    assert.equal(a * b < 1 - 1e-9, isRight, html);
  }
});

test('GH015: only the right tiles are a 20% increase', () => {
  const UNITS = { min: 1, hour: 60, hours: 60, days: 1440, g: 1, kg: 1000 };
  const read = (text) => {
    const [value, unit] = text.replace(/[£$x]/g, '').trim().split(' ');
    const root = value.match(/\\sqrt\{(\d+)\}/);
    return (root ? Math.sqrt(root[1]) : readValue(value)) * (UNITS[unit] ?? 1);
  };
  for (const { html, rarity } of getTiles('GH015')) {
    if (html.includes('x+')) continue;
    const [from, to] = html.replace('$x$', '$1x$').replace('\\to', '').replace('→', '').split('<br>').map(read);
    assert.ok(from > 0 && to > 0, html);
    assert.equal(Math.abs(to / from - 1.2) < 1e-9, rarity !== 'miss', html);
  }
});
