import test from 'node:test';
import assert from 'node:assert/strict';
import { config, days, questions, score } from './helpers.mjs';
import { NAME, NAME_2, setUp } from './test-server.mjs';
import { mergeGuestStats, saveRound } from '../server/progress.js';
import { cleanUp } from '../server/accounts.js';
import { getChallenges, withDayChallenge } from '../js/challenge.js';
import { normalizeImportedStats } from '../js/stats.js';

const { season } = config;
const noon = (entry) => Date.parse(`${entry.date}T12:00:00Z`);
const byId = new Map(questions.map((q) => [q.id, q]));

/** An answer worth the given tier, in the form the game sends. */
function answerFor(question, rarity) {
  if (question.tiles) {
    const tile = question.tiles.find((t) => t.rarity === rarity);
    return tile.id ?? tile.html;
  }
  const entry = question.tiers?.[rarity]?.[0];
  return typeof entry === 'object' ? entry?.display ?? entry?.answer ?? '' : String(entry ?? '');
}

const round = (entry, rarity = null, extra = {}) => ({
  season,
  roundId: crypto.randomUUID(),
  day: entry.day,
  startedAsToday: true,
  answers: entry.questions.map((questionId) => ({
    questionId,
    answer: rarity ? answerFor(byId.get(questionId), rarity) : '',
    timeTakenSec: 5
  })),
  ...extra
});

// The first two days with an answer for every rarity these tests use, whatever the schedule is.
// Clean Sweep and some others are answered in a different way.
const canAnswer = (entry) => ['common', 'epic'].every((rarity) =>
  entry.questions.every((id) => byId.get(id).type !== 'clean_sweep' && answerFor(byId.get(id), rarity)));
const [first, second] = days.filter(canAnswer);

async function setUpPlayer() {
  const context = await setUp();
  // Days can be weeks ahead of the real clock, so a short login would run out
  const { token } = await context.signUp(NAME, { staySignedIn: true });
  const { db, call } = context;
  const at = (now, body, as = token) => ({ db, body, now, token: as });
  return {
    ...context,
    token,
    save: (entry, body, now = noon(entry)) => saveRound(at(now, body)),
    merge: (body, now = noon(second)) => mergeGuestStats(at(now, { season, ...body })),
    stats: () => call('stats', null, { token }),
    at
  };
}

const guestDay = (entry, extra = {}) => ({
  day: entry.day, date: entry.date, attempts: 1, completedRuns: 1, completed: true, onTime: true,
  firstScore: 70, bestScore: 90, bestScoreAttempt: 1, hitMathillion: false,
  firstRunBreakdown: [], replays: {}, lastPlayedAt: `${entry.date}T18:00:00.000Z`, ...extra
});

test('the first attempt sets the first score, and replays only raise the best', async () => {
  const { save, all, stats } = await setUpPlayer();
  const low = await save(first, round(first));
  assert.equal(low.record.firstScore, 0);
  const high = await save(first, round(first, 'common'));
  assert.ok(high.score > 0);
  assert.equal(high.isNewBest, true);
  assert.equal(high.record.bestRun.reduce((sum, { points }) => sum + points, 0), high.score, 'the best cards are saved with the account');
  await save(first, round(first));

  const [row] = all('SELECT * FROM day_results');
  assert.deepEqual([row.first_score, row.best_score], [0, high.score]);
  assert.deepEqual([row.on_time, row.server_scored], [1, 1]);
  const saved = await stats();
  assert.equal(saved.days[first.day].completedRuns, 3);
  assert.equal(saved.days[first.day].attempts, 3);
  assert.ok(Object.keys(saved.foundAnswers).length > 0);
});

test('a round sent twice is only saved once', async () => {
  const { save, all, stats } = await setUpPlayer();
  const body = round(first, 'common');
  const one = await save(first, body);
  const two = await save(first, body);
  assert.equal(two.score, one.score);
  assert.equal((await stats()).days[first.day].completedRuns, 1);
  assert.equal(all('SELECT * FROM day_results').length, 1);
});

test('two devices finishing at the same moment are both counted', async () => {
  const { save, stats } = await setUpPlayer();
  await Promise.all([save(first, round(first)), save(first, round(first)), save(first, round(first))]);
  assert.equal((await stats()).days[first.day].completedRuns, 3);
});

test('a late round is saved but not on time', async () => {
  const { save, all } = await setUpPlayer();
  await save(first, round(first), noon(second));
  assert.equal(all('SELECT on_time FROM day_results')[0].on_time, 0);
});

test('tampered, early and old-season rounds are refused', async () => {
  const { save, call, token, all } = await setUpPlayer();
  const refused = (body, now, code) =>
    assert.rejects(save(first, body, now), (error) => error.code === code);
  await refused(round(second), noon(first), 'day_not_open');
  await refused(round(first, null, { season: season - 1 }), noon(first), 'old_season');
  await refused(round(first, null, { roundId: 5 }), noon(first), 'bad_request');
  await refused(round(first, null, { answers: [] }), noon(first), 'wrong_questions');
  assert.equal((await call('rounds', round(first))).status, 401);
  assert.equal((await call('rounds', { ...round(first), day: 999 }, { token })).error, 'unknown_day');
  assert.equal(all('SELECT * FROM day_results').length, 0);
});

test('guest days are copied in but never marked as scored by the server', async () => {
  const { merge, all, stats, save } = await setUpPlayer();
  const body = {
    days: { [first.day]: guestDay(first) },
    foundAnswers: { LC001: { common: ['one', 'two'] } },
    bestStreakFloor: 1
  };
  assert.deepEqual(await merge(body), { ok: true, days: 1, answers: 2 });
  await save(first, round(first, 'epic'), noon(first));
  const [row] = all('SELECT * FROM day_results');
  assert.deepEqual([row.first_score, row.server_scored], [70, 0]);
  const saved = await stats();
  assert.deepEqual(saved.foundAnswers.LC001.common, ['one', 'two']);
  assert.equal(saved.bestStreakFloor, 1);
});

test("the account's own first attempt beats a guest one, and merging twice changes nothing", async () => {
  const { merge, save, all, stats } = await setUpPlayer();
  await save(first, round(first));
  const body = {
    days: { [first.day]: guestDay(first, { attempts: 4, hitMathillion: true }) },
    foundAnswers: { LC001: { common: ['one'] } }
  };
  await merge(body);
  const once = await stats();
  await merge(body);
  assert.deepEqual((await stats()).days, once.days);
  const [row] = all('SELECT * FROM day_results');
  assert.deepEqual([row.first_score, row.best_score, row.server_scored], [0, 90, 1]);
  assert.equal(row.hit_mathillion, 1);
  assert.equal(once.days[first.day].firstScore, 0);
  assert.equal(once.days[first.day].attempts, 4);
  assert.equal(all('SELECT * FROM found_answers WHERE answer = \'one\'').length, 1);
});

test('impossible guest data is dropped or limited', async () => {
  const { merge, stats, all, at } = await setUpPlayer();
  const last = days.at(-1);
  await merge({
    days: {
      [first.day]: guestDay(first, { firstScore: 9999, bestScore: 99999, date: '1999-01-01' }),
      [second.day]: guestDay(second, { completed: false, round: { questionIds: ['LC001'], items: [] } }),
      [last.day]: guestDay(last),
      999: guestDay({ day: 999, date: first.date })
    },
    foundAnswers: {
      ZZ999: { common: ['x'] },
      LC001: { common: ['<img src=x onerror=alert(1)>', 'y'.repeat(201), 'fine'], silly: ['z'] }
    },
    bestStreakFloor: 1e9
  });
  const saved = await stats();
  assert.deepEqual(Object.keys(saved.days), [String(first.day)]);
  assert.equal(saved.days[first.day].firstScore, 500);
  assert.equal(saved.days[first.day].date, first.date);
  assert.deepEqual(saved.foundAnswers, { LC001: { common: ['fine'] } });
  assert.equal(saved.bestStreakFloor, days.length);

  const many = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [i + 1, guestDay(first, { day: i + 1 })]));
  await assert.rejects(merge({ days: many }), { code: 'too_large' });
  await assert.rejects(mergeGuestStats(at(noon(first), { season: season + 1 })), { code: 'old_season' });
  assert.deepEqual(await merge({ days: 'x', foundAnswers: [1] }), { ok: true, days: 0, answers: 0 });
  assert.equal(all('SELECT * FROM day_results').length, 1);
});

test("saved stats load back into the game, and other players' stay separate", async () => {
  const { save, stats, signUp, call } = await setUpPlayer();
  await save(first, round(first, 'common'));
  const saved = await stats();
  const loaded = normalizeImportedStats({ version: 4, ...saved });
  const { roundIds, ...record } = saved.days[first.day];
  assert.deepEqual(loaded.days[first.day], record);
  assert.deepEqual(loaded.foundAnswers, saved.foundAnswers);
  assert.equal(saved.username, NAME);

  const other = await signUp(NAME_2);
  assert.deepEqual((await call('stats', null, { token: other.token })).days, {});
});

test('the nightly clean-up removes scores from before a launch reset', async () => {
  const { save, db, all } = await setUpPlayer();
  await save(first, round(first, 'common'));
  await cleanUp(db, Date.now());
  assert.equal(all('SELECT * FROM day_results').length, 1);
  db.sqlite.exec(`UPDATE day_results SET season = ${season - 1}; UPDATE found_answers SET season = ${season - 1}`);
  await cleanUp(db, Date.now());
  assert.equal(all('SELECT * FROM day_results').length + all('SELECT * FROM found_answers').length, 0);
});

test('a first go only earns Obsurd from the day’s own challenge, and a replay from the one shown', async () => {
  const { save } = await setUpPlayer();
  // Any scheduled question with another challenge whose example isn't Obsurd for the day's own one
  const [{ entry, question, other }] = days.flatMap((day) => day.questions.flatMap((id) => {
    const asked = byId.get(id);
    const daily = withDayChallenge(asked, day.day);
    const found = getChallenges(asked).find(({ example }) => {
      const { points } = score(daily, example);
      return points > 0 && points < 100;
    });
    return found ? [{ entry: day, question: asked, other: found }] : [];
  }));
  const play = () => {
    const body = round(entry);
    const item = body.answers.find(({ questionId }) => questionId === question.id);
    Object.assign(item, { answer: other.example, challenge: other.text });
    return save(entry, body);
  };
  const first = await play();
  assert.ok(first.score > 0 && first.score < 100, String(first.score));
  assert.equal((await play()).score, 100);
});
