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

test('probability and statistics questions list every right answer and no wrong ones', () => {
  const upTo = (max) => Array.from({ length: max }, (_, i) => i + 1);
  const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const median = (list) => {
    const sorted = [...list].sort((a, b) => a - b);
    return average([sorted[(sorted.length - 1) >> 1], sorted[sorted.length >> 1]]);
  };
  const scores = [0, 80, 100, 100];
  const rules = {
    NG029: upTo(500).filter((n) => n > 4 && (4 / n) * (3 / (n - 1)) > 1 / 100),
    CE016: upTo(500).filter((n) => average([...scores, n]) > average(scores) && median([...scores, n]) <= median(scores))
  };
  for (const [id, expected] of Object.entries(rules)) {
    const listed = LEVELS.flatMap((level) => questions.find((q) => q.id === id).tiers[level]).map(Number);
    assert.deepEqual(listed.sort((a, b) => a - b), expected, id);
  }
});

test('CS017: only the right pairs add up to 1 and could both be probabilities', () => {
  for (const { html, level } of getTiles('CS017')) {
    const [a, b] = html.replaceAll('$', '').replaceAll('dfrac', 'frac').split(' and ')
      .map((text) => (text.endsWith('%') ? Number(text.slice(0, -2)) / 100 : readValue(text)));
    assert.ok(Number.isFinite(a + b), html);
    const isRight = Math.abs(a + b - 1) < 1e-9 && a >= 0 && b >= 0;
    assert.equal(isRight, ['easy', 'medium', 'hard', 'top'].includes(level), html);
  }
});

test('GH017: only the right tiles have a probability of 1/2', () => {
  const upTo = (max) => Array.from({ length: max }, (_, i) => i + 1);
  const isPrime = (n) => upTo(n).filter((d) => n % d === 0).length === 2;
  const roll = (count, sides) => (count ? roll(count - 1, sides).flatMap((a) => sides.map((side) => [...a, side])) : [[]]);
  const count = (list, item) => list.filter((x) => x === item).length;
  const SPECIAL = {
    'Card<br>red': 1 / 2, 'Card<br>a heart': 1 / 4,
    '1, 2 or 3': ([n]) => n <= 3, '1 or 2': ([n]) => n <= 2, 'a six': ([n]) => n === 6, 'a 5': ([n]) => n === 5,
    even: ([n]) => n % 2 === 0, odd: ([n]) => n % 2 === 1, prime: ([n]) => isPrime(n), 'square number': ([n]) => Number.isInteger(Math.sqrt(n)),
    heads: ([a]) => a === 'H', tails: ([a]) => a === 'T', 'both the same': ([a, b]) => a === b,
    'all the same': (a) => new Set(a).size === 1, 'mostly heads': (a) => count(a, 'H') > count(a, 'T'),
    'even no. of heads': (a) => count(a, 'H') % 2 === 0, 'even total': ([a, b]) => (a + b) % 2 === 0, 'total over 7': ([a, b]) => a + b > 7,
    '1 head, 1 tail': (a) => count(a, 'H') === 1, '2 heads': (a) => count(a, 'H') === 2,
    'at least 1 head': (a) => a.includes('H'), '2 heads, 2 tails': (a) => count(a, 'H') === 2
  };
  const PATTERNS = [
    [/^over (\d+)$/, (k) => ([n]) => n > k], [/^under (\d+)$/, (k) => ([n]) => n < k],
    [/^(\d+) or less$/, (k) => ([n]) => n <= k], [/^(\d+) or more$/, (k) => ([n]) => n >= k],
    [/^factor of (\d+)$/, (k) => ([n]) => k % n === 0], [/^multiple of (\d+)$/, (k) => ([n]) => n % k === 0]
  ];
  for (const { html, rarity } of getTiles('GH017')) {
    const [what, ...lines] = html.split('<br>');
    const event = lines.join(' ');
    const pattern = PATTERNS.find(([regex]) => regex.test(event));
    const fits = SPECIAL[html] ?? SPECIAL[event] ?? pattern[1](Number(event.match(pattern[0])[1]));
    const sides = /oin/.test(what) ? ['H', 'T'] : upTo(Number(what.match(/^1 to (\d+)$/)?.[1] ?? 6));
    const outcomes = roll(Number(what.match(/^(\d+) (?:coins|dice)$/)?.[1] ?? 1), sides);
    const chance = typeof fits === 'number' ? fits : outcomes.filter(fits).length / outcomes.length;
    assert.equal(chance === 1 / 2, rarity !== 'miss', `${html}: ${chance}`);
  }
});

test('VGH011: the right tiles all have a mode of 3', () => {
  for (const { id, rarity, value } of getTiles('VGH011')) assert.equal(value === 3, rarity !== 'miss', id);
});
