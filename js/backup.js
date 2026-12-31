/**
 * Obsurd Backup Codes
 * Turns this device's stats into a text code, and checks codes before they are restored.
 *
 * MTH2- = the packed form below, gzipped where the browser can (gzip also detects damage).
 * MTH1- (gzipped) and MTH0- (plain) are older codes holding the full stats. They still work.
 * Login details are never included.
 */

import { normalizeImportedStats } from './stats.js';

const MAX_CODE_LENGTH = 2_000_000;
const MAX_JSON_LENGTH = 10_000_000;

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'mathillion', 'miss'];
const DAY_MS = 86400000;

const DAMAGED = 'That code is incomplete or damaged. Copy the whole code and try again.';

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function gunzip(bytes) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    text += decoder.decode(value, { stream: true });
    if (text.length > MAX_JSON_LENGTH) throw new Error('Too large');
  }
}

const dateToNumber = (date) => (date ? Date.parse(date) / DAY_MS : null);
const numberToDate = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Drops empty values from the end of a list, because most lists finish with several. */
function trimEnd(list) {
  const out = [...list];
  while (out.length && !out.at(-1)) out.pop();
  return out;
}

/**
 * Shrinks stats to what can't be worked out again. Each question's ID, type, strand and
 * tier is written once, and points come from the rarity. Times are rounded to the second.
 * Results are strings such as "4,12" (rarity, time) because they compress better than lists.
 */
function packStats(stats) {
  const labels = [];
  const questions = [];
  const questionIndex = new Map();
  const points = {};

  const labelIndex = (label) => {
    if (!labels.includes(label)) labels.push(label);
    return labels.indexOf(label);
  };
  const getQuestionIndex = (id, { type, strand, tier }) => {
    if (!questionIndex.has(id)) {
      questionIndex.set(id, questions.length);
      questions.push([id, ...[type, strand, tier].map(labelIndex)]);
    }
    return questionIndex.get(id);
  };
  for (const { firstRunBreakdown } of Object.values(stats.days)) {
    for (const item of firstRunBreakdown || []) points[item.rarity] ??= item.points;
  }
  const pointsFor = (rarity) => points[rarity] ?? 0;

  const packItem = (item) =>
    trimEnd([
      RARITIES.indexOf(item.rarity),
      // Moved up by one so that 0 can mean "not timed"
      item.timeTakenSec === null ? 0 : Math.round(item.timeTakenSec) + 1,
      (item.timedOut ? 1 : 0) + (item.skipped ? 2 : 0),
      item.points - pointsFor(item.rarity)
    ]).join();

  const packReplay = (entry) => {
    const counts = RARITIES.map((rarity) => entry.rarities[rarity]);
    const expected = RARITIES.reduce((sum, r, i) => sum + counts[i] * pointsFor(r), 0);
    return trimEnd([
      trimEnd(counts).join('.'),
      Math.round(entry.totalTimeSec),
      entry.played - entry.timedCount,
      entry.skipped,
      entry.timedOut,
      entry.totalPoints - expected
    ]).join();
  };

  const days = Object.values(stats.days).map((d) => {
    const items = d.firstRunBreakdown || [];
    const firstIds = items.map((item) => item.questionId);
    const replays = Object.entries(d.replays);
    // Replays nearly always have the same questions in the same order as the first run
    const sameOrder = replays.every(([id], i) => id === firstIds[i]);

    return trimEnd([
      d.day,
      // Days run in step with dates, so this is nearly always the same number
      d.date ? dateToNumber(d.date) - d.day : null,
      (d.completed ? 1 : 0) + (d.onTime ? 2 : 0) + (d.hitMathillion ? 4 : 0),
      d.attempts,
      d.completedRuns,
      d.firstScore,
      d.bestScore,
      d.bestScoreAttempt,
      items.map((item) => (item.questionId ? getQuestionIndex(item.questionId, item) : -1)).join(),
      items.map(packItem).join('|'),
      replays.map(([, entry]) => packReplay(entry)).join('|'),
      sameOrder ? 0 : replays.map(([id, entry]) => getQuestionIndex(id, entry)).join(),
      d.round,
      (d.bestRun ?? []).map((item) => [item.questionId, RARITIES.indexOf(item.rarity), item.points].join()).join('|')
    ]);
  });

  const { season, playerId, playerName, bestStreakFloor, foundAnswers } = stats;
  return { season, playerId, playerName, bestStreakFloor, points, labels, questions, days, foundAnswers };
}

function unpackStats(packed) {
  const points = packed.points ?? {};
  const pointsFor = (rarity) => points[rarity] ?? 0;
  const getQuestion = (index) => {
    const [id, type, strand, tier] = packed.questions[index] ?? [];
    return {
      id,
      details: {
        type: packed.labels[type],
        strand: packed.labels[strand],
        tier: packed.labels[tier]
      }
    };
  };
  const splitList = (text, separator = ',') => (text ? text.split(separator) : []);
  const splitNumbers = (text, separator) => splitList(text, separator).map(Number);

  const unpackItem = (text, question) => {
    const [rarityIndex = 0, time = 0, flags = 0, extraPoints = 0] =
      splitNumbers(text);
    const rarity = RARITIES[rarityIndex];
    return {
      questionId: question.id ?? null,
      ...question.details,
      rarity,
      points: pointsFor(rarity) + extraPoints,
      timedOut: Boolean(flags & 1),
      skipped: Boolean(flags & 2),
      timeTakenSec: time > 0 ? time - 1 : null
    };
  };

  const unpackReplay = (text, question) => {
    const [countText, ...rest] = text.split(',');
    const [totalTimeSec = 0, untimed = 0, skipped = 0, timedOut = 0, extraPoints = 0] =
      rest.map(Number);
    const counts = splitNumbers(countText, '.');
    const played = counts.reduce((sum, n) => sum + n, 0);
    const totalPoints = counts.reduce((sum, n, i) => sum + n * pointsFor(RARITIES[i]), extraPoints);
    const rarities = Object.fromEntries(RARITIES.map((rarity, i) => [rarity, counts[i] ?? 0]));
    return [
      question.id,
      {
        ...question.details,
        played,
        answered: played - skipped - timedOut,
        skipped,
        timedOut,
        totalPoints,
        totalTimeSec,
        timedCount: played - untimed,
        rarities
      }
    ];
  };

  const days = {};
  for (const [
    day, dateOffset, flags = 0, attempts, completedRuns, firstScore, bestScore, bestScoreAttempt,
    order = '', items = '', replays = '', replayOrder = 0, round, bestRun = ''
  ] of packed.days) {
    const asked = splitNumbers(order).map(getQuestion);
    const replayed = replayOrder === 0 ? asked : splitNumbers(replayOrder).map(getQuestion);
    const firstRunBreakdown = splitList(items, '|').map((text, i) => unpackItem(text, asked[i]));
    const timed = firstRunBreakdown.filter((item) => item.timeTakenSec !== null);
    days[day] = {
      date: typeof dateOffset === 'number' ? numberToDate(dateOffset + day) : null,
      completed: Boolean(flags & 1),
      onTime: Boolean(flags & 2),
      hitMathillion: Boolean(flags & 4),
      attempts,
      completedRuns,
      firstScore,
      bestScore,
      bestScoreAttempt,
      firstRunBreakdown,
      firstRunTimeSec: timed.length
        ? timed.reduce((sum, item) => sum + item.timeTakenSec, 0)
        : null,
      replays: Object.fromEntries(
        splitList(replays, '|').map((text, i) => unpackReplay(text, replayed[i]))
      ),
      round,
      bestRun: splitList(bestRun, '|').map((text) => {
        const [questionId, rarity, points] = text.split(',');
        return { questionId, rarity: RARITIES[rarity], points: Number(points) };
      })
    };
  }

  const { season, playerId, playerName, bestStreakFloor, foundAnswers } = packed;
  return { version: 4, season, playerId, playerName, bestStreakFloor, days, foundAnswers };
}

export async function createBackupCode(stats) {
  const json = JSON.stringify({ ...packStats(stats), savedAt: new Date().toISOString() });
  const bytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'function') return `MTH2-${toBase64Url(bytes)}`;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return `MTH2-${toBase64Url(new Uint8Array(await new Response(stream).arrayBuffer()))}`;
}

/** Returns { stats, savedAt }, or throws an Error whose message can be shown to the player. */
export async function readBackupCode(input, season) {
  const code = String(input ?? '').replace(/\s+/g, '');
  if (!code) throw new Error('Paste a backup code first.');

  const match = code.length <= MAX_CODE_LENGTH && code.match(/^MTH(\d+)-([\w-]+)$/i);
  if (!match) throw new Error('That isn’t an Obsurd backup code. They start with “MTH”.');
  const format = Number(match[1]);
  if (format > 2) {
    throw new Error('That code is from a newer version of Obsurd. Refresh the page and try again.');
  }

  let bytes;
  try {
    bytes = fromBase64Url(match[2]);
  } catch {
    throw new Error(DAMAGED);
  }

  const isGzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzipped && typeof DecompressionStream !== 'function') {
    throw new Error('This browser is too old to read that code. Update it or try another browser.');
  }

  let raw;
  let savedStats;
  try {
    raw = JSON.parse(isGzipped ? await gunzip(bytes) : new TextDecoder().decode(bytes));
    savedStats = format === 2 ? unpackStats(raw) : raw;
  } catch {
    throw new Error(DAMAGED);
  }

  const stats = normalizeImportedStats(savedStats);
  if (!stats) throw new Error(DAMAGED);
  if (stats.season !== season) {
    throw new Error('That backup is from before the game was restarted, so it can’t be restored.');
  }
  const savedAt = Number.isFinite(Date.parse(raw.savedAt))
    ? new Date(raw.savedAt).toISOString()
    : null;
  return { stats, savedAt };
}
