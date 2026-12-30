import { createDb } from './db.mjs';
import server from '../server/index.js';
import { updateSchema } from '../server/schema.js';
import { USERNAME_ADJECTIVES, USERNAME_NOUNS } from '../js/usernames.js';

export const PASSWORD = 'ab'.repeat(32);
export const OTHER = 'cd'.repeat(32);
export const SALT = '12'.repeat(16);
export const NAME = `${USERNAME_ADJECTIVES[0]}-${USERNAME_NOUNS[0]}-1234`;
export const NAME_2 = `${USERNAME_ADJECTIVES[1]}-${USERNAME_NOUNS[1]}-5678`;
export const GAME = 'https://huntyy7.github.io';

/** The real server with an empty test database. */
export async function setUp() {
  const db = createDb();
  await updateSchema(db);
  const call = async (path, body, { token, ip = '1.1.1.1', open = 'yes', testCode, tester, email, method = body ? 'POST' : 'GET', origin } = {}) => {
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
      { DB: db, SIGN_UPS_OPEN: open, TEST_CODE: testCode, TESTER: tester, REPORT_EMAIL: email }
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
