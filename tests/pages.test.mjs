import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDiscoveries, renderHome } from '../js/renderers.js';

const questions = [
  { id: 'CR001', type: 'category_recall', prompt: 'Name a 2D shape.' },
  { id: 'CR002', type: 'category_recall', prompt: 'Name a unit.' },
  { id: 'CR003', type: 'category_recall', prompt: 'Name an angle fact.' }
];
const questionMap = new Map(questions.map((q) => [q.id, q]));
const todayDay = { day: 2, date: '2026-12-27', questions: ['CR001', 'CR002', 'CR003'] };

test('Discoveries counts answers without showing them', () => {
  const html = renderDiscoveries({
    stats: { days: { 1: { completed: true } }, foundAnswers: { CR001: { common: ['Square', 'Circle'], epic: ['Nonagon'] } } },
    days: [{ day: 1, questions: ['CR001', 'CR002'] }, todayDay],
    questionMap
  });
  assert.doesNotMatch(html, /Square|Circle|Nonagon/);
  assert.match(html, /3 answers found<\/strong> across 2 questions/);
  assert.match(html, /Name a 2D shape/);
  assert.match(html, /Name a unit/, 'a question played without a hit is still listed');
  assert.doesNotMatch(html, /Name an angle fact/, 'an unplayed question stays secret');
});

test('Discoveries copes with nothing found yet', () => {
  const html = renderDiscoveries({ stats: { days: {}, foundAnswers: {} }, days: [todayDay], questionMap });
  assert.match(html, /start your collection/);
});

test('homepage cards show the first try, and only questions already answered', () => {
  const round = {
    questionIds: todayDay.questions,
    items: [{ questionId: 'CR001', rarity: 'rare', points: 60 }],
    current: null
  };
  const html = renderHome({ stats: { days: { 2: { round } } }, todayDay });
  assert.equal(html.match(/today-tile is-played/g).length, 1);
  assert.equal(html.match(/not played yet/g).length, 2);
  assert.match(html, /Question 1: Rare, 60 points/);
  assert.match(html, /Continue Today’s Game/);
});
