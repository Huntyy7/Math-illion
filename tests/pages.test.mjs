import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DISCOVERY_FILTERS, getMonthJump, renderArchive, renderDiscoveries, renderDiscoveryResults, renderHome } from '../js/renderers.js';
import { GUIDES, renderDayPreview, renderGuide } from '../js/howToPlay.js';
import { readFileSync } from 'node:fs';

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

test('Discoveries filters work together, and long lists are cut short', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({
    id: `Q${i}`, type: i % 2 ? 'venn' : 'number_gen', strand: i < 20 ? 'Number' : 'Algebra', prompt: `Prompt ${i}.`,
    leftLabel: 'a', rightLabel: 'b'
  }));
  const data = {
    stats: { days: {}, foundAnswers: Object.fromEntries(many.map(({ id }, i) => [id, i < 10 ? { mathillion: ['x'] } : { common: ['x', 'y'] }])) },
    days: [],
    questionMap: new Map(many.map((q) => [q.id, q]))
  };
  const show = (filters) => renderDiscoveryResults({ ...data, filters: { ...DEFAULT_DISCOVERY_FILTERS, ...filters } });
  const count = (html) => (html.match(/discovery-card/g) || []).length;

  assert.equal(count(show({})), 15);
  assert.match(show({}), /Showing 15 of 40 questions[\s\S]*Show more/);
  assert.doesNotMatch(show({ limit: 45 }), /Show more/);
  assert.equal(count(show({ type: 'Venn Diagram', strand: 'Number', rarity: 'found:mathillion' })), 5);
  assert.equal(count(show({ type: 'Venn Diagram', strand: 'Number', rarity: 'missing:mathillion' })), 5);
  assert.match(show({ strand: 'Algebra', rarity: 'found:mathillion' }), /No questions match/);
  assert.match(show({ sort: 'most' }).split('discovery-card')[1], /Prompt 10/);
});

const readData = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

test('every question type has a How to Play guide', () => {
  const bank = readData('data/config.json').banks.flatMap(readData);
  for (const type of new Set(bank.map((question) => question.type))) {
    assert.ok(GUIDES[type], `${type} needs an entry in js/howToPlay.js`);
    assert.match(renderGuide(bank, type), /<small>\d+(–\d+)?s<\/small>/);
  }
});

test('the homepage and privacy page show the copyright notice', () => {
  const privacy = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
  for (const html of [renderHome({ stats: { days: {} }, todayDay }), privacy]) {
    assert.match(html, /© 2026 Obsurd\. All rights reserved\./);
  }
});

test('the day preview lists the question types in order without showing the questions', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
  const bank = new Map(read('config').banks.flatMap((path) => read(path.slice(5, -5))).map((q) => [q.id, q]));
  for (const dayEntry of read('days')) {
    const dayQuestions = dayEntry.questions.map((id) => bank.get(id));
    const html = renderDayPreview({ dayEntry, questions: dayQuestions, isToday: false });
    const names = [...html.matchAll(/<strong>([^<]+) <small>(\d+)s/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(names, dayQuestions.map((q) => `${q.typeLabel} ${q.timeLimit}`), `Day ${dayEntry.day}`);
    for (const { id, prompt } of dayQuestions) assert.ok(!html.includes(prompt) && !html.includes(id), id);
    assert.match(html, new RegExp(`Play Day ${dayEntry.day}\\s`));
    assert.match(html, new RegExp(`<h2>Day ${dayEntry.day}’s Question Types</h2>`));
  }
  for (const [type, { brief }] of Object.entries(GUIDES)) assert.ok(brief?.length <= 45, type);
  assert.match(renderDayPreview({ dayEntry: todayDay, questions: [], isToday: true }), /Today’s Question Types[\s\S]*Play Today’s Game/);
});

test('the homepage has no Test Mode button unless it is asked for', () => {
  assert.doesNotMatch(renderHome({ stats: { days: {} }, todayDay }), /test mode|show-lookup/i);
  assert.match(renderHome({ stats: { days: {} }, todayDay, testCount: 230 }), /show-lookup[\s\S]*Questions and Test Mode \(230\)/);
});

const archiveDays = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-02-01']
  .map((date, i) => ({ day: i + 1, date, questions: ['CR001'] }));

test('Previous Days shows one month, with the chosen day underneath', () => {
  const stats = { days: { 3: { completed: true, firstScore: 200, bestScore: 245 }, 4: { attempts: 1 } } };
  const show = (selectedDay, days = archiveDays) =>
    renderArchive({ stats, previousDays: days, selectedDay, today: '2027-02-02', maxRoundScore: 500 });
  const january = show(3);
  assert.match(january, /January 2027/);
  assert.match(january, /1 of 2 played/);
  assert.equal(january.match(/data-action="archive-day"/g).length, 2);
  assert.match(january, /Friday 1 January, Day 3, best score 245 out of 500/);
  assert.match(january, /Day 4, started/);
  assert.match(january, /data-action="play-day" data-day="3"/);
  assert.equal(january.match(/<div class="cal-grid">[\s\S]*?<b>1</)[0].match(/<span><\/span>/g).length, 4, '1 January 2027 is a Friday');
  assert.match(show(null), /February 2027/, 'it opens on the newest day');
  assert.match(show(99), /data-action="play-day" data-day="5"/);
  assert.match(show(null), /Today/);
  const countDays = (html) => html.match(/class="cal-day/g).length;
  assert.equal(countDays(january), 31, 'a finished month is shown in full');
  assert.equal(countDays(show(null)), 7, 'weeks still to come are left off');
  assert.match(show(null, []), /No previous days/);
});

test('the month arrows go to the newest day in the next month that has one', () => {
  assert.equal(getMonthJump(archiveDays, 3, -1), 2);
  assert.equal(getMonthJump(archiveDays, 1, 1), 4);
  assert.equal(getMonthJump(archiveDays, 1, -1), null);
  assert.equal(getMonthJump(archiveDays, 5, 1), null);
});

test('a previous day shows its cards and scores like the homepage', () => {
  const show = (record) => renderArchive({ stats: { days: { 3: record } }, previousDays: archiveDays, selectedDay: 3, maxRoundScore: 500 });
  const firstRunBreakdown = [{ questionId: 'CR001', rarity: 'epic', points: 85 }];
  const bestRun = [{ questionId: 'CR001', rarity: 'mathillion', points: 100 }];
  const played = show({ completed: true, firstScore: 85, bestScore: 100, firstRunBreakdown, bestRun });
  assert.match(played, /Question 1: Obsurd, 100 points/);
  assert.doesNotMatch(played, /your first try/);
  const unsaved = show({ completed: true, firstScore: 85, bestScore: 100, completedRuns: 4, replays: {}, firstRunBreakdown });
  assert.match(unsaved, /Question 1: Epic, 85 points[\s\S]*These cards show your first try/);
  assert.match(played, /<strong>85<\/strong> first score[\s\S]*<strong>100<\/strong> best score/);
  assert.match(show(undefined), /not played yet/);
  assert.doesNotMatch(show(undefined), /first score/);
  assert.doesNotMatch(show({ completed: true, firstScore: 85, bestScore: 100 }), /not played yet/, 'an early save has no cards');
});
