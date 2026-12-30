import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setUp, GAME } from './test-server.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const { season } = readJson('data/config.json');
const day = readJson('data/days.json')[0];

const createStore = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    dump: () => JSON.stringify([...items])
  };
};
globalThis.localStorage = createStore();
globalThis.sessionStorage = createStore();

const account = await import('../js/account.js');
const stats = await import('../js/stats.js');

let server;
let online;
let sent;
let tester;

// The game talks to the real server code through a pretend network
globalThis.fetch = async (url, { body, headers }) => {
  sent.push({ url, body });
  if (!online) throw new TypeError('offline');
  const { status, headers: _, ...reply } = await server.call(
    url.split('/api/')[1], body && JSON.parse(body),
    { token: headers.authorization?.slice(7), origin: GAME, tester }
  );
  return { ok: status === 200, json: async () => reply };
};

beforeEach(async () => {
  globalThis.localStorage = createStore();
  globalThis.sessionStorage = createStore();
  server = await setUp();
  online = true;
  sent = [];
  tester = undefined;
  stats.applySeason(season);
});

const password = 'correct horse';
const { generateUsername } = await import('../js/usernames.js');
const signUp = async (staySignedIn = false) => {
  const name = generateUsername();
  const code = await account.signUp({ username: name, password, staySignedIn, season });
  return { name, code };
};
const play = (answer = '') => {
  stats.recordRunStart({ day: day.day, date: day.date, questionIds: day.questions, isToday: false });
  return stats.recordRunComplete({
    day: day.day, date: day.date, score: 0, attemptNumber: 1, isToday: false,
    history: day.questions.map((id) => ({
      question: { id, type: 'x', strand: 'x', tier: 'x' }, answer, answerDisplay: answer,
      result: { rarity: 'miss', points: 0 }, timeTakenSec: 5
    }))
  });
};

test('an account is only kept in this tab unless the player stays signed in', async () => {
  await signUp(false);
  assert.ok(!localStorage.dump().includes('sessionToken":"'));
  assert.ok(stats.isAccountOpen());
  await account.logOut();
  await signUp(true);
  assert.ok(!sessionStorage.dump().includes('account'));
  globalThis.sessionStorage = createStore();
  assert.ok(stats.isAccountOpen());
});

test('the password and wrong answers never leave the device', async () => {
  await signUp();
  play('my real name is Sam');
  assert.equal(await account.sync({ season }), true);
  const all = JSON.stringify(sent);
  assert.ok(sent.some(({ url }) => url.endsWith('/rounds')));
  assert.ok(!all.includes(password) && !all.includes('Sam'));
});

test('a round played offline is sent later, once, and in the right account', async () => {
  await signUp();
  online = false;
  play();
  assert.equal(await account.sync({ season }), false);
  assert.equal(stats.loadPendingRounds().length, 1);
  online = true;
  await Promise.all([account.sync({ season }), account.sync({ season, reload: true })]);
  assert.equal(stats.loadPendingRounds().length, 0);
  assert.equal(sent.filter(({ url }) => url.endsWith('/rounds')).length, 2);
  assert.equal(stats.loadStats().days[day.day].completedRuns, 1);
  assert.equal(Object.keys(stats.loadGuestStats().days).length, 0);
});

test('logging out brings guest stats back and leaves nothing of the account', async () => {
  play();
  const guest = stats.loadStats();
  const { name } = await signUp(true);
  assert.equal(Object.keys(stats.loadStats().days).length, 0);
  await account.logOut();
  assert.deepEqual(stats.loadStats(), guest);
  assert.ok(!(localStorage.dump() + sessionStorage.dump()).includes(name));
});

test('guest stats move into an account only once they are safely saved', async () => {
  play();
  await signUp();
  assert.ok(account.getMergeableGuest(season));
  online = false;
  await assert.rejects(account.mergeGuest(season), { code: 'offline' });
  assert.ok(account.getMergeableGuest(season));
  online = true;
  await account.mergeGuest(season);
  assert.equal(account.getMergeableGuest(season), null);
  assert.equal(stats.loadStats().days[day.day].completed, true);
});

test('long guest histories are split without losing anything', () => {
  const days = Object.fromEntries(
    Array.from({ length: 60 }, (_, i) => [i + 1, { day: i + 1, completed: i !== 5 }])
  );
  const answers = Array.from({ length: 2300 }, (_, i) => `a${i}`);
  const parts = account.splitForMerge({ days, foundAnswers: { LC001: { rare: answers } }, bestStreakFloor: 3 });
  assert.equal(parts.length, 3);
  assert.ok(parts.every((part) => Object.keys(part.days).length <= 25));
  assert.equal(parts.flatMap((part) => Object.keys(part.days)).length, 59);
  assert.deepEqual(parts.flatMap((part) => part.foundAnswers.LC001?.rare ?? []), answers);
});

test('recover, change password and username, then delete', async () => {
  const { name, code } = await signUp();
  await account.logOut();
  await assert.rejects(account.logIn({ username: name, password: 'wrong one', season }), { code: 'wrong_login' });
  const next = 'another password';
  const newCode = await account.recover({ recoveryCode: code.toLowerCase(), password: next, season });
  assert.notEqual(newCode, code);
  // The code alone brings back a forgotten username
  assert.equal(stats.loadStats().playerName, name);
  await assert.rejects(account.changePassword({ password, newPassword: 'x'.repeat(9) }), { code: 'wrong_password' });
  await account.changePassword({ password: next, newPassword: password });
  const renamed = generateUsername();
  await account.changeUsername(renamed);
  await account.logOut();
  await account.logIn({ username: ` ${renamed.toLowerCase().replaceAll('-', ' ')} `, password, season });
  assert.equal(stats.loadStats().playerName, renamed);
  await assert.rejects(account.deleteAccount('wrong one'), { code: 'wrong_password' });
  await account.deleteAccount(password);
  assert.equal(stats.isAccountOpen(), false);
  assert.equal(server.all('SELECT * FROM players').length, 0);
});

test('an ended login keeps rounds until the same player logs back in', async () => {
  const { name } = await signUp();
  server.db.sqlite.exec('DELETE FROM sessions');
  play();
  await account.sync({ season });
  assert.ok(account.isLoginNeeded());
  assert.equal(account.getLoginState(), 'ended');
  assert.equal(stats.loadPendingRounds().length, 1);
  await account.logIn({ username: name, password, season });
  await account.sync({ season });
  assert.equal(stats.loadPendingRounds().length, 0);
  assert.equal(server.all('SELECT * FROM day_results').length, 1);
});

test('guest stats are offered until the player answers', async () => {
  const { name } = await signUp();
  assert.equal(account.isMergeOffered(season), false);
  await account.logOut();
  play();
  assert.equal(account.isMergeOffered(season), false);
  await account.logIn({ username: name, password, season });
  assert.equal(account.isMergeOffered(season), true);
  stats.keepGuestSeparate();
  assert.equal(account.isMergeOffered(season), false);
  await account.logOut();
  await account.logIn({ username: name, password, season });
  assert.equal(account.isMergeOffered(season), true);
});

test('a new season reaches guest stats while someone is logged in', async () => {
  play();
  await signUp();
  stats.applySeason(season + 1);
  assert.equal(stats.loadStats().season, season + 1);
  assert.deepEqual([stats.loadGuestStats().season, stats.loadGuestStats().days], [season + 1, {}]);
});

test('rounds say if the day was started here as a guest, even after a reset', async () => {
  stats.recordRunStart({ day: day.day, date: day.date, questionIds: day.questions, isToday: false });
  stats.resetLocalStats();
  await signUp();
  play();
  assert.equal(stats.loadPendingRounds()[0].guestTries, 1);
  await account.sync({ season });
  const [row] = server.all('SELECT board_first, board_tries FROM day_results');
  assert.deepEqual([row.board_first, row.board_tries], [null, 2]);
});

test('the game knows if someone is logged in', async () => {
  assert.equal(account.getLoginState(), 'out');
  await signUp();
  assert.equal(account.getLoginState(), 'in');
  online = false;
  await account.sync({ season, reload: true });
  assert.equal(account.getLoginState(), 'in', 'losing signal is not logging out');
  online = true;
  await account.logOut();
  assert.equal(account.getLoginState(), 'out');
});

test('Test Mode is only for the account named in Cloudflare, while it is logged in', async () => {
  const load = () => account.sync({ season, reload: true });
  assert.equal(account.canUseTestMode(), false);
  const { name } = await signUp();
  await load();
  assert.equal(account.canUseTestMode(), false, 'no name saved');
  tester = generateUsername();
  await load();
  assert.equal(account.canUseTestMode(), false, 'someone else');

  tester = ` ${name.toUpperCase().replaceAll('-', ' ')} `;
  await load();
  assert.equal(account.canUseTestMode(), true);
  assert.ok(!localStorage.dump().includes('isTester') && !sessionStorage.dump().includes('isTester'));

  await account.logOut();
  assert.equal(account.canUseTestMode(), false);
  await signUp();
  assert.equal(account.canUseTestMode(), false, 'the next person on this device');
  await load();
  assert.equal(account.canUseTestMode(), false);
});
