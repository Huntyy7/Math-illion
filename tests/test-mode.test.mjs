import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { config, days, questions } from './helpers.mjs';
import {
  buildNotesText, checkAnswer, findQuestions, getNotes, getQuestionDays, renderAcceptedAnswers, renderResults, setNote
} from '../js/testMode.js';
import { renderQuestionTotals, renderTotals } from '../js/totalsView.js';

const { rarityMeta } = config;
const questionMap = new Map(questions.map((question) => [question.id, question]));
const today = days[6].date;
const none = { search: '', type: '', topic: '', tier: '', used: '' };
const find = (filters, notes) =>
  findQuestions(questions, { ...none, ...filters }, { days, today, notes }).map(({ id }) => id);

test('only Test Mode downloads the owner’s tools', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /await import\('\.\/testMode\.js'\)/);
  assert.doesNotMatch(app, /from '\.\/testMode\.js'/);
  assert.match(app, /async function openLookup[^\n]+\n  if \(!canUseTestMode\(\)\) return;/);
});

test('questions are found by ID, words, type, topic, tier and whether they have been used', () => {
  assert.equal(find({}).length, questions.length);
  assert.deepEqual(find({ search: 'vgh4' }), ['VGH004']);
  assert.deepEqual(find({ search: 'CR001, ng002 LC003' }).sort(), ['CR001', 'LC003', 'NG002']);
  assert.ok(find({ search: 'inversely proportional' }).includes('GH016'));
  assert.ok(find({ search: 'clean sweep' }).every((id) => id.startsWith('CS')));
  assert.deepEqual(find({ search: 'zzzz' }), []);

  const some = find({ type: 'venn', topic: 'primes', tier: 'Foundation' });
  assert.ok(some.length);
  for (const id of some) {
    const question = questionMap.get(id);
    assert.ok(question.type === 'venn' && question.tier === 'Foundation' && question.topics.includes('primes'));
  }
  const used = new Set(days.slice(0, 7).flatMap((day) => day.questions));
  assert.equal(find({ used: 'yes' }).length, used.size);
  assert.equal(find({ used: 'no' }).length, questions.length - used.size);
  assert.deepEqual(find({ used: 'noted' }, { CR002: 'Too easy' }), ['CR002']);
});

test('the last and next days of a question come from the schedule', () => {
  const schedule = [
    { day: 1, date: '2027-01-01', questions: ['A'] },
    { day: 2, date: '2027-01-02', questions: ['A', 'B'] },
    { day: 3, date: '2027-01-03', questions: ['B'] },
    { day: 4, date: '2027-01-04', questions: ['B'] }
  ];
  const look = (id) => {
    const { last, next } = getQuestionDays(id, { days: schedule, today: '2027-01-02' });
    return [last?.day ?? null, next?.day ?? null];
  };
  assert.deepEqual([look('A'), look('B'), look('C')], [[2, null], [2, 3], [null, null]]);
});

test('every question shows its accepted answers', () => {
  for (const question of questions) {
    const html = renderAcceptedAnswers(question, rarityMeta);
    assert.doesNotMatch(html, /undefined|\[object|NaN/, question.id);
    assert.match(html, question.type === 'clean_sweep' ? /Right tiles/ : /Obsurd/, question.id);
    const items = html.split('<li>').length - 1;
    const expected =
      question.tiles ? question.tiles.length
      : question.type === 'dynamic_eval' ? 1
      : question.type === 'number_rack' ? question.curated.length
      : Object.values(question.tiers).flat().length;
    assert.ok(items >= expected, `${question.id}: ${items} of ${expected}`);
  }
});

test('trying an answer gives the game’s own verdict', () => {
  const check = (id, answer) => checkAnswer(questionMap.get(id), answer, rarityMeta);
  assert.match(check('NG001', '127'), /Accepted:<\/strong> Absolutely Obsurd, 100 points/);
  assert.match(check('NG001', '9'), /Not accepted/);
  assert.match(check('CR001', 'pentagn'), /Did you mean “Pentagon”/);
  assert.match(check('NR001', '4 × 9'), /Accepted/);
  assert.equal(check('NG001', '  '), '');
  assert.doesNotMatch(check('CR001', '<img src=x>'), /<img/);
});

test('notes are kept, found and copied, and clearing one removes it', () => {
  setNote('CR002', 'Too easy');
  setNote('CR001', 'Add <b>Kite</b>');
  setNote('CR003', '   ');
  assert.deepEqual(Object.keys(getNotes()).sort(), ['CR001', 'CR002']);
  const text = buildNotesText(getNotes(), questionMap);
  assert.match(text, /^Question notes\n\nCR001 \([^)]+\)\nAdd <b>Kite<\/b>\n\nCR002 \(/);
  assert.doesNotMatch(text, /[$]/);
  setNote('CR001', '');
  assert.deepEqual(getNotes(), { CR002: 'Too easy' });
});

test('the list can be played, unless it is empty', () => {
  assert.match(renderResults(questions.slice(0, 40), { notes: {}, limit: 30 }), /Play these 40 in Test Mode[\s\S]*Show more/);
  assert.match(renderResults([], { notes: {}, limit: 30 }), /disabled[\s\S]*No questions match/);
});

test('each question’s totals are shown, and Player totals links to them', () => {
  const row = {
    question_id: 'CR001', is_first: 1, played: 10, common: 4, uncommon: 2, rare: 1, epic: 0, mathillion: 1, miss: 2,
    skipped: 1, timed_out: 1, seconds: 90, timed: 9
  };
  const html = renderQuestionTotals([row, { ...row, is_first: 0, played: 5, common: 1, miss: 0, skipped: 0, timed_out: 0, mathillion: 4, gain: 300 }], rarityMeta);
  assert.match(html, /Times played<\/th><td>10<\/td><td>5/);
  assert.match(html, /Average points<\/th><td>26<\/td><td>/);
  assert.match(html, /Average best<\/th><td>56/);
  assert.match(html, /Absolutely Obsurd<\/th><td>1 \(10%\)<\/td><td>4 \(80%\)/);
  assert.match(renderQuestionTotals([], rarityMeta), /Nobody has finished/);
  assert.match(
    renderTotals({ dates: [], questions: [row] }, { questionMap, typeNames: {}, rarityMeta }),
    /data-action="look-up" data-id="CR001"/
  );
});
