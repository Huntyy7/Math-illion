import test from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from './db.mjs';
import server from '../server/index.js';
import { cleanUp, requirePlayer } from '../server/accounts.js';
import { updateSchema } from '../server/schema.js';
import { USERNAME_ADJECTIVES, USERNAME_NOUNS } from '../js/usernames.js';

const DAY = 86400000;
const PASSWORD = 'ab'.repeat(32);
const OTHER = 'cd'.repeat(32);
const SALT = '12'.repeat(16);
const NAME = `${USERNAME_ADJECTIVES[0]}-${USERNAME_NOUNS[0]}-1234`;
const NAME_2 = `${USERNAME_ADJECTIVES[1]}-${USERNAME_NOUNS[1]}-5678`;
const GAME = 'https://huntyy7.github.io';

async function setUp() {
  const db = createDb();
  await updateSchema(db);
  const call = async (path, body, { token, ip = '1.1.1.1', open = 'yes', method = body ? 'POST' : 'GET', origin } = {}) => {
    const response = await server.fetch(
      new Request(`https://example.com/api/${path}`, {
        method,
        headers: {
          'cf-connecting-ip': ip,
          ...(token && { authorization: `Bearer ${token}` }),
          ...(origin && { origin })
        },
        body: body && JSON.stringify(body)
      }),
      { DB: db, SIGN_UPS_OPEN: open }
    );
    const text = await response.text();
    return { status: response.status, headers: response.headers, ...(text ? JSON.parse(text) : {}) };
  };
  const signUp = (username = NAME, extra = {}) =>
    call('signup', { username, authKey: PASSWORD, deviceSalt: SALT, ...extra });
  const logIn = (authKey = PASSWORD, extra = {}, options) =>
    call('login', { username: NAME, authKey, ...extra }, options);
  const all = (sql) => db.sqlite.prepare(sql).all();
  return { db, call, signUp, logIn, all };
}

test('sign up, log in from another device, and log out', async () => {
  const { call, signUp, logIn } = await setUp();
  const first = await signUp();
  assert.equal(first.status, 200);
  assert.match(first.recoveryCode, /^([2-9A-HJKMNP-TV-Z]{5}-){3}[2-9A-HJKMNP-TV-Z]{5}$/);
  assert.equal((await call('account', null, { token: first.token })).showOnLeaderboard, false);

  assert.equal((await call('salt', { username: ` ${NAME.toLowerCase()} ` })).deviceSalt, SALT);
  const second = await logIn();
  assert.notEqual(second.token, first.token);
  await call('logout', {}, { token: first.token });
  assert.equal((await call('account', null, { token: first.token })).error, 'not_logged_in');
  assert.equal((await call('account', null, { token: second.token })).username, NAME);
  await logIn();
  await call('logout-everywhere', {}, { token: second.token });
  assert.equal((await call('account', null, { token: second.token })).status, 401);
});

test('nothing secret is stored as it was sent', async () => {
  const { signUp, all, call } = await setUp();
  const { token, recoveryCode } = await signUp(NAME, {}, { ip: '203.0.113.9' });
  await call('login', { username: NAME, authKey: PASSWORD }, { ip: '203.0.113.9' });
  const stored = JSON.stringify(
    ['players', 'sessions', 'login_attempts'].map((table) => all(`SELECT * FROM ${table}`))
  );
  for (const secret of [PASSWORD, token, recoveryCode, recoveryCode.replaceAll('-', ''), '203.0.113.9']) {
    assert.ok(!stored.includes(secret), secret);
  }
});

test('only generated usernames, and each only once', async () => {
  const { signUp, call } = await setUp();
  for (const name of ['Jordan', '<b>x</b>', '', 5, null, `${NAME}5`]) {
    assert.equal((await signUp(name)).status, 400, String(name));
  }
  const { token } = await signUp();
  assert.equal((await signUp(NAME.toUpperCase())).error, 'username_taken');
  await signUp(NAME_2);
  assert.equal((await call('username', { username: NAME_2 }, { token })).error, 'username_taken');
  assert.equal((await call('username', { username: 'Jordan' }, { token })).error, 'bad_username');
  const next = NAME.replace('1234', '4321');
  assert.equal((await call('username', { username: next }, { token })).username, next);
});

test('two people taking the same name at once leaves one account', async () => {
  const { signUp, all, db } = await setUp();
  await signUp();
  // Hide the existing account from the first check, as if both arrived together
  const { prepare } = db;
  let hidden = false;
  db.prepare = (sql) => {
    if (!hidden && sql.startsWith('SELECT * FROM players')) {
      hidden = true;
      return { bind: () => ({ first: async () => null }) };
    }
    return prepare(sql);
  };
  assert.equal((await signUp()).error, 'username_taken');
  assert.equal(all('SELECT * FROM players').length, 1);
});

test('wrong and unknown logins look the same', async () => {
  const { signUp, logIn, call } = await setUp();
  await signUp();
  const wrong = await logIn(OTHER);
  const unknown = await logIn(OTHER, { username: NAME_2 });
  assert.deepEqual([wrong.status, wrong.error], [unknown.status, unknown.error]);
  const fake = await call('salt', { username: NAME_2 });
  assert.match(fake.deviceSalt, /^[0-9a-f]{32}$/);
  assert.equal((await call('salt', { username: NAME_2.toLowerCase() })).deviceSalt, fake.deviceSalt);
});

test('guessing is stopped after 10 tries, then allowed again later', async () => {
  const { signUp, logIn, db } = await setUp();
  await signUp();
  for (let i = 0; i < 10; i++) assert.equal((await logIn(OTHER, {}, { ip: `9.9.9.${i}` })).status, 403);
  assert.equal((await logIn()).error, 'too_many_attempts');
  db.sqlite.exec('UPDATE login_attempts SET resets_at = 1');
  assert.equal((await logIn()).status, 200);
  for (let i = 0; i < 12; i++) assert.equal((await logIn()).status, 200, 'logging in clears the count');
});

test('a class on one network can all sign up, but not endlessly', async () => {
  const { signUp } = await setUp();
  const make = (i) => signUp(NAME.replace('1234', String(1000 + i)));
  for (let i = 0; i < 200; i++) assert.equal((await make(i)).status, 200);
  assert.equal((await make(200)).error, 'too_many_attempts');
});

test('a recovery code works once, sets a new password and logs out other devices', async () => {
  const { signUp, logIn, call } = await setUp();
  const { token, recoveryCode } = await signUp();
  const recover = (code) =>
    call('recover', { username: NAME, recoveryCode: code, authKey: OTHER, deviceSalt: '34'.repeat(16) });
  for (const bad of ['', null, 'AAAAA-AAAAA-AAAAA-AAAAA']) assert.equal((await recover(bad)).status, 403);
  const result = await recover(recoveryCode.toLowerCase().replaceAll('-', ' '));
  assert.equal(result.status, 200);
  assert.notEqual(result.recoveryCode, recoveryCode);
  assert.equal((await recover(recoveryCode)).error, 'wrong_recovery');
  assert.equal((await call('account', null, { token })).status, 401);
  assert.equal((await call('account', null, { token: result.token })).status, 200);
  assert.equal((await logIn()).status, 403);
  assert.equal((await logIn(OTHER)).status, 200);
});

test('changing the password needs the old one and logs out other devices', async () => {
  const { signUp, logIn, call } = await setUp();
  const { token } = await signUp();
  const other = await logIn();
  const change = (authKey) =>
    call('password', { authKey, newAuthKey: OTHER, deviceSalt: '34'.repeat(16) }, { token });
  assert.equal((await change(OTHER)).error, 'wrong_password');
  assert.equal((await change(PASSWORD)).status, 200);
  assert.equal((await call('account', null, { token })).status, 200);
  assert.equal((await call('account', null, { token: other.token })).status, 401);
  assert.equal((await logIn()).status, 403);
  assert.equal((await logIn(OTHER)).status, 200);
});

test('players can download their data, and only their own', async () => {
  const { signUp, call, db, all } = await setUp();
  const { token } = await signUp();
  await signUp(NAME_2);
  for (const { id, username } of all('SELECT id, username FROM players')) {
    db.sqlite.exec(`INSERT INTO day_results VALUES ('${id}', 1, 1, 50, 60, 0, 1, 1, '["${username}"]', 1, 1)`);
    db.sqlite.exec(`INSERT INTO found_answers VALUES ('${id}', 1, 'LC001', 'common', '${username}')`);
  }
  const data = await call('account/data', null, { token });
  assert.equal(data.account.username, NAME);
  assert.deepEqual(data.days.map((d) => d.details), [[NAME]]);
  assert.deepEqual(data.foundAnswers.map((f) => f.answer), [NAME]);
  assert.equal(data.logins.length, 1);
  assert.doesNotMatch(JSON.stringify(data), /hash|salt/i);
  assert.equal((await call('account/data')).status, 401);
});

test('deleting an account needs the password and removes everything', async () => {
  const { signUp, call, all } = await setUp();
  const { token } = await signUp();
  assert.equal((await call('account/delete', { authKey: OTHER }, { token })).status, 403);
  assert.equal((await call('account/delete', { authKey: PASSWORD }, { token })).status, 200);
  assert.equal(all('SELECT * FROM players').length + all('SELECT * FROM sessions').length, 0);
  assert.equal((await signUp()).status, 200, 'the name can be used again');
});

test('logins end after 12 hours, or 60 days of not playing if staying signed in', async () => {
  const { db, signUp, logIn } = await setUp();
  const start = Date.now();
  const short = await signUp();
  const long = await logIn(PASSWORD, { staySignedIn: true });
  const works = (token, after) =>
    requirePlayer({ db, token, now: start + after }).then(() => true, () => false);
  assert.equal(await works(short.token, DAY / 2 - 60000), true);
  assert.equal(await works(short.token, DAY / 2 + 60000), false);
  assert.equal(await works(long.token, 59 * DAY), true);
  assert.equal(await works(long.token, 118 * DAY), true, 'playing renews it');
  assert.equal(await works(long.token, 179 * DAY), false);
});

test('the nightly clean-up deletes accounts unused for 24 months and nothing newer', async () => {
  const { db, signUp, all } = await setUp();
  await signUp();
  await signUp(NAME_2);
  const now = Date.parse('2029-03-01T03:00:00Z');
  const set = (name, iso) =>
    db.sqlite.exec(`UPDATE players SET last_login_at = ${Date.parse(iso)} WHERE username = '${name}'`);
  set(NAME, '2027-03-01T02:59:00Z');
  set(NAME_2, '2027-03-01T03:01:00Z');
  await cleanUp(db, now);
  assert.deepEqual(all('SELECT username FROM players').map((p) => p.username), [NAME_2]);
  assert.equal(all('SELECT * FROM sessions').length, 0);
  assert.equal(all('SELECT * FROM login_attempts').length, 0);
});

test('only the game site can read replies, and odd requests are refused', async () => {
  const { call } = await setUp();
  const allowed = async (origin, options) =>
    (await call('account', null, { origin, ...options })).headers.get('access-control-allow-origin');
  assert.equal(await allowed(GAME), GAME);
  assert.equal(await allowed(GAME, { method: 'OPTIONS' }), GAME);
  assert.equal(await allowed('https://evil.example'), null);
  assert.equal(await allowed(`${GAME}.evil.example`), null);

  assert.equal((await call('nope')).status, 404);
  assert.equal((await call('login')).status, 405);
  assert.equal((await call('login', [])).status, 400);
  assert.equal((await call('login', { username: 'x'.repeat(30000) })).status, 413);
  assert.equal((await call('login', { username: NAME, authKey: "' OR 1=1 --" })).status, 400);
  assert.equal((await call('account', null, { token: 'f'.repeat(64) })).status, 401);
});

test('nobody can sign up until sign-ups are opened', async () => {
  const { call, all } = await setUp();
  const body = { username: NAME, authKey: PASSWORD, deviceSalt: SALT };
  for (const open of ['no', 'true', '', null]) {
    assert.equal((await call('signup', body, { open })).error, 'sign_ups_closed');
  }
  assert.equal(all('SELECT * FROM players').length, 0);
});
