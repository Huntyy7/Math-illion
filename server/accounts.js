/** Sign up, log in, recovery, and the player's rights to see and delete their data. */

import { isValidGeneratedUsername } from '../js/usernames.js';
import { ApiError } from './http.js';
import { config } from './questions.js';
import {
  createRecoveryCode, hashAuthKey, hashRecoveryCode, hmac, isSame, randomHex, sha256
} from './secrets.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const SHORT_SESSION = 12 * HOUR;
const LONG_SESSION = 60 * DAY;
const UNUSED_ACCOUNT_MONTHS = 24;

// The network limits are high because a whole school can share one internet address
const LIMITS = {
  loginByName: { max: 10, window: 15 * MINUTE },
  loginByNetwork: { max: 300, window: 15 * MINUTE },
  signUpByNetwork: { max: 200, window: HOUR },
  testCode: { max: 30, window: HOUR },
  roundsByPlayer: { max: 120, window: HOUR },
  mergesByPlayer: { max: 100, window: HOUR },
  reportsByNetwork: { max: 10, window: HOUR },
  reports: { max: 60, window: HOUR },
  totalsByNetwork: { max: 300, window: HOUR }
};

const isHex = (value, bytes) =>
  typeof value === 'string' && value.length === bytes * 2 && /^[0-9a-f]+$/.test(value);

function checkCredentials({ authKey, deviceSalt }) {
  if (!isHex(authKey, 32) || !isHex(deviceSalt, 16)) throw new ApiError(400, 'bad_request');
}

function checkUsername(username) {
  if (typeof username !== 'string' || !isValidGeneratedUsername(username)) {
    throw new ApiError(400, 'bad_username');
  }
  return username.trim();
}

export const getSecret = async (db) =>
  (await db.prepare('SELECT value FROM server_secret WHERE id = 1').first()).value;

const cleanName = (username) => String(username ?? '').trim().slice(0, 64);

const findByName = (db, username) =>
  db.prepare('SELECT * FROM players WHERE username = ?').bind(cleanName(username)).first();

/** Counts an attempt and refuses it if there have been too many. Keys are scrambled. */
const getAttemptKey = (secret, name, value) =>
  hmac(secret, `${name}:${cleanName(value).toLowerCase()}`);

export async function countAttempt({ db, now }, secret, name, value) {
  const { max, window } = LIMITS[name];
  const key = await getAttemptKey(secret, name, value);
  const row = await db
    .prepare(
      `INSERT INTO login_attempts (key, count, resets_at) VALUES (?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN resets_at <= ?3 THEN 1 ELSE count + 1 END,
         resets_at = CASE WHEN resets_at <= ?3 THEN ?2 ELSE resets_at END
       RETURNING count`
    )
    .bind(key, now + window, now)
    .first();
  if (row.count > max) throw new ApiError(429, 'too_many_attempts');
  return key;
}

const clearAttempts = (db, key) => db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key);

async function createSession({ db, now }, playerId, staySignedIn) {
  const token = randomHex(32);
  const stay = staySignedIn === true;
  const expiresAt = now + (stay ? LONG_SESSION : SHORT_SESSION);
  const statement = db
    .prepare(
      `INSERT INTO sessions (token_hash, player_id, created_at, expires_at, stay_signed_in)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(await sha256(token), playerId, now, expiresAt, stay ? 1 : 0);
  return { statement, reply: { token, expiresAt } };
}

/** The logged-in player. Also keeps an account that's in use from being deleted as unused. */
export async function requirePlayer(ctx) {
  const { db, now, token } = ctx;
  if (!isHex(token, 32)) throw new ApiError(401, 'not_logged_in');
  const tokenHash = await sha256(token);
  const row = await db
    .prepare(
      `SELECT players.*, sessions.stay_signed_in FROM sessions
       JOIN players ON players.id = sessions.player_id
       WHERE token_hash = ? AND expires_at > ?`
    )
    .bind(tokenHash, now)
    .first();
  if (!row) throw new ApiError(401, 'not_logged_in');

  if (now - row.last_login_at > DAY) {
    await db.batch([
      db.prepare('UPDATE players SET last_login_at = ? WHERE id = ?').bind(now, row.id),
      db
        .prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ? AND stay_signed_in = 1')
        .bind(now + LONG_SESSION, tokenHash)
    ]);
  }
  return { ...row, tokenHash };
}

/** Checks a player's password again before anything that can't be undone. */
async function confirmPassword(ctx, player, authKey) {
  const key = await countAttempt(ctx, await getSecret(ctx.db), 'loginByName', player.username);
  const isRight =
    isHex(authKey, 32) &&
    isSame(await hashAuthKey(authKey, player.server_salt), player.password_hash);
  if (!isRight) throw new ApiError(403, 'wrong_password');
  return key;
}

/** The salt a device needs before logging in. Unknown names get a believable fake. */
export async function getSalt({ db, body }) {
  const player = await findByName(db, body.username);
  if (player) return { deviceSalt: player.device_salt };
  const name = cleanName(body.username).toLowerCase();
  return { deviceSalt: (await hmac(await getSecret(db), `salt:${name}`)).slice(0, 32) };
}

/**
 * Before launch, only someone with the private test code can sign up. It's saved as a
 * secret called TEST_CODE in Cloudflare, never in this public repository.
 */
async function checkTestCode(ctx) {
  const { db, body, testCode } = ctx;
  if (!testCode || !body.testCode) throw new ApiError(403, 'sign_ups_closed');
  await countAttempt(ctx, await getSecret(db), 'testCode', 'all');
  // Comparing hashes hides how long the real code is
  if (!isSame(await sha256(String(body.testCode).trim()), await sha256(testCode.trim()))) {
    throw new ApiError(403, 'wrong_test_code');
  }
}

export async function signUp(ctx) {
  const { db, body, now, network } = ctx;
  if (!ctx.signUpsOpen) await checkTestCode(ctx);
  const username = checkUsername(body.username);
  checkCredentials(body);
  await countAttempt(ctx, await getSecret(db), 'signUpByNetwork', network);
  if (await findByName(db, username)) throw new ApiError(409, 'username_taken');

  const id = crypto.randomUUID();
  const serverSalt = randomHex(16);
  const recoveryCode = createRecoveryCode();
  const session = await createSession(ctx, id, body.staySignedIn);
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO players (id, username, device_salt, server_salt, password_hash,
             recovery_hash, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id, username, body.deviceSalt, serverSalt,
          await hashAuthKey(body.authKey, serverSalt), await hashRecoveryCode(recoveryCode), now, now
        ),
      session.statement
    ]);
  } catch (error) {
    // Someone else took the name in the last moment
    if (await findByName(db, username)) throw new ApiError(409, 'username_taken');
    throw error;
  }
  return { username, recoveryCode, ...session.reply };
}

export async function logIn(ctx) {
  const { db, body, now, network } = ctx;
  if (!isHex(body.authKey, 32)) throw new ApiError(400, 'bad_request');
  const secret = await getSecret(db);
  await countAttempt(ctx, secret, 'loginByNetwork', network);
  const nameKey = await countAttempt(ctx, secret, 'loginByName', body.username);

  // Unknown names do the same work, so the reply time doesn't show which names exist
  const player = await findByName(db, body.username);
  const hash = await hashAuthKey(body.authKey, player?.server_salt ?? '00'.repeat(16));
  if (!player || !isSame(hash, player.password_hash)) throw new ApiError(403, 'wrong_login');

  const session = await createSession(ctx, player.id, body.staySignedIn);
  await db.batch([
    db.prepare('UPDATE players SET last_login_at = ? WHERE id = ?').bind(now, player.id),
    clearAttempts(db, nameKey),
    session.statement
  ]);
  return { username: player.username, ...session.reply };
}

/**
 * Swaps a one-time recovery code for a new password and a new code. The code is random
 * enough to find the account by itself, so a forgotten username can be recovered too.
 */
export async function recover(ctx) {
  const { db, body, now, network } = ctx;
  checkCredentials(body);
  const secret = await getSecret(db);
  await countAttempt(ctx, secret, 'loginByNetwork', network);

  const codeHash = await hashRecoveryCode(body.recoveryCode);
  const player = await db
    .prepare('SELECT id, username FROM players WHERE recovery_hash = ?')
    .bind(codeHash)
    .first();
  if (!player) throw new ApiError(403, 'wrong_recovery');

  const recoveryCode = createRecoveryCode();
  const serverSalt = randomHex(16);
  // Matching the old code again means it can't be used twice at the same moment
  const { meta } = await db
    .prepare(
      `UPDATE players SET device_salt = ?, server_salt = ?, password_hash = ?,
         recovery_hash = ?, last_login_at = ? WHERE id = ? AND recovery_hash = ?`
    )
    .bind(
      body.deviceSalt, serverSalt, await hashAuthKey(body.authKey, serverSalt),
      await hashRecoveryCode(recoveryCode), now, player.id, codeHash
    )
    .run();
  if (!meta.changes) throw new ApiError(403, 'wrong_recovery');

  const session = await createSession(ctx, player.id, body.staySignedIn);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE player_id = ?').bind(player.id),
    clearAttempts(db, await getAttemptKey(secret, 'loginByName', player.username)),
    session.statement
  ]);
  return { username: player.username, recoveryCode, ...session.reply };
}

export async function logOut(ctx) {
  const player = await requirePlayer(ctx);
  await ctx.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(player.tokenHash).run();
  return { ok: true };
}

export async function logOutEverywhere(ctx) {
  const player = await requirePlayer(ctx);
  await ctx.db.prepare('DELETE FROM sessions WHERE player_id = ?').bind(player.id).run();
  return { ok: true };
}

/** Changes the password and logs out every other device. */
export async function changePassword(ctx) {
  const { db, body } = ctx;
  const player = await requirePlayer(ctx);
  checkCredentials({ authKey: body.newAuthKey, deviceSalt: body.deviceSalt });
  const nameKey = await confirmPassword(ctx, player, body.authKey);

  const serverSalt = randomHex(16);
  await db.batch([
    db
      .prepare('UPDATE players SET device_salt = ?, server_salt = ?, password_hash = ? WHERE id = ?')
      .bind(body.deviceSalt, serverSalt, await hashAuthKey(body.newAuthKey, serverSalt), player.id),
    db
      .prepare('DELETE FROM sessions WHERE player_id = ? AND token_hash <> ?')
      .bind(player.id, player.tokenHash),
    clearAttempts(db, nameKey)
  ]);
  return { ok: true };
}

export async function changeUsername(ctx) {
  const { db, body } = ctx;
  const player = await requirePlayer(ctx);
  const username = checkUsername(body.username);
  const owner = await findByName(db, username);
  if (owner && owner.id !== player.id) throw new ApiError(409, 'username_taken');
  try {
    await db.prepare('UPDATE players SET username = ? WHERE id = ?').bind(username, player.id).run();
  } catch (error) {
    if (await findByName(db, username)) throw new ApiError(409, 'username_taken');
    throw error;
  }
  return { username };
}

/**
 * Whether to show this player the Test Mode button. The owner's username is saved as a secret
 * called TESTER in Cloudflare. Phones may add spaces, or a capital letter.
 */
export function isTester({ tester }, player) {
  const name = cleanName(tester).replace(/\s+/g, '-').toLowerCase();
  return name !== '' && name === player.username.toLowerCase();
}

export async function getAccount(ctx) {
  const player = await requirePlayer(ctx);
  return {
    username: player.username,
    showOnLeaderboard: player.show_on_leaderboard === 1,
    createdAt: player.created_at
  };
}

/** Everything held about the player, except the scrambled password and recovery code. */
export async function downloadData(ctx) {
  const { db } = ctx;
  const player = await requirePlayer(ctx);
  const list = async (sql) => (await db.prepare(sql).bind(player.id).all()).results;
  const [days, foundAnswers, logins, weeks, discoveries] = await Promise.all([
    list(`SELECT season, day, first_score, best_score, hit_mathillion, on_time, server_scored,
            board_first, board_best, board_tries, details, finished_at, updated_at FROM day_results WHERE player_id = ? ORDER BY season, day`),
    list(`SELECT season, question_id, rarity, answer, checked_rank FROM found_answers
            WHERE player_id = ? ORDER BY season, question_id, answer`),
    list(`SELECT created_at, expires_at, stay_signed_in FROM sessions
            WHERE player_id = ? ORDER BY created_at`),
    list('SELECT season, week, total, games FROM week_totals WHERE player_id = ? ORDER BY season, week'),
    list('SELECT season, total, obsurd FROM discovery_totals WHERE player_id = ? ORDER BY season')
  ]);
  return {
    account: {
      id: player.id,
      username: player.username,
      showOnLeaderboard: player.show_on_leaderboard === 1,
      bestStreakFloor: player.best_streak_floor,
      createdAt: player.created_at,
      lastLoginAt: player.last_login_at
    },
    days: days.map((day) => ({ ...day, details: JSON.parse(day.details) })),
    foundAnswers,
    weeks,
    discoveries,
    logins
  };
}

export async function deleteAccount(ctx) {
  const { db, body } = ctx;
  const player = await requirePlayer(ctx);
  const nameKey = await confirmPassword(ctx, player, body.authKey);
  await db.batch([
    db.prepare('DELETE FROM players WHERE id = ?').bind(player.id),
    clearAttempts(db, nameKey)
  ]);
  return { ok: true };
}

/** Runs every night. */
export async function cleanUp(db, now = Date.now()) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - UNUSED_ACCOUNT_MONTHS);
  await db.batch([
    db.prepare('DELETE FROM players WHERE last_login_at < ?').bind(cutoff.getTime()),
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM login_attempts WHERE resets_at <= ?').bind(now),
    db.prepare('DELETE FROM day_results WHERE season < ?').bind(config.season),
    db.prepare('DELETE FROM found_answers WHERE season < ?').bind(config.season),
    db.prepare('DELETE FROM week_totals WHERE season < ?').bind(config.season),
    db.prepare('DELETE FROM discovery_totals WHERE season < ?').bind(config.season)
  ]);
}
