import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {
  applySeason,
  getBestItems,
  getDisplayStreak,
  getStatsSummary,
  getStreaks,
  loadStats,
  mergeDayRecords,
  recordRunComplete,
  recordRunStart,
  resetLocalStats,
  saveRoundAnswer,
  saveRoundQuestion
} from '../js/stats.js';
import { createBackupCode, readBackupCode } from '../js/backup.js';
import { isValidGeneratedUsername } from '../js/usernames.js';
import { questions, score } from './helpers.mjs';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value))
};

const play = (day, points, options = {}) => {
  const { attemptNumber } = recordRunStart({ day, date: `2027-01-0${day}` });
  return recordRunComplete({
    day,
    date: `2027-01-0${day}`,
    score: points,
    attemptNumber,
    isToday: true,
    ...options
  });
};

test.beforeEach(() => store.clear());

test('first score is kept while best score improves', () => {
  play(1, 100);
  const { dayRecord, isNewBest } = play(1, 250);
  assert.equal(dayRecord.firstScore, 100);
  assert.equal(dayRecord.bestScore, 250);
  assert.equal(dayRecord.attempts, 2);
  assert.ok(isNewBest);
});

test('streak grows on consecutive days and restarts after a gap', () => {
  play(1, 10);
  play(2, 10);
  assert.equal(getStreaks(loadStats()).current, 2);
  assert.equal(getDisplayStreak(loadStats(), 4), 0);
  play(4, 10);
  assert.equal(getStreaks(loadStats()).current, 1);
  assert.equal(getStreaks(loadStats()).best, 2);
});

test('archive runs do not affect the streak', () => {
  play(1, 10, { isToday: false });
  assert.equal(getStreaks(loadStats()).current, 0);
});

test('visual grid results are grouped under their own strand', () => {
  const question = questions.find((q) => q.id === 'VGH001');
  const tile = question.tiles.find((t) => t.rarity === 'epic');
  play(1, 85, { history: [{ question, result: score(question, tile), timeTakenSec: 9 }] });
  const { byStrand } = getStatsSummary();
  assert.deepEqual(byStrand.map((row) => row.key), ['Geometry & Measures']);
  assert.equal(byStrand[0].all.totalPoints, 85);
});

const entry = (id, rarity = 'common', points = 10) => ({
  question: questions.find((q) => q.id === id),
  answerDisplay: 'x',
  result: { rarity, points },
  timeTakenSec: 5
});
const IDS = ['CR001', 'LC001', 'NG001', 'V001', 'DE001'];
const start = (day, isToday = true, questionIds = IDS) =>
  recordRunStart({ day, date: `2027-01-0${day}`, questionIds, isToday });

test('quitting a first attempt and starting again picks up where it left off', () => {
  start(1);
  saveRoundQuestion(1, { index: 0, startsAt: 1000, tiles: [] });
  saveRoundAnswer(1, entry('CR001', 'miss', 0));
  saveRoundQuestion(1, { index: 1, startsAt: 2000, tiles: ['a', 'b'] });

  const { attemptNumber, round } = start(1);
  assert.equal(attemptNumber, 1);
  assert.equal(loadStats().days[1].attempts, 1);
  assert.deepEqual(round.items.map((i) => i.rarity), ['miss']);
  assert.deepEqual(round.current, { index: 1, startsAt: 2000, tiles: ['a', 'b'] });
});

test('a saved question cannot be answered twice', () => {
  start(1);
  saveRoundAnswer(1, entry('CR001', 'miss', 0));
  saveRoundAnswer(1, entry('CR001', 'mathillion', 100));
  assert.deepEqual(loadStats().days[1].round.items.map((i) => i.points), [0]);
});

test('the last wrong try is kept for the summary, but cleared with the round', () => {
  start(1);
  saveRoundAnswer(1, { ...entry('CR001', 'miss', 0), timedOut: true, triedAnswer: '91', triedDisplay: '91' });
  const [item] = start(1).round.items;
  assert.deepEqual([item.triedAnswer, item.triedDisplay], ['91', '91']);
  recordRunComplete({ day: 1, date: '2027-01-01', score: 0, isToday: true, history: [{ ...entry('CR001', 'miss', 0), triedAnswer: 'secret' }] });
  assert.doesNotMatch(JSON.stringify(loadStats()), /tried|secret/);
});

test('finishing clears the saved round, and replays start fresh', () => {
  start(1);
  recordRunComplete({ day: 1, date: '2027-01-01', score: 10, isToday: true, history: [entry('CR001')] });
  assert.equal(loadStats().days[1].round, undefined);
  assert.equal(start(1).round, null);
  assert.equal(loadStats().days[1].attempts, 2);
});

test('a round finished on a later day does not count towards the streak', () => {
  start(1);
  assert.equal(start(1, false).round.startedAsToday, false);
  assert.equal(start(1, true).round.startedAsToday, false);
});

test('a round fully answered on its own day still counts if results open later', () => {
  start(1, true, ['CR001']);
  saveRoundAnswer(1, entry('CR001'));
  assert.equal(start(1, false).round.startedAsToday, true);
});

test('replaying a day counts the same Absolutely Obsurd answer once', () => {
  const history = [entry('CR001', 'mathillion', 100), entry('LC001', 'mathillion', 100)];
  for (let i = 0; i < 5; i++) play(1, 200, { history });
  assert.equal(getStatsSummary().overview.totalMathillions, 2);
  play(2, 100, { history: history.slice(0, 1) });
  assert.equal(getStatsSummary().overview.totalMathillions, 3);
});

test('an Absolutely Obsurd answer first found on a replay counts', () => {
  play(1, 10, { history: [entry('CR001')] });
  play(1, 100, { history: [entry('CR001', 'mathillion', 100)] });
  assert.equal(getStatsSummary().overview.totalMathillions, 1);
});

test('first runs and all attempts are kept apart', () => {
  play(1, 10, { history: [entry('CR001')] });
  play(1, 60, { history: [entry('CR001', 'rare', 60)] });
  play(1, 0, { history: [entry('CR001', 'miss', 0)] });
  const { questions: q, byType } = getStatsSummary();
  assert.equal(q.first.played, 1);
  assert.equal(q.first.totalPoints, 10);
  assert.equal(q.all.played, 3);
  assert.equal(q.all.totalPoints, 70);
  assert.equal(q.all.misses, 1);
  assert.deepEqual(byType.map((r) => [r.key, r.all.played]), [['category_recall', 3]]);
});

test('older saves keep their scores, streaks, discoveries and username', () => {
  const item = { questionId: 'CR001', type: 'category_recall', strand: 'Algebra', tier: 'Higher', rarity: 'epic', points: 85, timeTakenSec: 4 };
  const day = (n) => ({
    day: n, date: `2027-01-0${n}`, attempts: 2, completedRuns: 1, completed: true,
    firstScore: 85, bestScore: 90, bestScoreAttempt: 2, hitMathillion: false,
    firstRunBreakdown: [item], firstRunTimeSec: 4, lastPlayedAt: '2027-01-05T10:00:00.000Z'
  });
  store.set('mathillion_stats_v3', JSON.stringify({
    version: 3, playerId: 'abcdefgh-1234', playerName: 'Prime-Vector-4821', authMode: 'guest',
    currentStreak: 2, bestStreak: 7, lastStreakDay: 3, mathillionCount: 9,
    days: { 1: day(1), 2: day(2), 3: day(3) },
    foundAnswers: { CR001: { epic: ['Kite'] } }, questionStats: {}
  }));
  const stats = loadStats();
  assert.equal(stats.version, 4);
  assert.equal(stats.playerId, 'abcdefgh-1234');
  assert.equal(stats.playerName, 'Prime-Vector-4821');
  assert.deepEqual(stats.foundAnswers, { CR001: { epic: ['Kite'] } });
  assert.deepEqual(getStreaks(stats), { current: 2, best: 7, lastDay: 3 });
  assert.equal(getStatsSummary().overview.avgFirstScore, 85);
  assert.equal(getStatsSummary().questions.first.played, 3);
  play(4, 10);
  assert.equal(getStreaks(loadStats()).current, 3);
});

test('a new season clears progress once but keeps the username', () => {
  play(1, 10);
  const { playerName, playerId } = applySeason(1);
  assert.ok(loadStats().days[1], 'the first season keeps existing progress');
  applySeason(2);
  assert.deepEqual(loadStats().days, {});
  assert.equal(getStreaks(loadStats()).best, 0);
  assert.equal(loadStats().playerName, playerName);
  assert.equal(loadStats().playerId, playerId);
  play(1, 20);
  applySeason(2);
  assert.equal(loadStats().days[1].firstScore, 20);
});

const encodePlain = (obj) =>
  `MTH0-${Buffer.from(JSON.stringify(obj)).toString('base64url')}`;

// The one detail left out of codes, because the game never shows it
const withoutLastPlayed = (stats) => ({
  ...stats,
  days: Object.fromEntries(
    Object.entries(stats.days).map(([k, d]) => [k, { ...d, lastPlayedAt: null }])
  )
});

test('a backup code restores everything except login details', async () => {
  applySeason(1);
  play(1, 10, { history: [entry('CR001')] });
  play(1, 100, { history: [entry('CR001', 'mathillion', 100)] });
  assert.equal(loadStats().days[1].bestRun.length, 1);
  start(2);
  saveRoundAnswer(2, entry('CR001'));
  const before = loadStats();
  const code = await createBackupCode({ ...before, authMode: 'account', sessionToken: 'secret-token' });
  assert.match(code, /^MTH2-[\w-]+$/);

  resetLocalStats();
  const wrapped = code.replace(/(.{40})/g, '$1\n ');
  const { stats, savedAt } = await readBackupCode(wrapped, 1);
  assert.deepEqual(withoutLastPlayed(stats), withoutLastPlayed(before));
  assert.ok(savedAt);

  const plain = await readBackupCode(encodePlain({ ...before, authMode: 'account', sessionToken: 't' }), 1);
  assert.equal(plain.stats.sessionToken, null);
  assert.equal(plain.stats.authMode, 'guest');
});

test('damaged, foreign and old-season codes are refused with a clear message', async () => {
  applySeason(1);
  play(1, 100, { history: [entry('CR001')] });
  const code = await createBackupCode(loadStats());
  const swapped = code.slice(0, 60) + (code[60] === 'A' ? 'B' : 'A') + code.slice(61);
  await assert.rejects(readBackupCode('', 1), /Paste a backup code/);
  await assert.rejects(readBackupCode('hello', 1), /isn’t an Obsurd/);
  await assert.rejects(readBackupCode(code.slice(0, -20), 1), /incomplete or damaged/);
  await assert.rejects(readBackupCode(swapped, 1), /incomplete or damaged/);
  await assert.rejects(readBackupCode(encodePlain([1, 2]), 1), /incomplete or damaged/);
  await assert.rejects(readBackupCode('MTH9-abcd', 1), /newer version/);
  await assert.rejects(readBackupCode(code, 2), /restarted/);
});

test('hand-edited backups cannot add markup, fake names or broken values', async () => {
  const evil = '<svg onload=alert(1)>';
  const { stats } = await readBackupCode(encodePlain({
    version: 4, season: 1, playerId: 'abcdefgh-1234', playerName: 'Rude-Name-1234',
    days: {
      1: { completed: true, date: evil, firstScore: evil, bestScore: -5, attempts: 'x', lastPlayedAt: evil, firstRunBreakdown: [{ questionId: 'CR001', strand: evil, rarity: 'legendary', points: 1e999 }] },
      2: { round: { questionIds: ['GH001', 'CR001'], items: [{ questionId: 'GH001', answerDisplay: evil }] } },
      constructor: {}, '-1': {}
    },
    foundAnswers: { GH001: { epic: [evil, 'x < 5', '<img src=x>'] }, [evil]: { epic: ['x'] } }
  }), 1);
  assert.ok(!JSON.stringify(stats).includes('<svg') && !JSON.stringify(stats).includes('<img'));
  assert.deepEqual(stats.foundAnswers, { GH001: { epic: ['x < 5'] } });
  assert.deepEqual(Object.keys(stats.days), ['1', '2']);
  assert.equal(stats.days[1].firstScore, 0);
  assert.equal(stats.days[1].firstRunBreakdown[0].rarity, 'miss');
  assert.equal(stats.days[1].firstRunBreakdown[0].points, 0);
  assert.ok(isValidGeneratedUsername(stats.playerName));
});

/** A long, varied history: replays, skips, timeouts, untimed answers, gaps and odd scores. */
function playLongHistory(days) {
  const rarities = { common: 10, uncommon: 30, rare: 60, epic: 85, mathillion: 100, miss: 0 };
  const names = Object.keys(rarities);
  for (let day = 1; day <= days; day++) {
    if (day % 9 === 0) continue;
    for (let run = 0; run <= day % 3; run++) {
      const date = new Date(Date.UTC(2027, 0, day)).toISOString().slice(0, 10);
      const history = [0, 1, 2, 3, 4].map((i) => {
        const question = questions[(day * 7 + i * 13) % questions.length];
        const rarity = names[(day * 5 + i * 3 + run) % 6];
        const miss = rarity === 'miss';
        return {
          question,
          result: { rarity, points: rarities[rarity] + (day === 20 && i === 0 ? 5 : 0) },
          skipped: miss && i % 2 === 0,
          timedOut: miss && i % 2 === 1,
          timeTakenSec: miss && i % 2 === 0 ? undefined : (day * 3 + i + run) % 30
        };
      });
      const { attemptNumber } = recordRunStart({ day, date });
      const total = history.reduce((sum, h) => sum + h.result.points, 0);
      recordRunComplete({ day, date, score: total, attemptNumber, isToday: day % 7 !== 0, history });
    }
  }
}

test('a long history survives a backup, and the Stats page shows the same figures', async () => {
  applySeason(1);
  playLongHistory(100);
  const before = loadStats();
  const code = await createBackupCode(before);
  const { stats } = await readBackupCode(code, 1);
  assert.deepEqual(withoutLastPlayed(stats), withoutLastPlayed(before));
  const { recentDays: _a, ...shown } = getStatsSummary(stats, { latestDayNumber: 100 });
  const { recentDays: _b, ...expected } = getStatsSummary(before, { latestDayNumber: 100 });
  assert.deepEqual(shown, expected);
  assert.ok(code.length < 10000, `100 days took ${code.length} characters`);
});

test('codes made before the shorter format still work', async () => {
  applySeason(1);
  playLongHistory(10);
  const before = loadStats();
  const json = JSON.stringify({ ...before, savedAt: new Date().toISOString() });
  for (const code of [
    `MTH1-${gzipSync(json).toString('base64url')}`,
    `MTH0-${Buffer.from(json).toString('base64url')}`
  ]) {
    assert.deepEqual((await readBackupCode(code, 1)).stats, before);
  }
});

test('hand-edited short codes are checked too', async () => {
  const evil = '<svg onload=alert(1)>';
  const encode = (obj) => `MTH2-${Buffer.from(JSON.stringify(obj)).toString('base64url')}`;
  const base = { season: 1, playerId: 'abcdefgh-1234', playerName: 'Rude-Name-1234', points: {}, foundAnswers: {} };
  const { stats } = await readBackupCode(encode({
    ...base,
    labels: [evil],
    questions: [['CR001', 0, 0, 0], [evil, 0, 0, 0]],
    days: [[1, evil, 1, evil, 1, evil, 1e999, -4, '0,1', `99,${evil}|1`, `${evil}|1,2`]]
  }), 1);
  assert.ok(!JSON.stringify(stats).includes('<'));
  assert.equal(stats.days[1].firstScore, 0);
  for (const days of [undefined, 5, [null], [[1, 2, 1, 1, 1, 1, 1, 1, '0', '1|1|1']], [[1, 1e300]]]) {
    await assert.rejects(readBackupCode(encode({ ...base, labels: [], questions: [], days }), 1), /damaged/);
  }
});

test('the cards from the best run are saved, and only a better score replaces them', () => {
  const run = (...points) => play(1, points[0] + points[1], {
    history: [entry('CR001', points[0] === 60 ? 'rare' : 'common', points[0]), entry('LC001', points[1] === 60 ? 'rare' : 'common', points[1])]
  });
  const best = () => getBestItems(loadStats().days[1]).map((item) => item.points);
  run(10, 60);
  assert.deepEqual(best(), [10, 60]);
  assert.equal(loadStats().days[1].bestRun, undefined, 'the first try is already saved');
  run(10, 10);
  assert.deepEqual(best(), [10, 60]);
  run(60, 60);
  assert.deepEqual(best(), [60, 60]);
  run(60, 10);
  assert.deepEqual(best(), [60, 60]);
  assert.deepEqual(loadStats().days[1].firstRunBreakdown.map((item) => item.points), [10, 60]);
});

test('older days work out their best cards only when it is certain', () => {
  play(1, 10, { history: [entry('CR001')] });
  play(1, 60, { history: [entry('CR001', 'rare', 60)] });
  const { bestRun, ...older } = loadStats().days[1];
  assert.deepEqual(getBestItems(older), bestRun);
  assert.equal(getBestItems({ ...older, completedRuns: 3 }), null);
  assert.equal(getBestItems({ ...older, bestScore: 70 }), null);
  assert.equal(getBestItems({ ...older, bestRun: [{ questionId: 'CR001', rarity: 'epic', points: 85 }], completedRuns: 3 }), null, 'cards must add up to the score');
});

test('a better guest score brings its cards with it', () => {
  play(1, 10, { history: [entry('CR001')] });
  const account = loadStats().days[1];
  store.clear();
  play(1, 60, { history: [entry('CR001', 'rare', 60)] });
  const guest = loadStats().days[1];
  assert.deepEqual(getBestItems(mergeDayRecords(account, guest)).map((item) => item.rarity), ['rare']);
  assert.deepEqual(getBestItems(mergeDayRecords(guest, account)).map((item) => item.rarity), ['rare']);
});
