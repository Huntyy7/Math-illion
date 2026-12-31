#!/usr/bin/env node
/**
 * Obsurd Automatic Daily Queue Scheduler
 *
 * Usage:
 *   node scripts/schedule-days.mjs
 *   node scripts/schedule-days.mjs --dry-run
 *   node scripts/schedule-days.mjs --reset --start-date=2026-12-22 --dry-run
 *   node scripts/schedule-days.mjs --reset --start-date=2026-12-22 --confirm-reset
 *   node scripts/schedule-days.mjs --today=2027-01-05 --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* =========================================
   CONFIGURATION
   ========================================= */
const CONFIG = {
  daysPath: 'data/days.json',

  // Scans all question files in data/ (recursively), skipping non-question files
  questionSources: ['data'],
  excludedPaths: ['data/days.json', 'data/config.json'],

  questionsField: 'questions',
  questionsPerDay: 5,

  // Keep 14 upcoming days queued in data/days.json
  queueDaysAhead: 14,

  // Lock today and the next 3 days (UTC) so players in every time zone,
  // and anyone with a cached copy, get the same questions
  freezeHorizonDays: 3,

  // With 10 active buckets and 5 slots/day, no bucket goes longer than 4 days
  maxTypeDroughtDays: 4,

  // Avoid scheduling a question within ±5 days of a future pinned day that uses it
  pinnedProximityBuffer: 5,

  // Each question's hidden "difficulty" is 1 (easy), 2 (medium) or 3 (hard). It rates how
  // hard it is for a Foundation student to score anything, not to find the best answer.
  // Together these allow 2 to 4 easy questions a day, and no more than 1 hard one.
  maxHardPerDay: 1,
  minEasyPerDay: 2,
  dayDifficulty: { min: 7, max: 9 },

  // Foundation students may not have met Higher-only topics, so a Higher question is never on
  // the same day as another one, or within this many days of one. 7 means one in any 7 days
  higherGapDays: 7,

  // How far down each bucket's list to look for a better fit on topic and difficulty
  topicSearchDepth: 8,

  // Keeping questions apart must never bring one back sooner than this
  minRestDays: 14,

  // Makes new questions last longer by mixing in repeats, a few more as the game goes on.
  // Days before the first step are all new. After that, a day only has more repeats than
  // this if there are no new questions left. The first step can't be earlier than
  // minRestDays allows
  repeatSteps: [
    { fromDay: 15, repeats: 1 },
    { fromDay: 25, repeats: 2 },
    { fromDay: 35, repeats: 3 }
  ],

  // Grouped buckets (13 raw types -> 10 scheduling buckets).
  // Each bucket is used once a day at most, so Clean Sweep never shares a day with a grid hunt,
  // and Dynamic Evaluation never shares one with Number Rack, as both are about building a calculation
  typeAliases: {
    visual_grid_hunt: 'grid_hunt',
    clean_sweep: 'grid_hunt',
    dynamic_eval: 'calculation',
    number_rack: 'calculation'
  },

  // Expected raw types (used only to warn you if a file has a typo)
  expectedTypes: new Set([
    'category_recall',
    'checklist',
    'clean_sweep',
    'counterexample',
    'dynamic_eval',
    'fill_gaps',
    'grid_hunt',
    'letter_constraint',
    'letter_rack',
    'number_gen',
    'number_rack',
    'venn',
    'visual_grid_hunt'
  ])
};

/* =========================================
   QUESTION BUCKET RESOLVER
   ========================================= */
function getQuestionBucket(question) {
  const rawType = String(question?.type ?? '').trim();
  if (!rawType) return 'unknown';
  return CONFIG.typeAliases[rawType] || rawType;
}

/* =========================================
   UTC DATE HELPERS (DST-SAFE)
   ========================================= */
function parseIsoDateUTC(iso) {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Invalid date "${iso}". Expected YYYY-MM-DD.`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function formatIsoDateUTC(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayUTC() {
  return formatIsoDateUTC(new Date());
}

function addDaysUTC(iso, deltaDays) {
  const dt = parseIsoDateUTC(iso);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDateUTC(dt);
}

function maxIsoDate(a, b) {
  return a >= b ? a : b;
}

/* =========================================
   DETERMINISTIC SEEDED PRNG (FNV-1a + Mulberry32)
   ========================================= */
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(items, seedStr) {
  const arr = [...items];
  const rand = mulberry32(hashString(seedStr));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* =========================================
   LOAD QUESTIONS & EXISTING DAYS.JSON
   ========================================= */
function isQuestionObject(item) {
  return Boolean(
    item &&
    typeof item === 'object' &&
    !Array.isArray(item) &&
    typeof item.id === 'string' &&
    item.id.trim() &&
    typeof item.type === 'string' &&
    item.type.trim()
  );
}

function extractQuestionArray(loaded) {
  const candidates = [];
  if (Array.isArray(loaded)) {
    candidates.push(...loaded);
  } else if (loaded && typeof loaded === 'object') {
    if (Array.isArray(loaded.default)) candidates.push(...loaded.default);
    if (Array.isArray(loaded.questions)) candidates.push(...loaded.questions);
    if (Array.isArray(loaded.QUESTIONS)) candidates.push(...loaded.QUESTIONS);
    if (loaded.default && Array.isArray(loaded.default.questions)) {
      candidates.push(...loaded.default.questions);
    }
    // Also handle files that export named arrays (e.g. export const VENN_QUESTIONS = [...])
    if (candidates.length === 0) {
      for (const val of Object.values(loaded)) {
        if (Array.isArray(val)) candidates.push(...val);
      }
    }
  }
  return candidates.filter(isQuestionObject);
}

async function loadQuestionsFromPath(targetPath, excludedSet) {
  const abs = path.resolve(targetPath);
  if (excludedSet.has(abs)) return [];
  if (!fs.existsSync(abs)) {
    throw new Error(`Question source not found: ${targetPath}`);
  }

  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    const entries = fs.readdirSync(abs).sort();
    const collected = [];
    for (const entry of entries) {
      const childPath = path.join(abs, entry);
      if (excludedSet.has(path.resolve(childPath))) continue;
      const childStat = fs.statSync(childPath);
      if (childStat.isDirectory() || /\.(json|m?js)$/i.test(entry)) {
        collected.push(...(await loadQuestionsFromPath(childPath, excludedSet)));
      }
    }
    return collected;
  }

  if (abs.endsWith('.json')) {
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    return extractQuestionArray(parsed);
  }

  if (/\.(m?js)$/i.test(abs)) {
    try {
      const mod = await import(pathToFileURL(abs).href);
      return extractQuestionArray(mod);
    } catch (err) {
      throw new Error(
        `Failed to import "${targetPath}": ${err.message}\n` +
        `If your JS files in data/ use ES module exports, add { "type": "module" } to package.json.`
      );
    }
  }

  return [];
}

async function loadAllQuestions() {
  const excludedSet = new Set([
    path.resolve(CONFIG.daysPath),
    ...CONFIG.excludedPaths.map((p) => path.resolve(p))
  ]);

  const seen = new Map();
  const unknownTypes = new Set();

  for (const src of CONFIG.questionSources) {
    const list = await loadQuestionsFromPath(src, excludedSet);
    for (const q of list) {
      const id = q.id.trim();
      if (seen.has(id)) {
        console.warn(`Warning: duplicate question ID "${id}" found — keeping latest definition.`);
      }
      if (!CONFIG.expectedTypes.has(q.type.trim())) {
        unknownTypes.add(q.type.trim());
      }
      seen.set(id, q);
    }
  }

  if (unknownTypes.size > 0) {
    console.warn(`Warning: unrecognised question type(s) found: ${[...unknownTypes].join(', ')}`);
  }

  return [...seen.values()];
}

function loadDaysFile(daysPath) {
  const abs = path.resolve(daysPath);
  if (!fs.existsSync(abs)) {
    return { days: [] };
  }

  const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error(`${daysPath} must be a JSON array.`);
  }
  return { days: raw };
}

function saveDaysFile(daysPath, days) {
  const abs = path.resolve(daysPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, `${JSON.stringify(days, null, 2)}\n`, 'utf8');
}

/* =========================================
   SIMILAR QUESTIONS
   ========================================= */
const getTopics = (question) => (Array.isArray(question.topics) ? question.topics : []);

const getDifficulty = (question) => question.difficulty ?? 2;

const isHigher = (question) => question?.tier === 'Higher';

/** How far a day's questions are from a fair spread of difficulty. 0 means they fit the rules. */
export function getUnfairness(questions) {
  const levels = questions.map(getDifficulty);
  const total = levels.reduce((sum, level) => sum + level, 0);
  const { min, max } = CONFIG.dayDifficulty;
  return (
    Math.max(0, questions.filter(isHigher).length - 1) +
    Math.max(0, levels.filter((level) => level === 3).length - CONFIG.maxHardPerDay) +
    Math.max(0, CONFIG.minEasyPerDay - levels.filter((level) => level === 1).length) +
    Math.max(0, min - total, total - max)
  );
}

/** Starts the day with an easy question, and keeps a hard one for fourth or fifth. */
export function orderByDifficulty(questions, seed) {
  const easy = questions.find((question) => getDifficulty(question) === 1);
  const rest = questions.filter((question) => question !== easy);
  const hard = rest.filter((question) => getDifficulty(question) === 3);
  const ordered = [...(easy ? [easy] : []), ...rest.filter((question) => !hard.includes(question))];
  for (const question of hard) ordered.splice(ordered.length - (hashString(seed) % 2), 0, question);
  return ordered;
}

/** How many of a day's questions should be ones players have already had. */
export const getRepeatTarget = (dayNum) =>
  CONFIG.repeatSteps.findLast((step) => dayNum >= step.fromDay)?.repeats ?? 0;

/** Every way to choose `count` items, starting with the first ones. */
function getChoices(items, count) {
  if (count === 0) return [[]];
  return items.flatMap((item, i) =>
    getChoices(items.slice(i + 1), count - 1).map((rest) => [item, ...rest])
  );
}

/** Every pair of questions in a day, so two questions that have met can be kept apart. */
export function getPairs(ids) {
  const sorted = [...ids].sort();
  return sorted.flatMap((a, i) => sorted.slice(i + 1).map((b) => `${a}+${b}`));
}

const getDayKey = (ids) => [...ids].sort().join('+');

/**
 * Takes one ranked list per bucket and picks one question from each, staying as close to the
 * top of every list as it can while keeping the day's difficulty fair and never repeating a
 * topic. It also avoids questions that have shared a day before. If that is impossible, it
 * picks the day that comes closest, but never the same five questions as another day.
 */
export function pickFairDay(rankedLists, { metPairs = new Set(), usedDays = new Set() } = {}) {
  const UNFAIR_COST = 10000;
  const CLASH_COST = 1000;
  const MET_COST = 100;
  const lists = rankedLists.map((list) => list.slice(0, CONFIG.topicSearchDepth));
  let best = null;
  let bestCost = Infinity;

  const search = (index, picked, topics, cost) => {
    if (cost >= bestCost) return;
    if (index === lists.length) {
      const total = cost + getUnfairness(picked) * UNFAIR_COST;
      if (total >= bestCost || usedDays.has(getDayKey(picked.map((question) => question.id)))) return;
      best = picked;
      bestCost = total;
      return;
    }
    lists[index].forEach((question, rank) => {
      const own = getTopics(question);
      const clashes = own.filter((topic) => topics.includes(topic)).length;
      const met = picked.filter((other) => metPairs.has(getPairs([other.id, question.id])[0])).length;
      search(
        index + 1,
        [...picked, question],
        [...topics, ...own],
        cost + rank + clashes * CLASH_COST + met * MET_COST
      );
    });
  };

  search(0, [], [], 0);
  // Only a tiny bank could run out of new days. A repeated day is better than an empty one
  if (!best) return pickFairDay(rankedLists, { metPairs });
  return best;
}

/* =========================================
   CORE SCHEDULER ALGORITHM
   ========================================= */
export function buildSchedule({ questions, existingDays, todayUTC, startDateOverride, reset }) {
  const questionById = new Map(questions.map((q) => [q.id.trim(), q]));

  // Group active (non-retired) questions into the scheduling buckets
  const buckets = new Map();
  for (const q of questions) {
    if (q.retired === true) continue;
    const bucket = getQuestionBucket(q);
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push(q);
  }

  const activeBucketNames = [...buckets.keys()].sort();
  if (activeBucketNames.length < CONFIG.questionsPerDay) {
    throw new Error(
      `Need at least ${CONFIG.questionsPerDay} active question buckets, found ${activeBucketNames.length}: ${activeBucketNames.join(', ')}`
    );
  }

  const freezeCutoff = addDaysUTC(todayUTC, CONFIG.freezeHorizonDays);

  const existingByDate = new Map();
  const sortedExisting = reset
    ? []
    : [...existingDays].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  for (const d of sortedExisting) {
    if (d?.date) existingByDate.set(d.date, d);
  }

  const firstDate = startDateOverride || sortedExisting[0]?.date || todayUTC;
  const firstDayNumber = reset ? 1 : (sortedExisting[0]?.day ?? 1);

  const targetEndDate = maxIsoDate(
    addDaysUTC(todayUTC, CONFIG.queueDaysAhead),
    addDaysUTC(firstDate, CONFIG.queueDaysAhead - 1)
  );

  // Pre-index future pinned days so we avoid scheduling a question right next to its pinned day
  const pinnedDaysByQuestion = new Map();
  const higherDays = new Set();
  if (!reset) {
    for (const d of sortedExisting) {
      if (!d?.pinned || !d.date) continue;
      const qIds = Array.isArray(d[CONFIG.questionsField]) ? d[CONFIG.questionsField] : [];
      for (const id of qIds) {
        if (!pinnedDaysByQuestion.has(id)) pinnedDaysByQuestion.set(id, []);
        pinnedDaysByQuestion.get(id).push(d.day);
        if (isHigher(questionById.get(id))) higherDays.add(d.day);
      }
    }
  }

  // Chronological usage trackers
  const qUseCount = new Map();
  const qLastUsedDay = new Map();
  const bucketLastUsedDay = new Map();
  const rawTypeLastUsedDay = new Map();

  // Which questions have shared a day, and which exact days have been used. Pinned days
  // still to come count too, so no earlier day copies them
  const metPairs = new Set();
  const usedDays = new Set();
  const recordCompany = (qIds) => {
    getPairs(qIds).forEach((pair) => metPairs.add(pair));
    usedDays.add(getDayKey(qIds));
  };
  for (const d of sortedExisting) {
    if (d.pinned) recordCompany(d[CONFIG.questionsField] ?? []);
  }

  const recordDayUsage = (dayNum, qIds) => {
    recordCompany(qIds);
    for (const id of qIds) {
      qUseCount.set(id, (qUseCount.get(id) || 0) + 1);
      qLastUsedDay.set(id, dayNum);
      const q = questionById.get(String(id));
      if (q) {
        bucketLastUsedDay.set(getQuestionBucket(q), dayNum);
        rawTypeLastUsedDay.set(q.type.trim(), dayNum);
        if (isHigher(q)) higherDays.add(dayNum);
      }
    }
  };

  // -1 means never used, which sorts ahead of every real day number
  const lastUsed = (qId) => qLastUsedDay.get(qId) ?? -1;

  const isNearFuturePin = (qId, dayNum) => {
    const pinDays = pinnedDaysByQuestion.get(qId);
    if (!pinDays) return false;
    return pinDays.some(
      (pinDay) => pinDay > dayNum && pinDay - dayNum <= CONFIG.pinnedProximityBuffer
    );
  };

  /** The questions a bucket can give on this day, leaving out Higher ones if another is too close. */
  const getPool = (bucketName, dayNum) => {
    const pool = buckets.get(bucketName) || [];
    const isTooClose = [...higherDays].some((day) => Math.abs(day - dayNum) < CONFIG.higherGapDays);
    const allowed = isTooClose ? pool.filter((q) => !isHigher(q)) : pool;
    return allowed.length ? allowed : pool;
  };

  const rankQuestionsInBucket = (bucketName, dayNum) => {
    const pool = getPool(bucketName, dayNum);
    return [...pool].sort((a, b) => {
      const aId = a.id.trim();
      const bId = b.id.trim();

      // 1. Avoid clashing right before a future pinned day using this question
      const aPinnedSoon = isNearFuturePin(aId, dayNum) ? 1 : 0;
      const bPinnedSoon = isNearFuturePin(bId, dayNum) ? 1 : 0;
      if (aPinnedSoon !== bPinnedSoon) return aPinnedSoon - bPinnedSoon;

      // 2. Never-used questions first, then the longest rest since last use.
      //    Use counts are deliberately ignored: a question added later would
      //    otherwise repeat day after day until it caught up with the others.
      const aLast = lastUsed(aId);
      const bLast = lastUsed(bId);
      if (aLast !== bLast) return aLast - bLast;

      // 3. Inside grouped buckets (the grid hunts and Clean Sweep, or Dynamic Evaluation and Number Rack),
      //    prefer the sub-type that was used less recently so they alternate smoothly
      const aRawLast = rawTypeLastUsedDay.get(a.type.trim()) ?? -1;
      const bRawLast = rawTypeLastUsedDay.get(b.type.trim()) ?? -1;
      if (aRawLast !== bRawLast) return aRawLast - bRawLast;

      // 4. Deterministic pseudo-random tie-breaker
      return (
        hashString(`pick:${dayNum}:${bucketName}:${aId}`) -
        hashString(`pick:${dayNum}:${bucketName}:${bId}`)
      );
    });
  };

  const chooseQuestionsForDay = (dayNum, dateStr) => {
    const isRested = (q) => {
      const last = lastUsed(q.id.trim());
      return last === -1 || dayNum - last >= CONFIG.minRestDays;
    };
    const stats = activeBucketNames.map((bucket) => {
      const pool = getPool(bucket, dayNum);
      // Day the bucket's longest-rested question was last used (-1 if it has an unused one)
      let oldestUse = Infinity;
      let unusedCount = 0;

      for (const q of pool) {
        const last = lastUsed(q.id.trim());
        if (last < oldestUse) oldestUse = last;
        if (last === -1) unusedCount += 1;
      }

      const lastDay = bucketLastUsedDay.get(bucket) ?? 0;
      const droughtAge = dayNum - lastDay;
      const isOverdue = droughtAge >= CONFIG.maxTypeDroughtDays;

      const canRepeat = pool.some((q) => lastUsed(q.id.trim()) !== -1 && isRested(q));

      return { bucket, oldestUse, unusedCount, lastDay, droughtAge, isOverdue, canRepeat };
    });

    // Stage 1: Mandatory rescue slots for any bucket hitting the drought cap
    const overdue = stats
      .filter((s) => s.isOverdue)
      .sort((a, b) => {
        if (b.droughtAge !== a.droughtAge) return b.droughtAge - a.droughtAge;
        if (a.oldestUse !== b.oldestUse) return a.oldestUse - b.oldestUse;
        if (b.unusedCount !== a.unusedCount) return b.unusedCount - a.unusedCount;
        return hashString(`drought:${dayNum}:${a.bucket}`) - hashString(`drought:${dayNum}:${b.bucket}`);
      });

    const selectedBuckets = overdue.slice(0, CONFIG.questionsPerDay);
    const chosenSet = new Set(selectedBuckets.map((s) => s.bucket));

    const newTarget = CONFIG.questionsPerDay - getRepeatTarget(dayNum);
    const byMostUnused = (a, b) => b.unusedCount - a.unusedCount || a.lastDay - b.lastDay;

    // Stage 2: Once repeats are mixed in, make sure enough buckets have a new question to give.
    // Taking from the biggest backlogs makes every type run out at about the same time
    if (newTarget < CONFIG.questionsPerDay) {
      const alreadyIn = selectedBuckets.filter((s) => s.unusedCount > 0).length;
      const room = CONFIG.questionsPerDay - selectedBuckets.length;
      const extra = stats
        .filter((s) => s.unusedCount > 0 && !chosenSet.has(s.bucket))
        .sort(byMostUnused)
        .slice(0, Math.min(room, Math.max(0, newTarget - alreadyIn)));
      for (const s of extra) {
        selectedBuckets.push(s);
        chosenSet.add(s.bucket);
      }
    }

    // Stage 3: Fill remaining slots (new questions -> longest-rested question -> least recently used bucket -> largest backlog)
    if (selectedBuckets.length < CONFIG.questionsPerDay) {
      const remaining = stats
        .filter((s) => !chosenSet.has(s.bucket))
        .sort((a, b) => {
          if (newTarget === CONFIG.questionsPerDay && a.oldestUse !== b.oldestUse) {
            return a.oldestUse - b.oldestUse;
          }
          // These slots are for repeats, so pick buckets with one that has rested
          if (newTarget < CONFIG.questionsPerDay && a.canRepeat !== b.canRepeat) return a.canRepeat ? -1 : 1;
          if (a.lastDay !== b.lastDay) return a.lastDay - b.lastDay;
          if (b.unusedCount !== a.unusedCount) return b.unusedCount - a.unusedCount;

          return hashString(`bucket:${dayNum}:${a.bucket}`) - hashString(`bucket:${dayNum}:${b.bucket}`);
        });

      const needed = CONFIG.questionsPerDay - selectedBuckets.length;
      selectedBuckets.push(...remaining.slice(0, needed));
    }

    const ranked = new Map(
      selectedBuckets.map((s) => [s.bucket, rankQuestionsInBucket(s.bucket, dayNum)])
    );
    const pickWith = (givesNew) =>
      pickFairDay(
        [...ranked].map(([bucket, list]) => {
          const wanted = list.filter((q) => (lastUsed(q.id.trim()) === -1) === givesNew.includes(bucket));
          const options = [wanted.filter(isRested), list.filter(isRested), list];
          return options.find((option) => option.length);
        }),
        { metPairs, usedDays }
      );

    // Usually buckets with nothing rested, then the biggest backlogs, give the new questions. If that makes a day unfair or
    // repeats a topic, try other buckets, then one new question fewer
    const canGiveNew = selectedBuckets
      .filter((s) => s.unusedCount > 0)
      .sort((a, b) => a.canRepeat - b.canRepeat || byMostUnused(a, b))
      .map((s) => s.bucket);
    const newCount = Math.min(newTarget, canGiveNew.length);
    let picked = null;
    let fewestProblems = Infinity;
    for (const givesNew of [
      ...getChoices(canGiveNew, newCount),
      ...(newCount > 0 ? getChoices(canGiveNew, newCount - 1) : [])
    ]) {
      const option = pickWith(givesNew);
      const topics = option.flatMap(getTopics);
      const problems = getUnfairness(option) * 10 + topics.length - new Set(topics).size;
      if (problems < fewestProblems) {
        picked = option;
        fewestProblems = problems;
      }
      if (problems === 0) break;
    }

    // Consistent random order for every user on this day
    const seed = `mathillion-order:${dayNum}:${dateStr}`;
    return orderByDifficulty(seededShuffle(picked, seed), seed).map((q) => q.id.trim());
  };

  const nextDays = [];
  let cursorDate = firstDate;
  let dayNum = firstDayNumber;

  while (cursorDate <= targetEndDate) {
    const existing = existingByDate.get(cursorDate);
    const shouldBeLocked = cursorDate <= freezeCutoff;

    if (existing && (existing.locked === true || shouldBeLocked || existing.pinned === true)) {
      const keptIds = Array.isArray(existing[CONFIG.questionsField]) ? existing[CONFIG.questionsField] : [];
      const preserved = {
        ...existing,
        day: existing.day ?? dayNum,
        date: cursorDate,
        locked: existing.locked === true || shouldBeLocked,
        pinned: Boolean(existing.pinned),
        [CONFIG.questionsField]: keptIds
      };
      nextDays.push(preserved);
      recordDayUsage(preserved.day, keptIds);
    } else {
      const generatedIds = chooseQuestionsForDay(dayNum, cursorDate);
      const entry = {
        day: dayNum,
        date: cursorDate,
        locked: shouldBeLocked,
        pinned: false,
        [CONFIG.questionsField]: generatedIds
      };
      nextDays.push(entry);
      recordDayUsage(dayNum, generatedIds);
    }

    cursorDate = addDaysUTC(cursorDate, 1);
    dayNum += 1;
  }

  // Keep any manually pinned or locked special days beyond targetEndDate
  if (!reset) {
    for (const d of sortedExisting) {
      if (d.date > targetEndDate && (d.pinned === true || d.locked === true)) {
        nextDays.push(d);
      }
    }
  }

  return {
    days: nextDays,
    stats: {
      todayUTC,
      freezeCutoff,
      activeBucketCount: activeBucketNames.length,
      buckets,
      qUseCount,
      questionById
    }
  };
}

/* =========================================
   CLI ENTRYPOINT
   ========================================= */
function parseArgs(argv) {
  const args = {
    dryRun: false,
    reset: false,
    confirmReset: false,
    startDate: null,
    today: null
  };

  for (const arg of argv) {
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--reset') args.reset = true;
    else if (arg === '--confirm-reset') args.confirmReset = true;
    else if (arg.startsWith('--start-date=')) args.startDate = arg.slice('--start-date='.length);
    else if (arg.startsWith('--today=')) args.today = arg.slice('--today='.length);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const todayUTC = args.today ? formatIsoDateUTC(parseIsoDateUTC(args.today)) : getTodayUTC();

  if (args.reset && !args.confirmReset && !args.dryRun) {
    console.error(
      'Refusing to wipe data/days.json without --confirm-reset.\n' +
      'Preview first: node scripts/schedule-days.mjs --reset --start-date=YYYY-MM-DD --dry-run\n' +
      'Apply reset:   node scripts/schedule-days.mjs --reset --start-date=YYYY-MM-DD --confirm-reset'
    );
    process.exit(1);
  }

  if (args.startDate) {
    parseIsoDateUTC(args.startDate);
  }

  const questions = await loadAllQuestions();
  const daysData = loadDaysFile(CONFIG.daysPath);

  const { days, stats } = buildSchedule({
    questions,
    existingDays: daysData.days,
    todayUTC,
    startDateOverride: args.reset ? (args.startDate || todayUTC) : args.startDate,
    reset: args.reset
  });

  if (!args.dryRun) {
    saveDaysFile(CONFIG.daysPath, days);
  }

  const lockedCount = days.filter((d) => d.locked).length;
  const queuedCount = days.length - lockedCount;
  console.log(`${args.dryRun ? '[DRY RUN] ' : ''}${args.reset ? '[RESET] ' : ''}Obsurd Scheduler`);
  console.log(`Today (UTC): ${stats.todayUTC} | Freeze cutoff: <= ${stats.freezeCutoff}`);
  console.log(`Days total: ${days.length} (${lockedCount} locked, ${queuedCount} open queue)`);
  console.log(`\nActive scheduling buckets (${stats.activeBucketCount}):`);

  for (const [bucket, pool] of [...stats.buckets.entries()].sort()) {
    const unused = pool.filter((q) => (stats.qUseCount.get(q.id.trim()) || 0) === 0).length;
    const rawTypes = [...new Set(pool.map((q) => q.type.trim()))].sort();
    const breakdown = rawTypes.length > 1 ? ` (${rawTypes.join(' + ')})` : '';
    console.log(
      `  - ${(bucket + breakdown).padEnd(40)} ${String(pool.length).padStart(3)} active | ${String(unused).padStart(3)} unused`
    );
  }

  console.log('\nSchedule preview (latest 10 days):');
  for (const d of days.slice(-10)) {
    const tag = d.pinned ? 'PINNED' : d.locked ? 'LOCKED' : 'QUEUED';
    const ids = d[CONFIG.questionsField].join(', ');
    const types = d[CONFIG.questionsField]
      .map((id) => stats.questionById.get(id)?.type ?? '?')
      .join(', ');
    console.log(`  Day ${String(d.day).padStart(3)} (${d.date}) [${tag}] -> ${ids}`);
    console.log(`      types: ${types}`);
  }
}

// Only run when started from the command line, so the tests can import buildSchedule
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`Scheduler failed: ${err.message}`);
    process.exit(1);
  });
}
