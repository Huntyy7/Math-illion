/**
 * Obsurd Player Stats, Streaks & Discovery Tracker
 * Saves to localStorage. Answer scoring lives in scoring.js.
 */

import { SWEEP_FOUND, TIER_ORDER, isSvgMarkup, normalizeFoundKey, scoreAnswer } from './scoring.js';
import { getChallenges } from './challenge.js';
import { generateUsername, isValidGeneratedUsername } from './usernames.js';

const STATS_KEY = 'mathillion_stats_v3';
const ACCOUNT_KEY = 'mathillion_account_v1';
const PENDING_KEY = 'mathillion_pending_v1';
const GUEST_DAYS_KEY = 'mathillion_guest_days_v1';
const GUEST_KEPT_KEY = 'mathillion_guest_kept_v1';
const STATS_VERSION = 4;

/* =========================================
   1. Per-Day Stats, Streaks, Raw Question Tracking & Stats Aggregation
   ========================================= */
const STAT_RARITIES = ['mathillion', 'epic', 'rare', 'uncommon', 'common', 'miss'];

const STAT_TYPE_LABELS = {
  category_recall: 'Category Recall',
  number_gen: 'Number Gen',
  letter_constraint: 'Letter Constraint',
  letter_rack: 'Letter Rack',
  number_rack: 'Number Rack',
  counterexample: 'Counterexample',
  grid_hunt: 'Grid Hunt',
  visual_grid_hunt: 'Visual Grid Hunt',
  clean_sweep: 'Clean Sweep',
  fill_gaps: 'Fill the Gaps',
  checklist: 'Checklist',
  venn: 'Venn Diagram',
  dynamic_eval: 'Dynamic Eval'
};

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generatePlayerId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyStatBucket() {
  return {
    played: 0,
    answered: 0,
    skipped: 0,
    timedOut: 0,
    totalPoints: 0,
    totalTimeSec: 0,
    timedCount: 0,
    rarities: {
      mathillion: 0,
      epic: 0,
      rare: 0,
      uncommon: 0,
      common: 0,
      miss: 0
    }
  };
}

/**
 * Day records are the only thing saved about play. Streaks, totals and breakdowns are
 * worked out from them, so records from two devices can be combined without double-counting.
 */
function createEmptyStats() {
  return {
    version: STATS_VERSION,
    season: null,
    playerId: generatePlayerId(),
    playerName: generateUsername(),
    authMode: 'guest',
    sessionToken: null,
    lastSyncedAt: null,
    // Best streak carried over from saves made before day records stored `onTime`
    bestStreakFloor: 0,
    days: {},
    foundAnswers: {}
  };
}

function toSafeNonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function toSafeNonNegNum(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toFiniteNumberOrNull(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeStatBucket(raw) {
  const base = createEmptyStatBucket();
  if (!raw || typeof raw !== 'object') return base;
  base.played = toSafeNonNegInt(raw.played);
  base.answered = toSafeNonNegInt(raw.answered);
  base.skipped = toSafeNonNegInt(raw.skipped);
  base.timedOut = toSafeNonNegInt(raw.timedOut);
  base.totalPoints = toSafeNonNegNum(raw.totalPoints);
  base.totalTimeSec = toSafeNonNegNum(raw.totalTimeSec);
  base.timedCount = toSafeNonNegInt(raw.timedCount);
  for (const key of STAT_RARITIES) {
    base.rarities[key] = toSafeNonNegInt(raw.rarities?.[key]);
  }
  return base;
}

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanLabel = (value, fallback) => {
  const text = String(value ?? '').trim().slice(0, 60);
  return text && !/[<>]/.test(text) ? text : fallback;
};

const cleanQuestionId = (value) =>
  /^[A-Za-z]+\d+$/.test(String(value ?? '')) ? String(value) : null;

const cleanTimestamp = (value) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;

function normalizeItem(raw) {
  const time = toFiniteNumberOrNull(raw?.timeTakenSec);
  return {
    questionId: cleanQuestionId(raw?.questionId),
    type: cleanLabel(raw?.type, 'unknown'),
    strand: cleanLabel(raw?.strand, 'General'),
    tier: cleanLabel(raw?.tier, 'Crossover'),
    rarity: STAT_RARITIES.includes(raw?.rarity) ? raw.rarity : 'miss',
    points: toSafeNonNegNum(raw?.points),
    timedOut: Boolean(raw?.timedOut),
    skipped: Boolean(raw?.skipped),
    timeTakenSec: time !== null && time >= 0 ? Number(time.toFixed(1)) : null
  };
}

const toBestItem = (raw) => {
  const { questionId, rarity, points } = normalizeItem(raw);
  return { questionId, rarity, points };
};

const sumPoints = (items) => items.reduce((sum, { points }) => sum + points, 0);

/**
 * How each question went in a day's best run, or null if that isn't known. `bestRun` is only
 * saved when a replay beats the first try. Older days didn't save it, but if there was only
 * one replay, its results can be read from the replay counts.
 */
export function getBestItems(record) {
  const first = record.firstRunBreakdown;
  if (first && record.bestScore === record.firstScore) return first;
  const isBest = (items) => items.length > 0 && sumPoints(items) === record.bestScore;
  if (isBest(record.bestRun ?? [])) return record.bestRun;
  const replays = Object.entries(record.replays ?? {});
  if (record.completedRuns !== 2 || !replays.every(([, { played }]) => played === 1)) return null;
  const only = replays.map(([questionId, { rarities, totalPoints }]) =>
    ({ questionId, rarity: STAT_RARITIES.find((key) => rarities[key]) ?? 'miss', points: totalPoints }));
  return isBest(only) ? only : null;
}

function normalizeRound(raw) {
  if (!isPlainObject(raw) || !Array.isArray(raw.questionIds)) return null;
  const questionIds = raw.questionIds.map(cleanQuestionId);
  if (!questionIds.length || questionIds.includes(null)) return null;

  const items = (Array.isArray(raw.items) ? raw.items : [])
    .slice(0, questionIds.length)
    .map((item) => ({
      ...normalizeItem(item),
      answer: String(item?.answer ?? ''),
      answerDisplay: String(item?.answerDisplay ?? ''),
      triedAnswer: String(item?.triedAnswer ?? ''),
      triedDisplay: String(item?.triedDisplay ?? ''),
      isNewDiscovery: Boolean(item?.isNewDiscovery)
    }));
  if (items.some((item, i) => item.questionId !== questionIds[i])) return null;

  const startsAt = toFiniteNumberOrNull(raw.current?.startsAt);
  return {
    attempt: toSafeNonNegInt(raw.attempt) || 1,
    startedAsToday: Boolean(raw.startedAsToday),
    questionIds,
    items,
    current:
      startsAt !== null && raw.current.index === items.length
        ? {
            index: items.length,
            startsAt,
            tiles: Array.isArray(raw.current.tiles) ? raw.current.tiles.map(String) : []
          }
        : null
  };
}

function normalizeDay(raw, dayNum) {
  const firstRun = Array.isArray(raw.firstRunBreakdown)
    ? raw.firstRunBreakdown.filter(isPlainObject).map(normalizeItem)
    : [];
  const replays = {};
  for (const [id, entry] of Object.entries(isPlainObject(raw.replays) ? raw.replays : {})) {
    if (!cleanQuestionId(id) || !isPlainObject(entry)) continue;
    const { type, strand, tier } = normalizeItem(entry);
    replays[id] = { type, strand, tier, ...normalizeStatBucket(entry) };
  }

  const completed = Boolean(raw.completed);
  const day = {
    day: dayNum,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date ?? '')) ? raw.date : null,
    attempts: toSafeNonNegInt(raw.attempts),
    completedRuns: toSafeNonNegInt(raw.completedRuns),
    completed,
    // Finished on its own day, so it counts towards the streak
    onTime: completed && Boolean(raw.onTime),
    firstScore: completed ? toSafeNonNegInt(raw.firstScore) : null,
    bestScore: toSafeNonNegInt(raw.bestScore),
    bestScoreAttempt: toSafeNonNegInt(raw.bestScoreAttempt) || null,
    hitMathillion: Boolean(raw.hitMathillion),
    firstRunBreakdown: firstRun.length ? firstRun : null,
    firstRunTimeSec: toFiniteNumberOrNull(raw.firstRunTimeSec),
    replays,
    lastPlayedAt: cleanTimestamp(raw.lastPlayedAt)
  };

  const bestRun = Array.isArray(raw.bestRun) ? raw.bestRun.filter(isPlainObject).slice(0, 10).map(toBestItem) : [];
  if (completed && bestRun.length) day.bestRun = bestRun;
  const round = completed ? null : normalizeRound(raw.round);
  if (round) day.round = round;
  return day;
}

/** Clean Sweep only counts the best rarity reached on each question, so lower ones are dropped. */
function keepBestSweep(tiers) {
  const isSweep = (tier) => tiers[tier]?.includes(SWEEP_FOUND);
  const best = TIER_ORDER.find(isSweep);
  for (const tier of TIER_ORDER) {
    if (tier !== best && isSweep(tier)) delete tiers[tier];
  }
  return best;
}

function normalizeFoundAnswers(raw) {
  const out = {};
  for (const [id, tiers] of Object.entries(isPlainObject(raw) ? raw : {})) {
    if (!cleanQuestionId(id) || !isPlainObject(tiers)) continue;
    out[id] = {};
    for (const tier of TIER_ORDER) {
      if (!Array.isArray(tiers[tier])) continue;
      out[id][tier] = tiers[tier]
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .map(String);
    }
    keepBestSweep(out[id]);
  }
  return out;
}

/** Checks every field of saved data and upgrades older saves. Returns null if it isn't stats. */
function normalizeStats(saved) {
  if (!isPlainObject(saved)) return null;
  if (!(saved.version >= 2) && !isPlainObject(saved.days) && !isPlainObject(saved.foundAnswers)) {
    return null;
  }

  const stats = createEmptyStats();
  if (saved.season !== undefined) stats.season = saved.season;
  if (typeof saved.playerId === 'string' && /^[\w-]{8,64}$/.test(saved.playerId)) {
    stats.playerId = saved.playerId;
  }
  if (typeof saved.playerName === 'string' && saved.playerName.trim()) {
    stats.playerName = saved.playerName.trim();
  }
  if (saved.authMode === 'account') stats.authMode = 'account';
  if (typeof saved.sessionToken === 'string') stats.sessionToken = saved.sessionToken;
  stats.lastSyncedAt = cleanTimestamp(saved.lastSyncedAt);
  stats.bestStreakFloor = toSafeNonNegInt(saved.bestStreakFloor);

  for (const [key, raw] of Object.entries(isPlainObject(saved.days) ? saved.days : {})) {
    const dayNum = toDayNumber(key);
    if (dayNum !== null && isPlainObject(raw)) stats.days[dayNum] = normalizeDay(raw, dayNum);
  }
  stats.foundAnswers = normalizeFoundAnswers(saved.foundAnswers);

  // Saves before version 4 kept streaks as running totals
  if (!(saved.version >= 4)) {
    stats.bestStreakFloor = toSafeNonNegInt(saved.bestStreak);
    const last = toDayNumber(saved.lastStreakDay);
    for (let i = 0; last !== null && i < toSafeNonNegInt(saved.currentStreak); i++) {
      const record = stats.days[last - i];
      if (!record?.completed) break;
      record.onTime = true;
    }
  }
  return stats;
}

/** Checks stats that came from outside this browser, such as a backup code. */
export function normalizeImportedStats(raw) {
  const stats = normalizeStats(raw);
  if (!stats) return null;

  // Only generated names, so a hand-edited backup can't bring in a rude or real one
  if (!isValidGeneratedUsername(stats.playerName)) stats.playerName = generateUsername();

  // Saved answers are shown on the page, so never accept markup from outside
  const hasMarkup = (value) => /<\s*[a-z!/?]/i.test(value);
  for (const tiers of Object.values(stats.foundAnswers)) {
    for (const tier of Object.keys(tiers)) {
      tiers[tier] = tiers[tier].filter((value) => !hasMarkup(value));
    }
  }
  for (const { round } of Object.values(stats.days)) {
    for (const item of round?.items ?? []) {
      for (const key of ['answer', 'answerDisplay', 'triedAnswer', 'triedDisplay']) {
        if (hasMarkup(item[key])) item[key] = '';
      }
    }
  }
  return { ...stats, authMode: 'guest', sessionToken: null, lastSyncedAt: null };
}

function toDayNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function ensureDayRecord(stats, day, date) {
  const dayNum = toDayNumber(day) ?? day;
  const key = String(dayNum);
  stats.days[key] ??= normalizeDay({ date }, dayNum);
  return stats.days[key];
}

/**
 * Where a logged-in account is kept: this tab only, unless the player chose to stay signed
 * in. Guest stats are kept separately, so logging out brings them back.
 */
function getAccountStore() {
  try {
    if (sessionStorage.getItem(ACCOUNT_KEY)) return sessionStorage;
    if (localStorage.getItem(ACCOUNT_KEY)) return localStorage;
  } catch {
    // Storage is blocked or missing
  }
  return null;
}

function writeStats(store, key, stats) {
  try {
    store.setItem(key, JSON.stringify(stats));
  } catch {
    // Ignore quota/storage restrictions silently
  }
}

function readStats(store, key) {
  try {
    const raw = JSON.parse(store.getItem(key));
    const stats = normalizeStats(raw);
    if (stats && raw.version !== STATS_VERSION) writeStats(store, key, stats);
    return stats;
  } catch {
    return null;
  }
}

const saveGuestStats = (stats) => {
  if (typeof localStorage !== 'undefined') writeStats(localStorage, STATS_KEY, stats);
};

function saveStats(stats) {
  const store = getAccountStore();
  if (store) writeStats(store, ACCOUNT_KEY, stats);
  else saveGuestStats(stats);
}

/** Stats played without an account on this device, even while someone is logged in. */
export function loadGuestStats() {
  const stats = typeof localStorage !== 'undefined' && readStats(localStorage, STATS_KEY);
  if (stats) return stats;
  const fresh = createEmptyStats();
  saveGuestStats(fresh);
  return fresh;
}

/** The logged-in account's stats, or the guest's. */
export function loadStats() {
  const store = getAccountStore();
  return (store && readStats(store, ACCOUNT_KEY)) || loadGuestStats();
}

/* Accounts on this device */
export const isAccountOpen = () => getAccountStore() !== null;

/** Opens an account on this device, keeping any rounds of theirs still waiting to be sent. */
export function openAccount({ username, token, staySignedIn, season }) {
  const current = isAccountOpen() ? loadStats() : null;
  const isSamePlayer = current?.playerName.toLowerCase() === username.toLowerCase();
  const pending = isSamePlayer ? loadPendingRounds() : [];
  const stats = {
    ...(isSamePlayer ? current : { ...createEmptyStats(), season }),
    playerName: username,
    authMode: 'account',
    sessionToken: token
  };
  closeAccount();
  writeStats(staySignedIn ? localStorage : sessionStorage, ACCOUNT_KEY, stats);
  savePendingRounds(pending);
}

/** Removes every trace of the account from this device. */
export function closeAccount() {
  for (const getStore of [() => sessionStorage, () => localStorage]) {
    try {
      getStore().removeItem(ACCOUNT_KEY);
      getStore().removeItem(PENDING_KEY);
      getStore().removeItem(GUEST_KEPT_KEY);
    } catch {
      // Storage is blocked or missing
    }
  }
}

/**
 * How often each day was started on this device without an account. It outlasts resets and
 * merges, because a first try on an account isn't fair once the questions have been seen.
 */
function loadGuestDays(season) {
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_DAYS_KEY));
    if (saved?.season === season && saved.days) return saved;
  } catch {
    // Storage is blocked, or nothing is saved
  }
  return { season, days: {} };
}

export const getGuestTries = (day) => {
  const tries = loadGuestDays(loadStats().season).days[day];
  return Number.isInteger(tries) && tries > 0 ? Math.min(tries, 1000) : 0;
};

function rememberGuestTry(day, season) {
  const saved = loadGuestDays(season);
  saved.days[day] = (Number(saved.days[day]) || 0) + 1;
  writeStats(localStorage, GUEST_DAYS_KEY, saved);
}

/** The player chose to keep guest stats separate, so don't ask again until they next log in. */
export function keepGuestSeparate() {
  const store = getAccountStore();
  if (store) writeStats(store, GUEST_KEPT_KEY, true);
}

export const isGuestKeptSeparate = () => Boolean(getAccountStore()?.getItem(GUEST_KEPT_KEY));

export function loadPendingRounds() {
  try {
    const rounds = JSON.parse(getAccountStore()?.getItem(PENDING_KEY));
    return Array.isArray(rounds) ? rounds : [];
  } catch {
    return [];
  }
}

export function savePendingRounds(rounds) {
  const store = getAccountStore();
  if (store) writeStats(store, PENDING_KEY, rounds);
}

/** Replaces one day with the server's record of it. */
export function applyServerDay(record) {
  const stats = loadStats();
  const day = toDayNumber(record?.day);
  if (day === null) return;
  stats.days[day] = normalizeDay(record, day);
  stats.lastSyncedAt = new Date().toISOString();
  saveStats(stats);
}

/** Replaces the account's stats with the server's, keeping any round still being played here. */
export function applyServerStats(saved) {
  const current = loadStats();
  const next = normalizeStats({ ...saved, version: STATS_VERSION });
  for (const [key, { round, ...record }] of Object.entries(current.days)) {
    if (round && !next.days[key]?.completed) next.days[key] = { ...record, round };
  }
  saveStats({
    ...current,
    playerName: saved.username,
    bestStreakFloor: next.bestStreakFloor,
    days: next.days,
    foundAnswers: refileFoundAnswers(next.foundAnswers),
    lastSyncedAt: new Date().toISOString()
  });
}

/** Empties guest stats once they've been added to an account. */
export function finishGuestMerge() {
  const guest = loadGuestStats();
  const stats = loadStats();
  // An unfinished guest round carries on in the account, unless that day is already done
  for (const [key, record] of Object.entries(guest.days)) {
    if (record.round && !stats.days[key]) stats.days[key] = record;
  }
  saveStats(stats);
  saveGuestStats({ ...createEmptyStats(), season: guest.season });
}

/** Replaces everything saved on this device, for example with an imported backup. */
export function replaceStats(stats) {
  refileFoundAnswers(stats.foundAnswers);
  saveStats(stats);
  return stats;
}

/**
 * Starts everyone afresh when `season` in data/config.json changes (used when the
 * schedule restarts from Day 1). Players keep their username.
 */
export function applySeason(season) {
  // Guest stats need it too, as they come back when the player logs out
  if (isAccountOpen()) saveGuestStats(moveToSeason(loadGuestStats(), season));
  const stats = moveToSeason(loadStats(), season);
  saveStats(stats);
  return stats;
}

function moveToSeason(stats, season) {
  if (season === undefined || stats.season === season) return stats;

  const isFirstSeason = stats.season === null;
  const next = isFirstSeason
    ? stats
    : { ...stats, bestStreakFloor: 0, days: {}, foundAnswers: {} };
  next.season = season;
  return next;
}

export function updatePlayerIdentity(patch = {}) {
  const stats = loadStats();
  if (typeof patch.playerId === 'string' && patch.playerId.trim()) {
    stats.playerId = patch.playerId.trim();
  }
  if (typeof patch.playerName === 'string' && patch.playerName.trim()) {
    stats.playerName = patch.playerName.trim();
  }
  if (patch.authMode === 'guest' || patch.authMode === 'account') {
    stats.authMode = patch.authMode;
  }
  if (patch.sessionToken !== undefined) {
    stats.sessionToken = patch.sessionToken;
  }
  if (patch.lastSyncedAt !== undefined) {
    stats.lastSyncedAt = patch.lastSyncedAt;
  }
  saveStats(stats);
  return stats;
}

export function rerollPlayerName() {
  const stats = loadStats();
  const current = stats.playerName || '';
  let nextName = current;

  for (let i = 0; i < 10 && nextName === current; i++) {
    nextName = generateUsername();
  }

  updatePlayerIdentity({ playerName: nextName });
  return nextName;
}

export function resetLocalStats() {
  const fresh = { ...createEmptyStats(), season: loadStats().season };
  saveStats(fresh);
  return fresh;
}

export function getDayRecord(stats, day) {
  return stats.days?.[String(day)] || null;
}

/** Current and best streak, worked out from the days finished on time. */
export function getStreaks(stats) {
  const days = Object.values(stats?.days || {})
    .filter((d) => d.onTime)
    .map((d) => Number(d.day))
    .sort((a, b) => a - b);

  let current = 0;
  let best = toSafeNonNegInt(stats?.bestStreakFloor);
  days.forEach((day, i) => {
    current = i > 0 && day === days[i - 1] + 1 ? current + 1 : 1;
    best = Math.max(best, current);
  });
  return { current, best, lastDay: days.at(-1) ?? null };
}

export function getDisplayStreak(stats, latestDayNumber) {
  const { current, lastDay } = getStreaks(stats);
  const latestDay = toDayNumber(latestDayNumber);
  if (lastDay === null || latestDay === null) return 0;
  return lastDay >= latestDay - 1 ? current : 0;
}

/** Absolutely Obsurd answers hit on a day. Each question counts once, however often it is replayed. */
function countDayMathillions(record) {
  const ids = new Set();
  for (const item of record.firstRunBreakdown || []) {
    if (item.rarity === 'mathillion') ids.add(item.questionId);
  }
  for (const [id, entry] of Object.entries(record.replays || {})) {
    if (entry.rarities.mathillion > 0) ids.add(id);
  }
  return Math.max(ids.size, record.hitMathillion ? 1 : 0);
}

function addBucket(target, source) {
  for (const key of Object.keys(target)) {
    if (key !== 'rarities') target[key] += source[key];
  }
  for (const key of STAT_RARITIES) target.rarities[key] += source.rarities[key];
}

/** Adds up question results across every day, in total and by type, strand and tier. */
function buildQuestionStats(days) {
  const newPair = () => ({ all: createEmptyStatBucket(), first: createEmptyStatBucket() });
  const out = { totals: newPair(), byType: {}, byStrand: {}, byTier: {} };

  const add = (scope, meta, bucket) => {
    addBucket(out.totals[scope], bucket);
    for (const [group, key] of [
      [out.byType, meta.type],
      [out.byStrand, meta.strand],
      [out.byTier, meta.tier]
    ]) {
      group[key] ??= newPair();
      addBucket(group[key][scope], bucket);
    }
  };

  for (const record of days) {
    for (const item of record.firstRunBreakdown || []) {
      const bucket = createEmptyStatBucket();
      applyEntryToBucket(bucket, item);
      add('first', item, bucket);
      add('all', item, bucket);
    }
    for (const entry of Object.values(record.replays || {})) add('all', entry, entry);
  }
  return out;
}

function applyEntryToBucket(bucket, item) {
  bucket.played += 1;
  if (item.skipped) {
    bucket.skipped += 1;
  } else if (item.timedOut) {
    bucket.timedOut += 1;
  } else {
    bucket.answered += 1;
  }

  const rarity = STAT_RARITIES.includes(item.rarity) ? item.rarity : 'miss';
  bucket.rarities[rarity] = (bucket.rarities[rarity] || 0) + 1;
  bucket.totalPoints += toSafeNonNegNum(item.points);

  if (Number.isFinite(item.timeTakenSec) && item.timeTakenSec >= 0) {
    bucket.totalTimeSec = Number((bucket.totalTimeSec + item.timeTakenSec).toFixed(2));
    bucket.timedCount += 1;
  }
}

function normalizeHistoryItem(entry) {
  const question = entry?.question || {};
  return normalizeItem({
    questionId: question.id,
    type: question.type,
    strand: question.strand,
    tier: question.tier,
    rarity: entry?.result?.rarity,
    points: entry?.result?.points,
    timedOut: entry?.timedOut,
    skipped: entry?.skipped,
    timeTakenSec: entry?.timeTakenSec
  });
}

function collectQuestionVisualTiles(question) {
  const tiles = [];
  if (Array.isArray(question?.tiles)) {
    for (const tile of question.tiles) {
      if (tile && typeof tile === 'object') tiles.push(tile);
    }
  }

  const pool = question?.pool || question?.tiers || question?.answers;
  if (pool && typeof pool === 'object') {
    for (const tierKey of [...TIER_ORDER, 'miss']) {
      const entries = Array.isArray(pool[tierKey]) ? pool[tierKey] : [];
      for (let idx = 0; idx < entries.length; idx++) {
        const item = entries[idx];
        const normalized =
          typeof item === 'object' && item !== null
            ? { id: `${tierKey}-${idx}`, rarity: tierKey, ...item }
            : { id: `${tierKey}-${idx}`, label: String(item), rarity: tierKey };
        tiles.push(normalized);
      }
    }
  }

  return tiles;
}

function buildVisualSvgLookup(question, resolveTileSvg) {
  const lookup = new Map();
  if (question?.type !== 'visual_grid_hunt') return lookup;

  const tiles = collectQuestionVisualTiles(question);
  const currentVersion = Number(question.archetypeVersion ?? 0);

  for (const tile of tiles) {
    const id = tile?.id ? String(tile.id).trim() : '';
    if (!id) continue;

    if (tile.svg && isSvgMarkup(tile.svg)) {
      lookup.set(normalizeFoundKey(tile.svg), id);
    }
    if (tile.html && isSvgMarkup(tile.html)) {
      lookup.set(normalizeFoundKey(tile.html), id);
    }

    if (tile.archetype && typeof resolveTileSvg === 'function') {
      const maxVer = Number.isInteger(currentVersion) && currentVersion >= 0 ? currentVersion : 0;
      for (let ver = 0; ver <= maxVer; ver++) {
        try {
          const generated = resolveTileSvg(tile, ver);
          if (generated && isSvgMarkup(generated)) {
            lookup.set(normalizeFoundKey(generated), id);
          }
        } catch {
          // Ignore renderer errors for legacy versions
        }
      }
    }
  }

  return lookup;
}

/** The questions as they are now, set once the game has loaded. */
let currentBank = null;

/** What an answer found earlier counts as now, or null if it's no longer accepted. */
function rescoreFound(question, value, rarityMeta, savedRarity) {
  // Challenges change, so an Obsurd answer still counts if it completes any of them. Other
  // answers keep their normal score, as their challenge at the time was a different one.
  if (question.challenge) {
    // Only tries challenges whose digits are all in the answer, so opening the game stays fast
    const canFit = ({ digits = '' }) => [...digits].every((digit) => value.includes(digit));
    const isObsurd = savedRarity === 'mathillion' && getChallenges(question).filter(canFit).some((challenge) =>
      scoreAnswer({ ...question, challenge }, value, rarityMeta).rarity === 'mathillion');
    if (isObsurd) return { rarity: 'mathillion', value };
    question = { ...question, challenge: null };
  }

  const isVisual = question.type === 'visual_grid_hunt';
  const input = isVisual || question.type === 'grid_hunt'
    ? question.tiles.find((tile) => (isVisual ? tile.id : tile.html || tile.label) === value)
    : value;
  const { points, rarity, matchedDisplay } = scoreAnswer(question, input, rarityMeta);
  return points > 0 ? { rarity, value: (!isVisual && matchedDisplay) || value } : null;
}

/**
 * Lists each found answer once, under its current rarity, in case the rarity has changed
 * since it was found. Answers that are no longer accepted stay where they were.
 */
function refileFoundAnswers(foundAnswers) {
  if (!currentBank) return foundAnswers;
  const { questionMap, rarityMeta } = currentBank;

  for (const [id, tiers] of Object.entries(foundAnswers)) {
    const question = questionMap.get(id);
    // Clean Sweep saves the best rarity reached, not an answer
    if (!question || question.type === 'clean_sweep') continue;

    const seen = new Set();
    const next = {};
    for (const tier of TIER_ORDER) {
      for (const saved of tiers[tier] ?? []) {
        const { rarity, value } = rescoreFound(question, saved, rarityMeta, tier) ?? { rarity: tier, value: saved };
        const key = normalizeFoundKey(value);
        if (seen.has(key)) continue;
        seen.add(key);
        (next[rarity] ??= []).push(value);
      }
    }
    foundAnswers[id] = next;
  }
  return foundAnswers;
}

/** Remembers the current questions, and moves answers found earlier to their current rarity. */
export function updateFoundAnswers(questions, rarityMeta) {
  currentBank = { questionMap: new Map(questions.map((q) => [q.id, q])), rarityMeta };
  const update = (stats, save) => {
    const before = JSON.stringify(stats.foundAnswers);
    refileFoundAnswers(stats.foundAnswers);
    if (JSON.stringify(stats.foundAnswers) !== before) save(stats);
  };
  // Guest stats need it too, as they come back when the player logs out
  if (isAccountOpen()) update(loadGuestStats(), saveGuestStats);
  update(loadStats(), saveStats);
}

export function cleanupLegacyFoundAnswers(questions = [], resolveTileSvg = null) {
  const stats = loadStats();
  const questionMap = new Map(questions.map((q) => [q.id, q]));
  let dirty = false;

  for (const [qId, tiersObj] of Object.entries(stats.foundAnswers || {})) {
    if (!tiersObj || typeof tiersObj !== 'object') continue;
    const question = questionMap.get(qId);
    let tileLookup = null;

    for (const rarity of TIER_ORDER) {
      const list = tiersObj[rarity];
      if (!Array.isArray(list)) continue;

      const seen = new Set();
      const next = [];

      for (const rawItem of list) {
        const str = String(rawItem ?? '').trim();
        if (!str) {
          dirty = true;
          continue;
        }

        let canonical = str;
        if (isSvgMarkup(str) && question?.type === 'visual_grid_hunt') {
          if (tileLookup === null) {
            tileLookup = buildVisualSvgLookup(question, resolveTileSvg);
          }
          const mappedId = tileLookup.get(normalizeFoundKey(str));
          if (mappedId) {
            canonical = mappedId;
            dirty = true;
          } else if (typeof resolveTileSvg === 'function') {
            dirty = true;
            continue;
          }
        }

        const key = normalizeFoundKey(canonical);
        if (seen.has(key)) {
          dirty = true;
          continue;
        }
        seen.add(key);
        next.push(canonical);
      }

      if (next.length !== list.length || next.some((v, i) => v !== list[i])) {
        tiersObj[rarity] = next;
        dirty = true;
      }
    }
  }

  if (dirty) saveStats(stats);
  return stats;
}

export function getBestFoundTier(stats, questionId, rarityMeta = null) {
  const tiersObj = stats?.foundAnswers?.[questionId];
  if (!tiersObj || typeof tiersObj !== 'object') return null;

  for (const tier of TIER_ORDER) {
    if (Array.isArray(tiersObj[tier]) && tiersObj[tier].length > 0) {
      const label =
        rarityMeta?.[tier]?.label ||
        tier.charAt(0).toUpperCase() + tier.slice(1);
      return { rarity: tier, label };
    }
  }
  return null;
}

export function hasFoundAnswer(stats, questionId, answerDisplay, answerId = null) {
  const tiersObj = stats?.foundAnswers?.[questionId];
  if (!tiersObj || typeof tiersObj !== 'object') return false;

  const candidateKeys = new Set();
  if (answerId) {
    const cleanId = String(answerId).trim();
    if (cleanId) candidateKeys.add(normalizeFoundKey(cleanId));
  }
  if (answerDisplay) {
    const cleanDisplay = String(answerDisplay).trim();
    if (cleanDisplay) candidateKeys.add(normalizeFoundKey(cleanDisplay));
  }
  if (candidateKeys.size === 0) return false;

  for (const tier of TIER_ORDER) {
    const list = tiersObj[tier];
    if (!Array.isArray(list)) continue;
    if (list.some((item) => candidateKeys.has(normalizeFoundKey(item)))) {
      return true;
    }
  }
  return false;
}

export function recordFoundAnswer({ questionId, rarity, answerDisplay, answerId = null }) {
  const stats = loadStats();
  if (!questionId || !TIER_ORDER.includes(rarity)) {
    return { stats, isNewDiscovery: false };
  }

  const cleanId = answerId ? String(answerId).trim() : '';
  const cleanDisplay = String(answerDisplay ?? '').trim();
  const storedValue = cleanId || cleanDisplay;
  if (!storedValue) {
    return { stats, isNewDiscovery: false };
  }

  if (!stats.foundAnswers[questionId] || typeof stats.foundAnswers[questionId] !== 'object') {
    stats.foundAnswers[questionId] = {};
  }
  if (!Array.isArray(stats.foundAnswers[questionId][rarity])) {
    stats.foundAnswers[questionId][rarity] = [];
  }

  // An Obsurd answer scores less against a different challenge, but it isn't a new discovery
  const isChallengeAnswer = currentBank?.questionMap.get(questionId)?.challenge && rarity !== 'mathillion' &&
    stats.foundAnswers[questionId].mathillion?.some((item) => normalizeFoundKey(item) === normalizeFoundKey(storedValue));
  if (isChallengeAnswer) return { stats, isNewDiscovery: false };

  const list = stats.foundAnswers[questionId][rarity];
  const candidateKeys = new Set([normalizeFoundKey(storedValue)]);
  if (cleanDisplay) {
    candidateKeys.add(normalizeFoundKey(cleanDisplay));
  }

  const existingIdx = list.findIndex((item) => candidateKeys.has(normalizeFoundKey(item)));
  if (existingIdx !== -1) {
    if (cleanId && isSvgMarkup(list[existingIdx])) {
      list[existingIdx] = cleanId;
      saveStats(stats);
    }
    return { stats, isNewDiscovery: false };
  }

  list.push(storedValue);
  const isBeaten = storedValue === SWEEP_FOUND && keepBestSweep(stats.foundAnswers[questionId]) !== rarity;
  saveStats(stats);
  return { stats, isNewDiscovery: !isBeaten };
}

/**
 * Starts a day, or picks up its unfinished first attempt. Until that attempt is finished
 * it is saved as `round`, so quitting or refreshing can't be used to start it again.
 */
export function recordRunStart({ day, date, questionIds = [], isToday = false }) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);

  if (record.round) {
    // Coming back on a later day means it can no longer be finished on time
    const isFullyAnswered = record.round.items.length === record.round.questionIds.length;
    if (!isToday && !isFullyAnswered) record.round.startedAsToday = false;
    saveStats(stats);
    return { stats, attemptNumber: record.round.attempt, round: record.round };
  }

  if (!isAccountOpen()) rememberGuestTry(record.day, stats.season);
  record.attempts += 1;
  record.lastPlayedAt = new Date().toISOString();
  if (!record.completed && questionIds.length) {
    record.round = {
      attempt: record.attempts,
      startedAsToday: isToday,
      questionIds: [...questionIds],
      items: [],
      current: null
    };
  }
  saveStats(stats);
  return { stats, attemptNumber: record.attempts, round: record.round || null };
}

function updateRound(day, change) {
  const stats = loadStats();
  const round = stats.days[String(day)]?.round;
  if (!round) return;
  change(round);
  saveStats(stats);
}

/** Saves when the current question's timer starts, and any tiles dealt for it. */
export function saveRoundQuestion(day, { index, startsAt, tiles = [] }) {
  updateRound(day, (round) => {
    if (index === round.items.length) round.current = { index, startsAt, tiles };
  });
}

/** Saves a finished question so it can't be answered again. */
export function saveRoundAnswer(day, entry) {
  updateRound(day, (round) => {
    const item = normalizeHistoryItem(entry);
    if (item.questionId !== round.questionIds[round.items.length]) return;
    round.items.push({
      ...item,
      answer: String(entry.answer ?? ''),
      answerDisplay: String(entry.answerDisplay ?? ''),
      triedAnswer: String(entry.triedAnswer ?? ''),
      triedDisplay: String(entry.triedDisplay ?? ''),
      isNewDiscovery: Boolean(entry.isNewDiscovery)
    });
    round.current = null;
  });
}

export function discardRound(day) {
  const stats = loadStats();
  delete stats.days[String(day)]?.round;
  saveStats(stats);
}

export const createDayRecord = (day, date) => normalizeDay({ date }, day);

/**
 * Adds a finished run to a day's record and returns whether it's a new best. The server
 * uses this too, so saved accounts follow the same rules as this device.
 */
export function addRunToDay(record, { score, attemptNumber, isToday = false, history = [] }) {
  const isFirstCompletion = !record.completed;
  const prevBest = record.bestScore;
  const isNewBest = score > 0 && (isFirstCompletion || score > prevBest);
  const hadBestItems = Boolean(getBestItems(record));

  record.completed = true;
  record.completedRuns += 1;
  record.lastPlayedAt = new Date().toISOString();

  if (record.firstScore === null) {
    record.firstScore = score;
  }
  if (isFirstCompletion || score > prevBest || record.bestScoreAttempt === null) {
    record.bestScore = Math.max(prevBest, score);
    record.bestScoreAttempt = attemptNumber ?? record.attempts;
  }
  const items = (Array.isArray(history) ? history : []).map(normalizeHistoryItem);
  if (!isFirstCompletion && items.length && (score > prevBest || (score === prevBest && !hadBestItems))) {
    record.bestRun = items.map(toBestItem);
  }
  if (items.some((item) => item.rarity === 'mathillion')) {
    record.hitMathillion = true;
  }

  if (isFirstCompletion) {
    record.onTime = Boolean(isToday);
    if (items.length) {
      record.firstRunBreakdown = items;
      const timed = items.filter((item) => item.timeTakenSec !== null);
      record.firstRunTimeSec = timed.length
        ? Number(timed.reduce((sum, item) => sum + item.timeTakenSec, 0).toFixed(1))
        : null;
    }
  } else {
    for (const item of items) {
      if (!item.questionId) continue;
      const { type, strand, tier } = item;
      record.replays[item.questionId] ??= { type, strand, tier, ...createEmptyStatBucket() };
      applyEntryToBucket(record.replays[item.questionId], item);
    }
  }
  delete record.round;
  return isNewBest;
}

/**
 * Combines an account's record of a day with one played as a guest. The account's first
 * attempt stands. Taking the higher counts, not the sum, means doing it twice is harmless.
 */
export function mergeDayRecords(account, guest) {
  const merged = {
    ...account,
    attempts: Math.max(account.attempts, guest.attempts),
    completedRuns: Math.max(account.completedRuns, guest.completedRuns),
    onTime: account.onTime || guest.onTime,
    hitMathillion: account.hitMathillion || guest.hitMathillion,
    replays: { ...guest.replays, ...account.replays }
  };
  if (guest.bestScore > account.bestScore) {
    merged.bestScore = guest.bestScore;
    merged.bestScoreAttempt = guest.bestScoreAttempt;
    const guestBest = getBestItems(guest);
    delete merged.bestRun;
    if (guestBest) merged.bestRun = guestBest.map(toBestItem);
  }
  if ((guest.lastPlayedAt ?? '') > (account.lastPlayedAt ?? '')) {
    merged.lastPlayedAt = guest.lastPlayedAt;
  }
  return merged;
}

export function recordRunComplete({
  day,
  date,
  score,
  attemptNumber,
  isToday = false,
  history = []
}) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);
  const isNewBest = addRunToDay(record, { score, attemptNumber, isToday, history });

  saveStats(stats);

  if (isAccountOpen()) {
    savePendingRounds([
      ...loadPendingRounds(),
      {
        season: stats.season,
        roundId: generatePlayerId(),
        day: record.day,
        startedAsToday: Boolean(isToday),
        guestTries: getGuestTries(record.day),
        // Wrong answers are never sent, because a player could have typed anything
        answers: history.map((item) => ({
          questionId: item.question.id,
          answer: item.result.points > 0 ? item.answer || item.answerDisplay : '',
          ...(item.question.challenge ? { challenge: item.question.challenge.text } : {}),
          skipped: Boolean(item.skipped),
          timedOut: Boolean(item.timedOut),
          timeTakenSec: item.timeTakenSec ?? null
        }))
      }
    ]);
  }

  return { stats, dayRecord: record, isNewBest };
}

/* =========================================
   2. Stats Aggregation Helpers (for Stats Page)
   ========================================= */
function formatTypeLabel(typeKey) {
  if (STAT_TYPE_LABELS[typeKey]) return STAT_TYPE_LABELS[typeKey];
  return String(typeKey || 'Other')
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function summarizeBucket(bucket) {
  const b = normalizeStatBucket(bucket);
  const played = b.played;
  const hits = played - (b.rarities.miss || 0);

  const rarityPct = {};
  for (const key of STAT_RARITIES) {
    rarityPct[key] = played > 0 ? Math.round((b.rarities[key] / played) * 100) : 0;
  }

  return {
    played,
    answered: b.answered,
    skipped: b.skipped,
    timedOut: b.timedOut,
    hits,
    misses: b.rarities.miss || 0,
    totalPoints: b.totalPoints,
    avgPoints: played > 0 ? Number((b.totalPoints / played).toFixed(1)) : 0,
    accuracyPct: played > 0 ? Math.round((hits / played) * 100) : 0,
    mathillionCount: b.rarities.mathillion || 0,
    mathillionRatePct:
      played > 0 ? Number(((b.rarities.mathillion / played) * 100).toFixed(1)) : 0,
    avgTimeSec:
      b.timedCount > 0 ? Number((b.totalTimeSec / b.timedCount).toFixed(1)) : null,
    rarities: { ...b.rarities },
    rarityPct
  };
}

function summarizeGroupedStats(groupMap, labelFormatter = (k) => k) {
  return Object.entries(groupMap || {})
    .map(([key, entry]) => {
      const all = summarizeBucket(entry?.all);
      const first = summarizeBucket(entry?.first);
      return {
        key,
        label: labelFormatter(key),
        all,
        first
      };
    })
    .filter((row) => row.all.played > 0)
    .sort((a, b) => b.all.played - a.all.played || b.all.avgPoints - a.all.avgPoints);
}

function buildScoreBands(completedDays, maxRoundScore = 500) {
  const step = Math.max(50, Math.round(maxRoundScore / 5));
  const bands = [
    { label: `0–${step - 1}`, min: 0, max: step - 1, count: 0 },
    { label: `${step}–${step * 2 - 1}`, min: step, max: step * 2 - 1, count: 0 },
    { label: `${step * 2}–${step * 3 - 1}`, min: step * 2, max: step * 3 - 1, count: 0 },
    { label: `${step * 3}–${step * 4 - 1}`, min: step * 3, max: step * 4 - 1, count: 0 },
    { label: `${step * 4}–${maxRoundScore - 1}`, min: step * 4, max: maxRoundScore - 1, count: 0 },
    { label: `${maxRoundScore}`, min: maxRoundScore, max: Infinity, count: 0 }
  ];

  for (const rec of completedDays) {
    const score = toFiniteNumberOrNull(rec.firstScore);
    if (score === null) continue;
    const band = bands.find((b) => score >= b.min && score <= b.max);
    if (band) band.count += 1;
  }

  const maxCount = Math.max(0, ...bands.map((b) => b.count));
  return bands.map((b) => ({
    label: b.label,
    count: b.count,
    pct: maxCount > 0 ? Math.round((b.count / maxCount) * 100) : 0
  }));
}

function summarizeDiscoveries(foundAnswers = {}, totalQuestions = 0) {
  const byRarity = {
    mathillion: 0,
    epic: 0,
    rare: 0,
    uncommon: 0,
    common: 0
  };
  let totalFound = 0;
  let questionsTouched = 0;

  for (const tiersObj of Object.values(foundAnswers || {})) {
    if (!tiersObj || typeof tiersObj !== 'object') continue;
    let qCount = 0;
    for (const tierKey of TIER_ORDER) {
      const list = Array.isArray(tiersObj[tierKey]) ? tiersObj[tierKey] : [];
      byRarity[tierKey] += list.length;
      qCount += list.length;
    }
    if (qCount > 0) {
      questionsTouched += 1;
      totalFound += qCount;
    }
  }

  return {
    totalFound,
    byRarity,
    questionsTouched,
    totalQuestions
  };
}

export function getStatsSummary(
  statsInput = null,
  { latestDayNumber = null, maxRoundScore = 500, questions = [] } = {}
) {
  const stats = statsInput || loadStats();
  const allDays = Object.values(stats.days || {});
  const completedDays = allDays
    .filter((d) => d && d.completed)
    .sort((a, b) => (Number(b.day) || 0) - (Number(a.day) || 0));

  const daysCompleted = completedDays.length;
  const totalCompletedRuns = allDays.reduce(
    (sum, d) => sum + toSafeNonNegInt(d?.completedRuns),
    0
  );
  const totalAttempts = allDays.reduce(
    (sum, d) => sum + toSafeNonNegInt(d?.attempts),
    0
  );

  const firstScores = completedDays
    .map((d) => toFiniteNumberOrNull(d.firstScore))
    .filter((v) => v !== null);
  const bestScores = completedDays
    .map((d) => toFiniteNumberOrNull(d.bestScore))
    .filter((v) => v !== null);

  const avgFirstScore = firstScores.length
    ? Math.round(firstScores.reduce((s, v) => s + v, 0) / firstScores.length)
    : null;
  const avgBestScore = bestScores.length
    ? Math.round(bestScores.reduce((s, v) => s + v, 0) / bestScores.length)
    : null;

  let bestDayScore = null;
  let bestDayNumber = null;
  for (const d of completedDays) {
    const score = toFiniteNumberOrNull(d.bestScore);
    if (score !== null && (bestDayScore === null || score > bestDayScore)) {
      bestDayScore = score;
      bestDayNumber = d.day;
    }
  }

  const daysWithMathillion = completedDays.filter((d) => d.hitMathillion).length;
  const streaks = getStreaks(stats);
  const currentStreak =
    latestDayNumber !== null ? getDisplayStreak(stats, latestDayNumber) : streaks.current;

  const qs = buildQuestionStats(completedDays);
  const allQ = summarizeBucket(qs.totals.all);
  const firstQ = summarizeBucket(qs.totals.first);

  return {
    identity: {
      playerId: stats.playerId,
      playerName: stats.playerName,
      authMode: stats.authMode || 'guest',
      isLoggedIn: stats.authMode === 'account' && Boolean(stats.sessionToken),
      lastSyncedAt: stats.lastSyncedAt || null
    },
    overview: {
      currentStreak,
      bestStreak: streaks.best,
      daysCompleted,
      totalCompletedRuns,
      totalAttempts,
      totalMathillions: completedDays.reduce((sum, d) => sum + countDayMathillions(d), 0),
      daysWithMathillion,
      avgFirstScore,
      avgBestScore,
      bestDayScore,
      bestDayNumber,
      avgQuestionTimeSec: allQ.avgTimeSec,
      maxRoundScore
    },
    questions: {
      all: allQ,
      first: firstQ
    },
    byType: summarizeGroupedStats(qs.byType, formatTypeLabel),
    byStrand: summarizeGroupedStats(qs.byStrand),
    byTier: summarizeGroupedStats(qs.byTier),
    discoveries: summarizeDiscoveries(stats.foundAnswers, questions.length),
    scoreBands: buildScoreBands(completedDays, maxRoundScore),
    recentDays: completedDays
  };
}
