/**
 * Accounts on this device: logging in, sending finished rounds and loading saved stats.
 * The screens are in accountView.js.
 */

import { request } from './api.js';
import {
  applyServerDay, applyServerStats, closeAccount, finishGuestMerge, isAccountOpen,
  isGuestKeptSeparate,
  loadGuestStats, loadPendingRounds, loadStats, openAccount, savePendingRounds,
  updatePlayerIdentity
} from './stats.js';

export const MIN_PASSWORD_LENGTH = 8;
const PASSWORD_ROUNDS = 600000;
const MERGE_DAYS = 25;
const MERGE_ANSWERS = 1000;
// Problems that sending the same round again won't fix
const REFUSED = ['old_season', 'bad_request', 'bad_answer', 'wrong_questions', 'unknown_day', 'too_large'];

const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
const createSalt = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/**
 * Turns the password into a key slowly, so guessing is slow too. Only the key is sent, and
 * the password itself never leaves the device.
 */
export async function deriveAuthKey(password, saltHex) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations: PASSWORD_ROUNDS }, key, 256
  );
  return toHex(new Uint8Array(bits));
}

const getToken = () => loadStats().sessionToken;
const send = (path, body) => request(path, { body, token: getToken() });

/** People may type the name with spaces, which phones like to add. */
export const tidyUsername = (name) => name.trim().replace(/\s+/g, '-');

let needsLogin = false;
export const isLoginNeeded = () => needsLogin;

/** 'in', 'out', or 'ended' when the server no longer accepts this device's login. */
export const getLoginState = () => {
  if (!isAccountOpen()) return 'out';
  return needsLogin ? 'ended' : 'in';
};

let isTester = false;
/** Only the owner's account gets Test Mode. The server decides, each time stats load. */
export const canUseTestMode = () => isTester && getLoginState() === 'in';

function start(reply, staySignedIn, season) {
  isTester = false;
  openAccount({ username: reply.username, token: reply.token, staySignedIn, season });
  needsLogin = false;
}

export async function signUp({ username, password, staySignedIn, testCode, season }) {
  const deviceSalt = createSalt();
  const authKey = await deriveAuthKey(password, deviceSalt);
  const reply = await request('signup', {
    body: { username, authKey, deviceSalt, staySignedIn, testCode }
  });
  start(reply, staySignedIn, season);
  return reply.recoveryCode;
}

export async function logIn({ username, password, staySignedIn, season }) {
  const name = tidyUsername(username);
  const { deviceSalt } = await request('salt', { body: { username: name } });
  const authKey = await deriveAuthKey(password, deviceSalt);
  start(await request('login', { body: { username: name, authKey, staySignedIn } }), staySignedIn, season);
}

export async function recover({ recoveryCode, password, staySignedIn, season }) {
  const deviceSalt = createSalt();
  const authKey = await deriveAuthKey(password, deviceSalt);
  const reply = await request('recover', {
    body: { recoveryCode, authKey, deviceSalt, staySignedIn }
  });
  start(reply, staySignedIn, season);
  return reply.recoveryCode;
}

async function getCurrentKey(password) {
  const { deviceSalt } = await request('salt', { body: { username: loadStats().playerName } });
  return deriveAuthKey(password, deviceSalt);
}

export async function changePassword({ password, newPassword }) {
  const deviceSalt = createSalt();
  await send('password', {
    authKey: await getCurrentKey(password),
    newAuthKey: await deriveAuthKey(newPassword, deviceSalt),
    deviceSalt
  });
}

export async function changeUsername(username) {
  const reply = await send('username', { username });
  updatePlayerIdentity({ playerName: reply.username });
}

export async function deleteAccount(password) {
  await send('account/delete', { authKey: await getCurrentKey(password) });
  closeAccount();
  needsLogin = false;
}

export const downloadData = () => request('account/data', { token: getToken() });

/** Always logs out here, even if the server can't be reached. */
export async function logOut({ everywhere = false } = {}) {
  try {
    await send(everywhere ? 'logout-everywhere' : 'logout', {});
  } catch (error) {
    // Logging out everywhere only means something if the server heard it
    if (everywhere && error.code !== 'not_logged_in') throw error;
  }
  closeAccount();
  needsLogin = false;
}

/** Sends finished rounds in order. A round that can't be sent now stays in the queue. */
async function sendPendingRounds() {
  for (let [round] = loadPendingRounds(); round; [round] = loadPendingRounds()) {
    const token = getToken();
    let reply = null;
    try {
      reply = await send('rounds', round);
    } catch (error) {
      if (!REFUSED.includes(error.code)) throw error;
    }
    // Someone may have logged out while it was being sent
    if (getToken() !== token) return;
    const rest = loadPendingRounds().filter(({ roundId }) => roundId !== round.roundId);
    savePendingRounds(rest);
    if (reply && !rest.some(({ day }) => day === round.day)) applyServerDay(reply.record);
  }
}

async function loadServerStats(season) {
  const token = getToken();
  const saved = await request('stats', { token });
  if (getToken() !== token) return;
  isTester = saved.isTester === true;
  // A round finished meanwhile is newer than this reply
  if (loadPendingRounds().length || saved.season !== season) return;
  applyServerStats(saved);
}

let running = null;

/** Sends anything waiting, then loads the latest stats if asked. Returns false if it failed. */
export function sync({ season, reload = false } = {}) {
  const previous = running ?? Promise.resolve();
  const next = previous.then(async () => {
    if (!isAccountOpen()) return true;
    try {
      await sendPendingRounds();
      if (reload) await loadServerStats(season);
      return true;
    } catch (error) {
      if (error.code === 'not_logged_in') needsLogin = true;
      return false;
    }
  });
  running = next;
  return next;
}

const isWorthMerging = (stats) =>
  Object.values(stats.days).some((day) => day.completed || day.round) ||
  Object.keys(stats.foundAnswers).length > 0;

/** This device's guest stats, or null if there is nothing to add. */
export function getMergeableGuest(season) {
  const guest = loadGuestStats();
  return guest.season === season && isWorthMerging(guest) ? guest : null;
}

/** Whether to ask about guest stats, until the player has answered. */
export const isMergeOffered = (season) =>
  isAccountOpen() && !isGuestKeptSeparate() && getMergeableGuest(season) !== null;

/** Splits long histories so each request stays small. */
export function splitForMerge(guest) {
  const days = Object.values(guest.days).filter((day) => day.completed);
  const answers = Object.entries(guest.foundAnswers).flatMap(([id, tiers]) =>
    Object.entries(tiers).flatMap(([rarity, list]) => list.map((answer) => [id, rarity, answer]))
  );
  const parts = [];
  for (let i = 0; i === 0 || i * MERGE_DAYS < days.length || i * MERGE_ANSWERS < answers.length; i++) {
    const foundAnswers = {};
    for (const [id, rarity, answer] of answers.slice(i * MERGE_ANSWERS, (i + 1) * MERGE_ANSWERS)) {
      ((foundAnswers[id] ??= {})[rarity] ??= []).push(answer);
    }
    parts.push({
      days: Object.fromEntries(
        days.slice(i * MERGE_DAYS, (i + 1) * MERGE_DAYS).map((day) => [day.day, day])
      ),
      foundAnswers,
      bestStreakFloor: guest.bestStreakFloor
    });
  }
  return parts;
}

/** Guest stats are only emptied once every part is safely in the account. */
export async function mergeGuest(season) {
  for (const part of splitForMerge(loadGuestStats())) await send('merge', { season, ...part });
  finishGuestMerge();
  await sync({ season, reload: true });
}
