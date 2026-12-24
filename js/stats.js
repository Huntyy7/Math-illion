/**
 * Math-illion Player Stats, Streaks & Discovery Tracker
 * Saves to localStorage. Answer scoring lives in scoring.js.
 */

import { TIER_ORDER, isSvgMarkup, normalizeFoundKey } from './scoring.js';
import { generateUsername } from './usernames.js';

const STATS_KEY = 'mathillion_stats_v3';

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

function createEmptyQuestionStats() {
  return {
    totals: createEmptyStatBucket(),
    firstRuns: createEmptyStatBucket(),
    byType: {},
    byStrand: {},
    byTier: {}
  };
}

function createEmptyStats() {
  return {
    version: 3,
    playerId: generatePlayerId(),
    playerName: generateUsername(),
    authMode: 'guest',
    sessionToken: null,
    lastSyncedAt: null,
    currentStreak: 0,
    bestStreak: 0,
    lastStreakDay: null,
    mathillionCount: 0,
    days: {},
    foundAnswers: {},
    questionStats: createEmptyQuestionStats()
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

function normalizeGroupedStatMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  for (const [key, entry] of Object.entries(rawMap)) {
    const cleanKey = String(key ?? '').trim();
    if (!cleanKey || !entry || typeof entry !== 'object') continue;
    out[cleanKey] = {
      all: normalizeStatBucket(entry.all),
      first: normalizeStatBucket(entry.first)
    };
  }
  return out;
}

function normalizeQuestionStats(raw) {
  const base = createEmptyQuestionStats();
  if (!raw || typeof raw !== 'object') return base;
  base.totals = normalizeStatBucket(raw.totals);
  base.firstRuns = normalizeStatBucket(raw.firstRuns);
  base.byType = normalizeGroupedStatMap(raw.byType);
  base.byStrand = normalizeGroupedStatMap(raw.byStrand);
  base.byTier = normalizeGroupedStatMap(raw.byTier);
  return base;
}

function migrateStats(saved) {
  if (!saved || typeof saved !== 'object') {
    return { stats: createEmptyStats(), migrated: true };
  }

  // Only treat as valid existing stats if it has recognizable structure
  const hasKnownShape =
    saved.version >= 2 ||
    (saved.days && typeof saved.days === 'object') ||
    (saved.foundAnswers && typeof saved.foundAnswers === 'object');

  if (!hasKnownShape) {
    return { stats: createEmptyStats(), migrated: true };
  }

  let migrated = false;
  const stats = { ...saved };

  if (stats.version !== 3) {
    stats.version = 3;
    migrated = true;
  }
  if (!stats.playerId || typeof stats.playerId !== 'string') {
    stats.playerId = generatePlayerId();
    migrated = true;
  }
  if (!stats.playerName || typeof stats.playerName !== 'string' || !stats.playerName.trim()) {
    stats.playerName = generateUsername();
    migrated = true;
  }
  if (stats.authMode !== 'guest' && stats.authMode !== 'account') {
    stats.authMode = 'guest';
    migrated = true;
  }
  if (stats.sessionToken === undefined) {
    stats.sessionToken = null;
    migrated = true;
  }
  if (stats.lastSyncedAt === undefined) {
    stats.lastSyncedAt = null;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.currentStreak))) {
    stats.currentStreak = 0;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.bestStreak))) {
    stats.bestStreak = 0;
    migrated = true;
  }
  if (stats.lastStreakDay === undefined) {
    stats.lastStreakDay = null;
    migrated = true;
  }
  if (!Number.isFinite(Number(stats.mathillionCount))) {
    stats.mathillionCount = 0;
    migrated = true;
  }
  if (!stats.days || typeof stats.days !== 'object' || Array.isArray(stats.days)) {
    stats.days = {};
    migrated = true;
  }
  if (
    !stats.foundAnswers ||
    typeof stats.foundAnswers !== 'object' ||
    Array.isArray(stats.foundAnswers)
  ) {
    stats.foundAnswers = {};
    migrated = true;
  }
  if (!stats.questionStats || typeof stats.questionStats !== 'object') {
    stats.questionStats = createEmptyQuestionStats();
    migrated = true;
  } else {
    stats.questionStats = normalizeQuestionStats(stats.questionStats);
  }

  return { stats, migrated };
}

function toDayNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function ensureDayRecord(stats, day, date) {
  const dayNum = toDayNumber(day) ?? day;
  const key = String(dayNum);
  if (!stats.days[key]) {
    stats.days[key] = {
      day: dayNum,
      date,
      attempts: 0,
      completedRuns: 0,
      completed: false,
      firstScore: null,
      bestScore: 0,
      bestScoreAttempt: null,
      hitMathillion: false,
      firstRunBreakdown: null,
      firstRunTimeSec: null,
      lastPlayedAt: null
    };
  } else {
    if (stats.days[key].firstRunBreakdown === undefined) {
      stats.days[key].firstRunBreakdown = null;
    }
    if (stats.days[key].firstRunTimeSec === undefined) {
      stats.days[key].firstRunTimeSec = null;
    }
  }
  return stats.days[key];
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore quota/storage restrictions silently
  }
}

export function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY));
    if (raw && typeof raw === 'object') {
      const { stats, migrated } = migrateStats(raw);
      if (migrated) saveStats(stats);
      return stats;
    }
  } catch {
    // Ignore storage read errors
  }
  const fresh = createEmptyStats();
  saveStats(fresh);
  return fresh;
}

export function saveStatsSnapshot(rawStats) {
  const { stats } = migrateStats(rawStats);
  saveStats(stats);
  return stats;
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
  const fresh = createEmptyStats();
  saveStats(fresh);
  return fresh;
}

export function getDayRecord(stats, day) {
  return stats.days?.[String(day)] || null;
}

export function getDisplayStreak(stats, latestDayNumber) {
  const lastDay = toDayNumber(stats?.lastStreakDay);
  const latestDay = toDayNumber(latestDayNumber);
  if (lastDay === null || latestDay === null) return 0;
  if (lastDay >= latestDay - 1) {
    return Math.max(0, Number(stats.currentStreak) || 0);
  }
  return 0;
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

function recordGroupStat(groupMap, key, item, isFirstCompletion) {
  const cleanKey = String(key ?? '').trim();
  if (!cleanKey) return;
  if (!groupMap[cleanKey]) {
    groupMap[cleanKey] = {
      all: createEmptyStatBucket(),
      first: createEmptyStatBucket()
    };
  }
  applyEntryToBucket(groupMap[cleanKey].all, item);
  if (isFirstCompletion) {
    applyEntryToBucket(groupMap[cleanKey].first, item);
  }
}

function normalizeHistoryItem(entry) {
  const q = entry?.question || {};
  const result = entry?.result || {};
  const rarity = STAT_RARITIES.includes(result.rarity) ? result.rarity : 'miss';
  const rawTime = toFiniteNumberOrNull(entry?.timeTakenSec);
  const timeTakenSec =
    rawTime !== null && rawTime >= 0 ? Number(rawTime.toFixed(1)) : null;

  return {
    questionId: q.id || entry?.questionId || null,
    type: q.type || entry?.type || 'unknown',
    strand: q.strand || entry?.strand || 'General',
    tier: q.tier || entry?.tier || 'Crossover',
    rarity,
    points: toSafeNonNegNum(result.points ?? entry?.points),
    timedOut: Boolean(entry?.timedOut),
    skipped: Boolean(entry?.skipped),
    timeTakenSec
  };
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
  saveStats(stats);
  return { stats, isNewDiscovery: true };
}

export function recordRunStart({ day, date }) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);
  record.attempts += 1;
  record.lastPlayedAt = new Date().toISOString();
  saveStats(stats);
  return { stats, attemptNumber: record.attempts };
}

async function syncLeaderboardEntry(_payload) {
  // Phase 3: POST to Cloudflare Worker /api/sync
}

export function recordRunComplete({
  day,
  date,
  score,
  mathillionsInRound = 0,
  attemptNumber,
  isToday = false,
  history = []
}) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);

  const wasCompleted = Boolean(record.completed);
  const isFirstCompletion = !wasCompleted;
  const prevBest = record.bestScore;
  const isNewBest = score > 0 && (isFirstCompletion || score > prevBest);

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
  if (mathillionsInRound > 0) {
    record.hitMathillion = true;
    stats.mathillionCount += mathillionsInRound;
  }

  if (Array.isArray(history) && history.length > 0) {
    const normalizedItems = history.map(normalizeHistoryItem);
    const qs = stats.questionStats;

    for (const item of normalizedItems) {
      applyEntryToBucket(qs.totals, item);
      if (isFirstCompletion) {
        applyEntryToBucket(qs.firstRuns, item);
      }
      recordGroupStat(qs.byType, item.type, item, isFirstCompletion);
      recordGroupStat(qs.byStrand, item.strand, item, isFirstCompletion);
      recordGroupStat(qs.byTier, item.tier, item, isFirstCompletion);
    }

    if (isFirstCompletion) {
      record.firstRunBreakdown = normalizedItems;
      const timed = normalizedItems.filter((item) => item.timeTakenSec !== null);
      record.firstRunTimeSec = timed.length
        ? Number(timed.reduce((sum, item) => sum + item.timeTakenSec, 0).toFixed(1))
        : null;
    }
  }

  if (isToday) {
    const dayNum = toDayNumber(day);
    const lastDay = toDayNumber(stats.lastStreakDay);
    if (dayNum !== null && (lastDay === null || dayNum > lastDay)) {
      stats.currentStreak =
        lastDay !== null && lastDay === dayNum - 1
          ? (Number(stats.currentStreak) || 0) + 1
          : 1;
      stats.bestStreak = Math.max(Number(stats.bestStreak) || 0, stats.currentStreak);
      stats.lastStreakDay = dayNum;
    }
  }

  saveStats(stats);

  syncLeaderboardEntry({
    playerId: stats.playerId,
    playerName: stats.playerName,
    day: record.day,
    date: record.date,
    bestScore: record.bestScore,
    firstScore: record.firstScore,
    bestScoreAttempt: record.bestScoreAttempt,
    attempts: record.attempts,
    hitMathillion: record.hitMathillion,
    updatedAt: record.lastPlayedAt
  });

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
  const currentStreak =
    latestDayNumber !== null
      ? getDisplayStreak(stats, latestDayNumber)
      : toSafeNonNegInt(stats.currentStreak);

  const qs = normalizeQuestionStats(stats.questionStats);
  const allQ = summarizeBucket(qs.totals);
  const firstQ = summarizeBucket(qs.firstRuns);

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
      bestStreak: toSafeNonNegInt(stats.bestStreak),
      daysCompleted,
      totalCompletedRuns,
      totalAttempts,
      totalMathillions: toSafeNonNegInt(stats.mathillionCount),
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
