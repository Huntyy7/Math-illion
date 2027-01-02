import test from 'node:test';
import assert from 'node:assert/strict';
import { config, days, questions } from './helpers.mjs';
import { NAME, NAME_2, setUp } from './test-server.mjs';
import { addToTotals } from '../server/totals.js';
import { renderHome } from '../js/renderers.js';
import { areTotalsOn, getGains, sendTotals, setTotals } from '../js/totals.js';
import { getAverageBest, renderTotals, summarise } from '../js/totalsView.js';

const [entry] = days;
const now = Date.parse(`${entry.date}T12:00:00Z`);
const item = (questionId, rarity, extra = {}) => ({ questionId, rarity, timeTakenSec: 10, ...extra });
const game = (rarity = 'common', extra = {}) => ({
  season: config.season, day: entry.day, isFirstTry: true, isNewPlayer: true,
  items: entry.questions.map((id) => item(id, rarity)), ...extra
});
const send = (db, body, at = now) => addToTotals({ db, body, now: at, network: '1.1.1.1' });

test('finished games are added together, and nothing says who played', async () => {
  const { db, all } = await setUp();
  await send(db, game('common'));
  await send(db, game('miss', { isNewPlayer: false, items: entry.questions.map((id, i) => item(id, 'miss', { skipped: i === 0, timedOut: i === 1 })) }));
  await send(db, game('mathillion', { isFirstTry: false, isNewPlayer: false }));

  assert.deepEqual({ ...all('SELECT * FROM date_totals')[0] }, {
    season: config.season, date: entry.date, games: 3, first_games: 2, first_score: 50, new_players: 1
  });
  const row = (i, first) => all(`SELECT * FROM question_totals WHERE question_id = '${entry.questions[i]}' AND is_first = ${first}`)[0];
  assert.deepEqual([row(0, 1).played, row(0, 1).common, row(0, 1).miss, row(0, 1).skipped, row(0, 1).seconds, row(0, 1).timed], [2, 1, 1, 1, 10, 1]);
  assert.equal(row(1, 1).timed_out, 1);
  assert.deepEqual([row(0, 0).played, row(0, 0).mathillion], [1, 1]);
  for (const table of ['question_totals', 'date_totals', 'day_totals']) {
    const columns = all(`PRAGMA table_info(${table})`).map(({ name }) => name).join();
    assert.doesNotMatch(columns, /player_id|username|answer|network/);
  }
});

test('best scores can be averaged from first tries and what replays added', async () => {
  const { db, all } = await setUp();
  const replay = (rarity, gains, extra = {}) => game(rarity, {
    isFirstTry: false, isNewPlayer: false, items: entry.questions.map((id, i) => item(id, rarity, { gain: gains[i] })), ...extra
  });
  // One player goes from 50 to 300 to 425, and another stays on 300
  await send(db, game('common'));
  await send(db, game('rare'));
  await send(db, replay('rare', [50, 50, 50, 50, 50], { isSecondTry: true }));
  await send(db, replay('epic', [25, 25, 25, 25, 25]));
  const expected = { season: config.season, day: entry.day, first_games: 2, first_score: 350, replays: 2, replayers: 1, gain: 375 };
  assert.deepEqual({ ...all('SELECT * FROM day_totals')[0] }, expected);
  const rows = all(`SELECT * FROM question_totals WHERE question_id = '${entry.questions[0]}'`);
  assert.equal(getAverageBest(rows, config.rarityMeta), 73);

  // Impossible gains, a game that got worse, and a first try add nothing
  for (const gains of [[61, 0, 0, 0, 0], [-41, 50, 0, 0, 0], [0.5, 0, 0, 0, 0], ['9', 0, 0, 0, 0], [-10, 0, 0, 0, 0], []]) {
    await send(db, replay('rare', gains));
  }
  await send(db, replay('rare', [50, 50, 50, 50, 50], { isFirstTry: true }));
  assert.equal(all('SELECT gain FROM day_totals')[0].gain, 375);
  await send(db, replay('rare', [60, 60, -40, 0, 0]));
  assert.equal(all('SELECT gain FROM day_totals')[0].gain, 455);
});

test('a replay only sends gains when it beats the best game', () => {
  const play = (...points) => points.map((n, i) => ({ question: { id: `Q${i}` }, result: { points: n } }));
  const best = [{ questionId: 'Q0', points: 60 }, { questionId: 'Q1', points: 10 }];
  assert.deepEqual(getGains(play(30, 85), best), [-30, 75]);
  assert.deepEqual(getGains(play(60, 10), best), [0, 0]);
  assert.deepEqual(getGains(play(30, 10), best), [0, 0]);
  assert.deepEqual(getGains(play(30, 10), null), [0, 0]);
});

test('games count where the day has already started, ahead of the UK', async () => {
  const { db, all } = await setUp();
  const start = Date.parse(`${entry.date}T00:00:00Z`);
  const hours = 60 * 60 * 1000;
  await assert.rejects(send(db, game(), start - 14 * hours - 1), { code: 'day_not_open' });
  await send(db, game(), start - 14 * hours);
  await send(db, game(), start - 8 * hours);
  assert.equal(all('SELECT SUM(games) AS games FROM date_totals')[0].games, 2);
});

test('made-up results are refused', async () => {
  const { db, all } = await setUp();
  const refused = (body, error, at) => assert.rejects(send(db, body, at), (e) => e.code === error);
  await refused(game('common', { season: config.season - 1 }), 'old_season');
  await refused(game('common', { day: 9999 }), 'day_not_open');
  await refused(game(), 'day_not_open', now - 2 * 86400000);
  await refused(game('constructor'), 'bad_request');
  await refused(game('common', { items: [] }), 'bad_request');
  await refused(game('common', { items: entry.questions.map(() => item('XX999', 'common')) }), 'bad_request');
  assert.equal(all('SELECT * FROM date_totals').length, 0);
  await send(db, game('common', { items: entry.questions.map((id) => item(id, 'common', { timeTakenSec: 1e9 })) }));
  assert.ok(all('SELECT MAX(seconds) AS most FROM question_totals')[0].most <= 600);
});

test('only the owner can see the totals', async () => {
  const { call, signUp } = await setUp();
  const { token } = await signUp(NAME);
  const { token: other } = await signUp(NAME_2);
  assert.equal((await call('totals')).status, 401);
  assert.equal((await call('totals', null, { token: other, tester: NAME })).status, 404);
  assert.equal((await call('totals', null, { token })).status, 404);
  const reply = await call('totals', null, { token, tester: NAME });
  assert.deepEqual([reply.status, reply.dates, reply.questions, reply.days], [200, [], [], []]);
});

test('the browser sends results only, counts a player once, and stops when turned off', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    sent.push({ body: JSON.parse(options.body), headers: options.headers });
    return new Response('{"ok":true}');
  };
  try {
    const history = [{ question: { id: 'CR001' }, answer: 'my secret', answerDisplay: 'my secret', result: { rarity: 'epic', points: 85 }, timeTakenSec: 4 }];
    const play = () => sendTotals({ season: 1, day: 1, tryNumber: 1, previousBest: null, history });
    await play();
    await play();
    assert.deepEqual(sent.map(({ body }) => body.isNewPlayer), [true, false]);
    assert.doesNotMatch(JSON.stringify(sent), /secret|authorization|player(Id|Name)/i);
    setTotals(false);
    assert.equal(areTotalsOn(), false);
    await play();
    assert.equal(sent.length, 2);
    setTotals(true);
    await play();
    assert.equal(sent.length, 3);
    globalThis.localStorage.setItem = () => { throw new Error('blocked'); };
    await play();
    assert.equal(sent.length, 3, 'nothing is sent if a choice could not be saved');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the homepage explains the totals and has a switch', () => {
  const home = (isTotalsOn) => renderHome({ stats: { days: {} }, todayDay: entry, isTotalsOn });
  assert.match(home(true), /added to anonymous totals[\s\S]*data-on="false">Turn off/);
  assert.match(home(false), /aren’t added[\s\S]*data-on="true">Turn on/);
  assert.doesNotMatch(home(true), /show-totals/);
});

test('the totals page puts the hardest first', () => {
  const zero = { common: 0, uncommon: 0, rare: 0, epic: 0, mathillion: 0, miss: 0, skipped: 0, timed_out: 0, seconds: 0, timed: 0 };
  const hard = { ...zero, question_id: 'CR001', is_first: 1, played: 10, miss: 8, skipped: 3, timed_out: 1, common: 2, seconds: 70, timed: 7 };
  const easy = { ...zero, question_id: 'NG001', is_first: 1, played: 10, mathillion: 10 };
  assert.deepEqual(summarise([hard], config.rarityMeta), {
    played: 10, points: 2, missed: '40%', skipped: '30%', timedOut: '10%', top: '0%', seconds: 10
  });
  const html = renderTotals({ dates: [], questions: [easy, hard] }, {
    questionMap: new Map(questions.map((q) => [q.id, q])), typeNames: {}, rarityMeta: config.rarityMeta
  });
  assert.ok(html.indexOf('category_recall') < html.indexOf('number_gen'));
  assert.ok(html.indexOf('CR001') < html.indexOf('NG001'));
});

test('the totals page shows how often days are replayed, and can switch to replays', () => {
  const zero = { uncommon: 0, rare: 0, epic: 0, mathillion: 0, miss: 0, skipped: 0, timed_out: 0, seconds: 0, timed: 0 };
  const data = {
    dates: [{ date: '2027-01-01', games: 50, first_games: 40, first_score: 8000, new_players: 30 }],
    days: [{ day: 7, first_games: 40, first_score: 8000, replays: 10, replayers: 6, gain: 800 }],
    questions: [
      { ...zero, question_id: 'CR001', is_first: 1, played: 40, common: 40, gain: 0 },
      { ...zero, question_id: 'NG001', is_first: 0, played: 10, common: 10, gain: 0 }
    ]
  };
  const show = (scope) => renderTotals(data, { questionMap: new Map(questions.map((q) => [q.id, q])), typeNames: {}, rarityMeta: config.rarityMeta }, scope);
  const first = show();
  assert.match(first, /Games that are replays<\/th><td>20%/);
  assert.match(first, /Day\u00a07<\/th><td>40<\/td><td>6 \(15%\)<\/td><td>10<\/td><td>200<\/td><td>220</);
  assert.match(first, />CR001</);
  assert.doesNotMatch(first, />NG001</);
  assert.match(show('replays'), />NG001</);
  assert.doesNotMatch(show('replays'), />CR001</);
});
