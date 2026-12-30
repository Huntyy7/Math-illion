import test from 'node:test';
import assert from 'node:assert/strict';
import { config, days, questions } from './helpers.mjs';
import { setUp } from './test-server.mjs';
import { SWEEP_FOUND } from '../js/scoring.js';
import { USERNAME_ADJECTIVES, USERNAME_NOUNS } from '../js/usernames.js';
import { getGuestPlace, getOrdinal, renderLastWeek } from '../js/leaderboardView.js';
import { getLeaderboard, getWeek, setJoined, updateDiscoveries } from '../server/leaderboard.js';
import { insertFound, mergeGuestStats, saveRound } from '../server/progress.js';
import { cleanUp } from '../server/accounts.js';

const { season } = config;
const byId = new Map(questions.map((q) => [q.id, q]));
const noon = (entry) => Date.parse(`${entry.date}T12:00:00Z`);
// Two days in the same week
const index = days.findIndex((d, i) => days[i + 1] && getWeek(d.date) === getWeek(days[i + 1].date));
const [first, second] = [days[index], days[index + 1]];
const LATER = noon(second);

const getAnswer = (question) => {
  const tile = question.tiles?.find(({ rarity }) => rarity === 'common');
  const entry = question.tiers?.common?.[0];
  return tile ? tile.id ?? tile.html : String(entry?.display ?? entry?.answer ?? entry ?? '');
};

/** A game with `right` common answers, so more right answers always means a higher score. */
const round = (entry, right, extra = {}) => ({
  season, roundId: crypto.randomUUID(), day: entry.day, startedAsToday: true,
  answers: entry.questions.map((questionId) => {
    // Some question types have no list of answers to choose from
    const answer = getAnswer(byId.get(questionId));
    return { questionId, answer: answer && right-- > 0 ? answer : '' };
  }),
  ...extra
});

async function setUpBoard() {
  const { db, signUp, all } = await setUp();
  let count = 0;
  const addPlayer = async ({ join = true } = {}) => {
    const username = `${USERNAME_ADJECTIVES[0]}-${USERNAME_NOUNS[0]}-${2000 + count++}`;
    const { token } = await signUp(username);
    const player = {
      username, token,
      play: (entry, right, extra, now = noon(entry)) =>
        saveRound({ db, token, now, body: round(entry, right, extra) }),
      join: (value) => setJoined({ db, token, now: LATER, body: { join: value } }),
      merge: (entry) => mergeGuestStats({
        db, token, now: LATER,
        body: {
          season,
          days: { [entry.day]: { day: entry.day, date: entry.date, attempts: 1, completedRuns: 1, completed: true, onTime: true, firstScore: 500, bestScore: 500 } }
        }
      })
    };
    if (join) await player.join(true);
    return player;
  };
  const board = (type, entry, player, now = LATER) =>
    getLeaderboard({
      db, now, token: player?.token ?? '',
      query: new URLSearchParams(type === 'week' ? { type, week: getWeek(entry.date) } : { type, day: entry.day })
    });
  const names = async (...args) => (await board(...args)).entries.map(({ place, username }) => [place, username]);
  return { db, all, addPlayer, board, names };
}

test('only players who joined appear, and leaving hides them', async () => {
  const { addPlayer, names, board } = await setUpBoard();
  const a = await addPlayer();
  const b = await addPlayer({ join: false });
  await a.play(first, 1);
  await b.play(first, 5);
  assert.deepEqual(await names('first', first), [[1, a.username]]);
  const hidden = await board('first', first, b);
  assert.deepEqual([hidden.isJoined, hidden.you.place], [false, 1]);
  assert.equal((await board('first', first, a)).you.place, 1);
  await b.join(true);
  assert.deepEqual(await names('first', first), [[1, b.username], [2, a.username]]);
  await b.join(false);
  assert.deepEqual(await names('first', first), [[1, a.username]]);
  assert.deepEqual(await board('first', first), {
    isLoggedIn: false, isJoined: false, you: null,
    entries: [{ ...(await board('first', first)).entries[0], isYou: false }]
  });
});

test('replays only change the best score, and equal bests go to fewer tries', async () => {
  const { addPlayer, board, names } = await setUpBoard();
  const [a, b, c] = [await addPlayer(), await addPlayer(), await addPlayer()];
  await a.play(first, 0); await a.play(first, 0); await a.play(first, 5);
  await b.play(first, 0); await b.play(first, 5); await b.play(first, 5); await b.play(first, 2);
  await c.play(first, 3);
  assert.deepEqual(await names('best', first), [[1, b.username], [2, a.username], [3, c.username]]);
  assert.deepEqual((await board('best', first)).entries.map(({ tries }) => tries), [2, 3, 1]);
  assert.equal((await board('best', first, a)).you.place, 2);
  const firsts = await board('first', first);
  assert.deepEqual(firsts.entries.map(({ place }) => place), [1, 2, 2]);
  assert.equal(firsts.entries[0].username, c.username);
});

test('a previous day still counts, marked as late, but not for the week', async () => {
  const { addPlayer, board } = await setUpBoard();
  const [a, b] = [await addPlayer(), await addPlayer()];
  await a.play(first, 2);
  await a.play(second, 3);
  await b.play(first, 5, { startedAsToday: false }, LATER);
  const { entries } = await board('first', first);
  assert.deepEqual(entries.map((e) => [e.username, e.onTime]), [[b.username, 0], [a.username, 1]]);
  const week = await board('week', first, b);
  assert.equal(week.you, null);
  assert.deepEqual(week.entries.map((e) => [e.username, e.games]), [[a.username, 2]]);
  const scores = [await board('first', first, a), await board('first', second, a)].map(({ you }) => you.score);
  assert.equal(week.entries[0].score, scores[0] + scores[1]);
});

test('claiming to have played on time does not fool the leaderboard', async () => {
  const { addPlayer, board } = await setUpBoard();
  const a = await addPlayer();
  await a.play(first, 5, { startedAsToday: true }, LATER + 86400000);
  assert.equal((await board('first', first)).entries[0].onTime, 0);
  assert.equal((await board('week', first)).entries.length, 0);
});

test('a day seen as a guest only counts for best score, with the guest tries added', async () => {
  const { addPlayer, board, names } = await setUpBoard();
  const [kept, merged] = [await addPlayer(), await addPlayer()];
  await kept.play(first, 4, { guestTries: 2 });
  await merged.merge(first);
  assert.deepEqual(await names('best', first), [[1, kept.username]]);
  await merged.play(first, 3, { guestTries: 1 });
  for (const type of ['first', 'week']) assert.deepEqual(await names(type, first), []);
  const best = await board('best', first);
  assert.deepEqual(best.entries.map((e) => [e.username, e.tries]), [[kept.username, 3], [merged.username, 2]]);
  assert.ok(best.entries.every(({ score }) => score < 500));
  for (const guestTries of [-1, 1.5, '1', null, 1001]) {
    await assert.rejects(kept.play(first, 1, { guestTries }), { code: 'bad_request' });
  }
});

test('replaying a merged day counts even with a score of 0', async () => {
  const { addPlayer, board } = await setUpBoard();
  const a = await addPlayer();
  await a.merge(first);
  await a.play(first, 0);
  assert.equal((await board('best', first, a)).you.score, 0);
});

test('the board stops at 20, but players still see their own place', async () => {
  const { addPlayer, board } = await setUpBoard();
  for (let i = 0; i < 21; i++) await (await addPlayer()).play(first, 2);
  const last = await addPlayer();
  await last.play(first, 1);
  const { entries, you } = await board('first', first, last);
  assert.equal(entries.length, 20);
  assert.ok(entries.every(({ place, isYou }) => place === 1 && !isYou));
  assert.equal(you.place, 22);
});

test('future days and made-up boards are refused, and old weeks are cleaned up', async () => {
  const { db, all, addPlayer, board } = await setUpBoard();
  await assert.rejects(board('first', second, null, noon(first)), { code: 'day_not_open' });
  await assert.rejects(board('first', { day: 99999 }), { code: 'unknown_day' });
  await assert.rejects(board('week', { date: '2020-01-01' }), { code: 'unknown_week' });
  for (const type of ['all', 'toString', '']) await assert.rejects(board(type, first), { code: 'bad_request' });
  const a = await addPlayer();
  await a.play(first, 1);
  db.sqlite.exec('UPDATE week_totals SET season = 0');
  await cleanUp(db, LATER);
  assert.equal(all('SELECT * FROM week_totals').length, 0);
});

test('places read naturally, and a guest place is worked out from the public board', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(getOrdinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '111th']);
  const entries = [{ score: 300, tries: 0 }, { score: 200, tries: 0 }];
  assert.equal(getGuestPlace([], { score: 0 }), 1);
  assert.equal(getGuestPlace(entries, { score: 300 }), 1);
  assert.equal(getGuestPlace(entries, { score: 250 }), 2);
  assert.equal(getGuestPlace([{ score: 300, tries: 2 }], { score: 300, tries: 5 }), 2);
  assert.equal(getGuestPlace(Array(20).fill({ score: 300, tries: 0 }), { score: 1 }), null);
});

test('this week’s board names last week’s winners, but only players who joined', async () => {
  const { addPlayer, board } = await setUpBoard();
  const today = days.find((d) => getWeek(d.date) > getWeek(first.date));
  const now = noon(today);
  const lastWeek = async () => (await board('week', today, null, now)).lastWeek;
  assert.equal(await lastWeek(), null);

  const [a, b, hidden, zero] = [await addPlayer(), await addPlayer(), await addPlayer({ join: false }), await addPlayer()];
  await zero.play(first, 0);
  assert.equal(await lastWeek(), null, 'a score of 0 never wins');
  await a.play(first, 2);
  await hidden.play(first, 5);
  const { score, usernames } = await lastWeek();
  assert.deepEqual(usernames, [a.username]);
  assert.equal(score, (await board('week', first, null, now)).entries[0].score);
  await b.play(first, 2);
  assert.deepEqual((await lastWeek()).usernames.sort(), [a.username, b.username].sort());
  assert.ok(!('lastWeek' in await board('week', first, null, now)), 'earlier weeks don’t show it');
});

test('the winner line reads naturally however many tie', () => {
  const read = (...usernames) => renderLastWeek({ usernames, score: 900 }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.equal(renderLastWeek(null), '');
  assert.match(read('A'), /winner A with 900 points/);
  assert.match(read('A', 'B'), /winners A and B with/);
  assert.match(read('A', 'B', 'C'), /A , B and C with/);
  assert.match(read('A', 'B', 'C', 'D'), /4 players tied with 900/);
  assert.doesNotMatch(renderLastWeek({ usernames: ['<b>'], score: 1 }), /<b>/);
});

test('discoveries count each rarity once a question, and only from answers the server scored', async () => {
  const { db, all, addPlayer, board } = await setUpBoard();
  const player = await addPlayer();
  const pick = (id, rarity, n = 0) => {
    const { tiles, tiers } = byId.get(id);
    const list = tiles ? tiles.filter((tile) => tile.rarity === rarity).map((tile) => tile.id ?? tile.html) : tiers[rarity];
    return String(list[n]?.display ?? list[n]?.answer ?? list[n]);
  };
  const LISTED = ['category_recall', 'letter_constraint', 'grid_hunt'];
  const entry = days.find((d) => d.questions.some((id) => LISTED.includes(byId.get(id).type)));
  const id = entry.questions.find((item) => LISTED.includes(byId.get(item).type));
  const play = (answer) => saveRound({
    db, token: player.token, now: noon(entry),
    body: {
      season, roundId: crypto.randomUUID(), day: entry.day, startedAsToday: true,
      answers: entry.questions.map((questionId) => ({ questionId, answer: questionId === id ? answer : '' }))
    }
  });
  const mine = async () => {
    const { you } = await board('discoveries', entry, player);
    return you && [you.score, you.obsurd];
  };

  await mergeGuestStats({
    db, token: player.token, now: LATER, body: { season, days: {}, foundAnswers: { [id]: { rare: [pick(id, 'rare')] } } }
  });
  assert.equal(await mine(), null, 'copied from guest play');
  await play(pick(id, 'common'));
  assert.deepEqual(await mine(), [1, 0]);
  await play(pick(id, 'common', 1));
  assert.deepEqual(await mine(), [1, 0], 'a second Common');
  await play(pick(id, 'mathillion'));
  assert.deepEqual(await mine(), [2, 1]);
  await play(pick(id, 'rare'));
  assert.deepEqual(await mine(), [3, 1], 'found again, but checked this time');
  assert.equal(all('SELECT * FROM found_answers').length, 4);
});

test('discovery ties go to more Obsurd answers, and only players who joined appear', async () => {
  const { db, addPlayer, board } = await setUpBoard();
  const people = [await addPlayer(), await addPlayer(), await addPlayer(), await addPlayer({ join: false })];
  for (const [i, [total, obsurd]] of [[5, 1], [5, 3], [5, 1], [9, 2]].entries()) {
    db.sqlite.prepare(`INSERT INTO discovery_totals SELECT id, ?, ?, ? FROM players WHERE username = ?`)
      .run(season, total, obsurd, people[i].username);
  }
  const { entries } = await board('discoveries', first);
  assert.deepEqual(entries.map(({ place, score, obsurd }) => [place, score, obsurd]), [[1, 5, 3], [2, 5, 1], [2, 5, 1]]);
  assert.equal(entries[0].username, people[1].username);
  assert.equal((await board('discoveries', first, people[0])).you.place, 2);
  const hidden = await board('discoveries', first, people[3]);
  assert.deepEqual([hidden.isJoined, hidden.you.place], [false, 1]);
});

test('Clean Sweep and changing challenges keep their best result, and count properly', async () => {
  const { db, all, addPlayer } = await setUpBoard();
  const { username } = await addPlayer();
  const { id } = db.sqlite.prepare('SELECT id FROM players WHERE username = ?').get(username);
  const save = (...found) => db.batch([insertFound(db, id, found, { isChecked: true }), updateDiscoveries(db, id)]);
  const total = () => ({ ...all('SELECT total, obsurd FROM discovery_totals')[0] });
  const sweep = (rarity) => ({ questionId: 'CS001', rarity, answer: SWEEP_FOUND });
  await save(sweep('uncommon'));
  assert.deepEqual(total(), { total: 2, obsurd: 0 });
  await save(sweep('epic'));
  await save(sweep('common'));
  assert.deepEqual(total(), { total: 4, obsurd: 0 });
  assert.equal(all('SELECT rarity FROM found_answers')[0].rarity, 'epic');
  // The same answer under a different challenge isn't another discovery, even with a space in it
  await save({ questionId: 'DE002', rarity: 'epic', answer: '8×8' });
  await save({ questionId: 'DE002', rarity: 'mathillion', answer: '8 × 8' });
  assert.deepEqual(total(), { total: 5, obsurd: 1 });
});
