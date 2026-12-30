/** Saves rounds to accounts, and combines them with days played as a guest. */

import {
  addRunToDay, createDayRecord, mergeDayRecords, normalizeImportedStats
} from '../js/stats.js';
import { countAttempt, getSecret, isTester, requirePlayer } from './accounts.js';
import { ApiError, jsonText } from './http.js';
import { updateDiscoveries, updateWeek } from './leaderboard.js';
import { config, days as schedule, questionMap } from './questions.js';
import { getUkTime, scoreRound } from './rounds.js';

// The free plan allows 50 database queries per request
const MAX_SYNC_DAYS = 25;
const MAX_SYNC_ANSWERS = 1000;
const MAX_ANSWER_LENGTH = 200;
const MAX_ROUND_SCORE = 500;
const REMEMBERED_ROUNDS = 5;
const MAX_GUEST_TRIES = 1000;

function checkSeason(season) {
  if (season !== config.season) throw new ApiError(409, 'old_season');
}

const getDay = async (db, playerId, day) =>
  db
    .prepare('SELECT * FROM day_results WHERE player_id = ? AND season = ? AND day = ?')
    .bind(playerId, config.season, day)
    .first();

const NO_BOARD = { first: null, best: null, tries: null, runs: 0 };

/**
 * What a new score means for the leaderboards. A first try only counts if nobody started
 * the day as a guest on the same device, but guest tries do count towards the best score's.
 */
function getBoard(row, record, score, guestTries) {
  const runs = (row?.board_runs ?? 0) + 1;
  const isBest = score > (row?.board_best ?? -1);
  return {
    first: guestTries ? null : score,
    best: isBest ? score : null,
    tries: isBest ? Math.max(runs + guestTries, record.completedRuns) : null,
    runs
  };
}

const insertDay = (db, playerId, record, { serverScored, onTime, board = NO_BOARD, now }) =>
  db
    .prepare(
      `INSERT INTO day_results (player_id, season, day, first_score, best_score, hit_mathillion,
         on_time, server_scored, details, finished_at, updated_at,
         board_first, board_best, board_tries, board_runs)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`
    )
    .bind(
      playerId, config.season, record.day, record.firstScore, record.bestScore,
      Number(record.hitMathillion), Number(onTime), Number(serverScored),
      JSON.stringify(record), now, now, board.first, board.best, board.tries, board.runs
    );

/** Only saves if nothing else changed the day since it was read. The first score never changes. */
const updateDay = (db, playerId, record, { previous, board, now }) =>
  db
    .prepare(
      `UPDATE day_results SET best_score = ?, hit_mathillion = ?, details = ?, updated_at = ?,
         board_best = COALESCE(?, board_best), board_tries = COALESCE(?, board_tries),
         board_runs = COALESCE(?, board_runs)
       WHERE player_id = ? AND season = ? AND day = ? AND details = ?`
    )
    .bind(
      record.bestScore, Number(record.hitMathillion), JSON.stringify(record), now,
      board?.best ?? null, board?.tries ?? null, board?.runs ?? null, playerId, config.season, record.day, previous
    );

const getRank = (column) =>
  `CASE ${column} WHEN 'mathillion' THEN 5 WHEN 'epic' THEN 4 WHEN 'rare' THEN 3 WHEN 'uncommon' THEN 2 ELSE 1 END`;

/**
 * One statement however many answers there are, to stay inside the free plan's limits. An answer
 * found before keeps its best rarity. `isChecked` is for answers the server scored itself.
 */
export const insertFound = (db, playerId, found, { isChecked }) =>
  db
    .prepare(
      `INSERT INTO found_answers (player_id, season, question_id, rarity, answer, checked_rank)
       SELECT ?1, ?2, value ->> 0, value ->> 1, value ->> 2, ?4 * ${getRank('value ->> 1')}
       FROM json_each(?3) WHERE true
       ON CONFLICT DO UPDATE SET
         rarity = CASE WHEN ${getRank('excluded.rarity')} > ${getRank('rarity')} THEN excluded.rarity ELSE rarity END,
         checked_rank = MAX(checked_rank, excluded.checked_rank)`
    )
    .bind(
      playerId, config.season,
      JSON.stringify(found.map(({ questionId, rarity, answer }) => [questionId, rarity, answer])),
      Number(isChecked)
    );

/** Scores and saves a finished round. Sending the same round twice only saves it once. */
export async function saveRound(ctx) {
  const { db, body, now } = ctx;
  const player = await requirePlayer(ctx);
  checkSeason(body.season);
  if (typeof body.roundId !== 'string' || !/^[\w-]{8,64}$/.test(body.roundId)) {
    throw new ApiError(400, 'bad_request');
  }
  const { guestTries = 0 } = body;
  if (!Number.isInteger(guestTries) || guestTries < 0 || guestTries > MAX_GUEST_TRIES) {
    throw new ApiError(400, 'bad_request');
  }
  await countAttempt(ctx, await getSecret(db), 'roundsByPlayer', player.id);

  const isFirst = !(await getDay(db, player.id, Number(body.day) || 0));
  const result = scoreRound(body, { now: new Date(now), isFirst });
  if (!result.ok) throw new ApiError(400, result.error);
  const history = result.items.map((item) => ({
    ...item,
    question: { id: item.questionId, type: item.type, strand: item.strand, tier: item.tier },
    result: { rarity: item.rarity, points: item.points }
  }));

  // Two devices can finish the same day at once, so try again if the day has just changed
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await getDay(db, player.id, result.day);
    const record = row ? JSON.parse(row.details) : createDayRecord(result.day, result.date);
    const reply = (isNewBest) => ({ score: result.score, isNewBest, record });
    const roundIds = record.roundIds ?? [];
    if (roundIds.includes(body.roundId)) return reply(false);

    record.attempts += 1;
    // The player's own streak trusts the device, in case the round was sent late. The
    // leaderboard uses the on_time column, which only trusts the server's clock.
    const isToday = result.onTime || body.startedAsToday === true;
    const isNewBest = addRunToDay(record, { score: result.score, isToday, history });
    record.lastPlayedAt = new Date(now).toISOString();
    record.roundIds = [...roundIds, body.roundId].slice(-REMEMBERED_ROUNDS);

    const board = getBoard(row, record, result.score, guestTries);
    const [{ meta }] = await db.batch([
      row
        ? updateDay(db, player.id, record, { previous: row.details, board, now })
        : insertDay(db, player.id, record, { serverScored: true, onTime: result.onTime, board, now }),
      insertFound(db, player.id, result.found, { isChecked: true }),
      updateDiscoveries(db, player.id),
      ...(!row && result.onTime ? [updateWeek(db, player.id, result.date)] : [])
    ]);
    if (meta.changes) return reply(isNewBest);
  }
  throw new ApiError(409, 'try_again');
}

/** Guest scores can't be checked, so they are only kept within what's possible. */
function cleanGuestDays(days, today) {
  const dates = new Map(schedule.map(({ day, date }) => [day, date]));
  return Object.values(days).filter((record) => {
    const date = dates.get(record.day);
    if (!record.completed || !date || date > today) return false;
    record.date = date;
    record.firstScore = Math.min(record.firstScore, MAX_ROUND_SCORE);
    record.bestScore = Math.min(Math.max(record.bestScore, record.firstScore), MAX_ROUND_SCORE);
    delete record.round;
    return true;
  });
}

const cleanGuestAnswers = (foundAnswers) =>
  Object.entries(foundAnswers).flatMap(([questionId, tiers]) =>
    questionMap.has(questionId)
      ? Object.entries(tiers).flatMap(([rarity, answers]) =>
          answers
            .filter((answer) => answer && answer.length <= MAX_ANSWER_LENGTH)
            .map((answer) => ({ questionId, rarity, answer }))
        )
      : []
  );

/**
 * Copies guest stats into the account. Long histories arrive in several parts. Copied days
 * are marked as not scored by the server, so they never count for the leaderboard.
 */
export async function mergeGuestStats(ctx) {
  const { db, body, now } = ctx;
  const player = await requirePlayer(ctx);
  checkSeason(body.season);
  await countAttempt(ctx, await getSecret(db), 'mergesByPlayer', player.id);

  const guest = normalizeImportedStats({
    version: 4, days: body.days ?? {}, foundAnswers: body.foundAnswers ?? {},
    bestStreakFloor: body.bestStreakFloor
  });
  const records = cleanGuestDays(guest.days, getUkTime(new Date(now)).date);
  const found = cleanGuestAnswers(guest.foundAnswers);
  if (Object.keys(guest.days).length > MAX_SYNC_DAYS || found.length > MAX_SYNC_ANSWERS) {
    throw new ApiError(413, 'too_large');
  }

  const { results } = await db
    .prepare(
      `SELECT day, details FROM day_results
       WHERE player_id = ? AND season = ? AND day IN (SELECT value FROM json_each(?))`
    )
    .bind(player.id, config.season, JSON.stringify(records.map(({ day }) => day)))
    .all();
  const saved = new Map(results.map(({ day, details }) => [day, details]));

  const statements = records.map((record) => {
    const previous = saved.get(record.day);
    return previous
      ? updateDay(db, player.id, mergeDayRecords(JSON.parse(previous), record), { previous, now })
      : insertDay(db, player.id, record, { serverScored: false, onTime: record.onTime, now });
  });
  if (found.length) statements.push(insertFound(db, player.id, found, { isChecked: false }));
  const floor = Math.min(guest.bestStreakFloor, schedule.length);
  if (floor > player.best_streak_floor) {
    statements.push(
      db.prepare('UPDATE players SET best_streak_floor = ? WHERE id = ?').bind(floor, player.id)
    );
  }
  const outcomes = statements.length ? await db.batch(statements) : [];
  // A day that changed at the same moment wasn't merged. Merging again is always safe.
  const missed = outcomes.slice(0, records.length).some(({ meta }) => !meta.changes);
  if (missed) throw new ApiError(409, 'try_again');
  return { ok: true, days: records.length, answers: found.length };
}

/** Everything the Stats page needs. The saved text is passed on as it is, which is quicker. */
export async function getStats(ctx) {
  const { db } = ctx;
  const player = await requirePlayer(ctx);
  const [days, found] = await Promise.all([
    db
      .prepare('SELECT day, details FROM day_results WHERE player_id = ? AND season = ?')
      .bind(player.id, config.season)
      .all(),
    db
      .prepare(
        `SELECT question_id, json_group_object(rarity, json(answers)) AS tiers FROM (
           SELECT question_id, rarity, json_group_array(answer) AS answers FROM found_answers
           WHERE player_id = ? AND season = ? GROUP BY question_id, rarity
         ) GROUP BY question_id`
      )
      .bind(player.id, config.season)
      .all()
  ]);
  const join = (rows, key, value) =>
    rows.results.map((row) => `${JSON.stringify(String(row[key]))}:${row[value]}`).join(',');
  return jsonText(
    `{"season":${config.season},"username":${JSON.stringify(player.username)},` +
      (isTester(ctx, player) ? '"isTester":true,' : '') +
      `"bestStreakFloor":${player.best_streak_floor},"days":{${join(days, 'day', 'details')}},` +
      `"foundAnswers":{${join(found, 'question_id', 'tiers')}}}`
  );
}
