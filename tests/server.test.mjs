import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { config, days, questions, score } from './helpers.mjs';
import * as bundled from '../server/questions.js';
import { getUkTime, scoreRound } from '../server/rounds.js';
import { MIGRATIONS, updateSchema } from '../server/schema.js';

const schedule = [
  { day: 1, date: '2027-01-10', questions: ['LC001', 'NR001', 'GH001', 'VGH001', 'NG001'] },
  { day: 2, date: '2027-01-11', questions: ['CR001', 'CE001', 'V001', 'DE001', 'LR001'] }
];
const at = (iso) => ({ now: new Date(iso), schedule });
const byId = (id) => questions.find((q) => q.id === id);
const tileKey = (tile) => tile.id || tile.html;
const blank = (day) => ({
  day,
  answers: schedule[day - 1].questions.map((questionId) => ({ questionId, answer: '' }))
});
const withAnswer = (index, answer) => {
  const round = blank(1);
  Object.assign(round.answers[index], answer);
  return round;
};
const noon = at('2027-01-10T12:00:00Z');

test('the server has the same questions, days and points as the game', () => {
  assert.deepEqual(bundled.questions, questions);
  assert.deepEqual(bundled.days, days);
  assert.deepEqual(bundled.config, config);
});

test('every scheduled day can be scored', () => {
  for (const entry of days) {
    const answers = entry.questions.map((questionId) => ({ questionId, answer: '' }));
    const result = scoreRound({ day: entry.day, answers }, { now: new Date(`${entry.date}T12:00:00Z`) });
    assert.equal(result.ok, true, `day ${entry.day}`);
    assert.equal(result.score, 0);
  }
});

test('the server works out points itself and ignores any that are sent', () => {
  const tile = byId('GH001').tiles.find((t) => t.rarity === 'mathillion');
  const visual = byId('VGH001').tiles.find((t) => t.rarity === 'epic');
  const round = blank(1);
  round.score = 500;
  Object.assign(round.answers[0], { answer: 'zzzz', points: 100, rarity: 'mathillion' });
  Object.assign(round.answers[1], { answer: '4×9', timeTakenSec: 12.34 });
  Object.assign(round.answers[2], { answer: tileKey(tile) });
  Object.assign(round.answers[3], { answer: tileKey(visual) });
  const result = scoreRound(round, noon);
  assert.deepEqual(result.items.map((i) => i.points), [0, 10, 100, 85, 0]);
  assert.equal(result.score, 195);
  assert.equal(result.hitMathillion, true);
  assert.equal(result.items[1].timeTakenSec, 12.3);
  assert.equal(result.found.length, 3);
});

test('every tile in both grid hunts scores the same as in the game', () => {
  for (const question of questions.filter((q) => q.tiles && /grid_hunt/.test(q.type))) {
    const one = [{ day: 1, date: '2027-01-10', questions: [question.id] }];
    for (const tile of question.tiles) {
      const { items } = scoreRound(
        { day: 1, answers: [{ questionId: question.id, answer: tileKey(tile) }] },
        { now: noon.now, schedule: one }
      );
      assert.equal(items[0].rarity, score(question, tile).rarity, `${question.id} ${tileKey(tile)}`);
    }
  }
});

test('rejected answers are never returned to be saved', () => {
  const result = scoreRound(withAnswer(0, { answer: 'my name is Sam', timedOut: true }), noon);
  assert.equal(result.items[0].timedOut, true);
  assert.doesNotMatch(JSON.stringify(result), /Sam/);
});

test('a skipped question scores nothing even if an answer is sent', () => {
  const { score: total, items } = scoreRound(withAnswer(1, { answer: '4×9', skipped: true }), noon);
  assert.equal(total, 0);
  assert.equal(items[0].skipped, false);
  assert.equal(items[1].skipped, true);
});

test('odd or tampered rounds are refused', () => {
  const error = (round, options = noon) => scoreRound(round, options).error;
  assert.equal(error(null), 'unknown_day');
  assert.equal(error({ day: 99, answers: [] }), 'unknown_day');
  assert.equal(error({ day: '1', answers: [] }), 'unknown_day');
  assert.equal(error(blank(2)), 'day_not_open');
  assert.equal(error({ day: 1 }), 'wrong_questions');
  assert.equal(error({ day: 1, answers: [null, null, null, null, null] }), 'wrong_questions');
  assert.equal(error({ day: 1, answers: blank(1).answers.slice(1) }), 'wrong_questions');
  assert.equal(error({ day: 1, answers: blank(1).answers.reverse() }), 'wrong_questions');
  assert.equal(error(withAnswer(0, { answer: 'x'.repeat(201) })), 'bad_answer');
  assert.equal(error(withAnswer(0, { answer: { rarity: 'mathillion' } })), 'bad_answer');
  assert.equal(error(withAnswer(2, { answer: { rarity: 'mathillion' } })), 'bad_answer');
  assert.equal(scoreRound(withAnswer(2, { answer: 'not a tile' }), noon).score, 0);
  for (const timeTakenSec of [-1, NaN, '5', Infinity]) {
    assert.equal(scoreRound(withAnswer(0, { timeTakenSec }), noon).items[0].timeTakenSec, null);
  }
  assert.equal(scoreRound(withAnswer(0, { timeTakenSec: 9999 }), noon).items[0].timeTakenSec, 30);
});

test('days follow UK time, including summer time', () => {
  assert.equal(getUkTime(new Date('2027-01-10T23:59:00Z')).date, '2027-01-10');
  assert.deepEqual(getUkTime(new Date('2027-07-10T23:05:00Z')), { date: '2027-07-11', minutes: 5 });
  assert.deepEqual(getUkTime(new Date('2027-01-11T00:00:00Z')), { date: '2027-01-11', minutes: 0 });
});

test('a round counts as on time that day, or just after midnight if already started', () => {
  const onTime = (iso, startedAsToday) =>
    scoreRound({ ...blank(1), startedAsToday }, at(iso)).onTime;
  assert.equal(onTime('2027-01-10T23:59:00Z', true), true);
  assert.equal(onTime('2027-01-11T00:29:00Z', true), true);
  assert.equal(onTime('2027-01-11T00:29:00Z', false), false);
  assert.equal(onTime('2027-01-11T00:30:00Z', true), false);
  assert.equal(onTime('2027-01-12T00:05:00Z', true), false);
});

/** Just enough of Cloudflare's database interface to run the real SQL. */
function createDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    run: async () => sqlite.prepare(sql).run(...args),
    first: async () => sqlite.prepare(sql).get(...args) ?? null
  });
  const batch = async (statements) => {
    sqlite.exec('BEGIN');
    try {
      for (const statement of statements) await statement.run();
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  };
  return { sqlite, prepare, batch };
}

const count = (db, table) => db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('the database is set up once, and later steps are added on top', async () => {
  const db = createDb();
  assert.equal(await updateSchema(db), MIGRATIONS.length);
  assert.equal(await updateSchema(db), MIGRATIONS.length);
  const next = [...MIGRATIONS, ['CREATE TABLE extra (id INTEGER)']];
  assert.equal(await updateSchema(db, next), next.length);
  assert.equal(count(db, 'extra'), 0);
});

test('a step that fails leaves nothing behind', async () => {
  const db = createDb();
  await assert.rejects(updateSchema(db, [['CREATE TABLE half (id INTEGER)', 'NOT SQL']]));
  assert.throws(() => count(db, 'half'));
  assert.equal(count(db, 'schema_version'), 0);
});

test('new players are off the leaderboard, and deleting one deletes all their data', async () => {
  const db = createDb();
  await updateSchema(db);
  const run = (sql) => db.sqlite.exec(sql);
  for (const id of ['a', 'b']) {
    run(`INSERT INTO players (id, username, device_salt, server_salt, password_hash, created_at, last_login_at)
      VALUES ('${id}', 'Prime-Vector-100${id}', 's', 's', 'h', 1, 1)`);
    run(`INSERT INTO sessions VALUES ('t${id}', '${id}', 1, 2)`);
    run(`INSERT INTO day_results VALUES ('${id}', 1, 1, 50, 50, 0, 1, 1, '[]', 1, 1)`);
    run(`INSERT INTO found_answers VALUES ('${id}', 1, 'LC001', 'common', 'x')`);
  }
  assert.equal(db.sqlite.prepare('SELECT SUM(show_on_leaderboard) AS n FROM players').get().n, 0);
  assert.throws(() => run(`UPDATE players SET username = 'prime-vector-100A' WHERE id = 'b'`), /UNIQUE/);
  run(`DELETE FROM players WHERE id = 'a'`);
  for (const table of ['players', 'sessions', 'day_results', 'found_answers']) {
    assert.equal(count(db, table), 1, table);
  }
});

test('the health page reports a working, missing or broken database', async () => {
  const { default: server } = await import('../server/index.js');
  const check = async (env) => {
    const response = await server.fetch(new Request('https://example.com/api/health'), env);
    return [response.status, (await response.json()).database];
  };
  assert.deepEqual(await check({}), [503, 'not_connected']);
  const { error } = console;
  console.error = () => {};
  assert.deepEqual(await check({ DB: { prepare: () => { throw new Error('down'); } } }), [503, 'error']);
  console.error = error;
  assert.deepEqual(await check({ DB: createDb() }), [200, 'ok']);
});
