/**
 * Leaderboards. Only accounts that have joined appear. Guests never do, and only the player
 * is told their own place.
 */

import { SWEEP_FOUND } from '../js/scoring.js';
import { requirePlayer } from './accounts.js';
import { ApiError } from './http.js';
import { config, days as schedule } from './questions.js';
import { getUkTime } from './rounds.js';

const BOARD_SIZE = 20;

/** The Monday that starts a date's week. */
export function getWeek(date) {
  const monday = new Date(`${date}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

/** Adds up the player's first scores from games played on the day that week. */
export function updateWeek(db, playerId, date) {
  const week = getWeek(date);
  const days = schedule.filter((entry) => getWeek(entry.date) === week).map(({ day }) => day);
  return db
    .prepare(
      `INSERT INTO week_totals (player_id, season, week, total, games)
       SELECT ?1, ?2, ?3, SUM(board_first), COUNT(*) FROM day_results
       WHERE player_id = ?1 AND season = ?2 AND day IN (SELECT value FROM json_each(?4))
         AND on_time = 1 AND board_first IS NOT NULL
       HAVING COUNT(*) > 0
       ON CONFLICT DO UPDATE SET total = excluded.total, games = excluded.games`
    )
    .bind(playerId, config.season, week, JSON.stringify(days));
}

/**
 * Counts the rarities a player has found on each question, up to 5 a question. An answer only
 * counts at its best rarity, however it was spaced. Clean Sweep only saves its best result, so
 * that ticks off the rarities below it too.
 */
export function updateDiscoveries(db, playerId) {
  return db
    .prepare(
      `INSERT INTO discovery_totals (player_id, season, total, obsurd)
       SELECT ?1, ?2, SUM(found), SUM(best = 5) FROM (
         SELECT IIF(key = ?3, MAX(rank), COUNT(DISTINCT rank)) AS found, MAX(rank) AS best FROM (
           SELECT question_id, lower(replace(answer, ' ', '')) AS key, MAX(checked_rank) AS rank
           FROM found_answers WHERE player_id = ?1 AND season = ?2 AND checked_rank > 0
           GROUP BY question_id, key
         ) GROUP BY question_id
       ) HAVING COUNT(*) > 0
       ON CONFLICT DO UPDATE SET total = excluded.total, obsurd = excluded.obsurd`
    )
    .bind(playerId, config.season, SWEEP_FOUND.toLowerCase().replaceAll(' ', ''));
}

// `better` finds scores that beat the player's own: ?3 is their score and ?4 what settles a tie
const BOARDS = {
  first: {
    table: 'day_results', period: 'day',
    columns: 'board_first AS score, on_time AS onTime, 0 AS tries',
    counts: 'board_first IS NOT NULL',
    order: 'board_first DESC',
    better: 'board_first > ?3 AND ?4 = 0'
  },
  best: {
    table: 'day_results', period: 'day',
    columns: 'board_best AS score, 1 AS onTime, board_tries AS tries',
    counts: 'board_best IS NOT NULL',
    order: 'board_best DESC, board_tries',
    better: '(board_best > ?3 OR (board_best = ?3 AND board_tries < ?4))'
  },
  week: {
    table: 'week_totals', period: 'week',
    columns: 'total AS score, games, 0 AS tries',
    counts: 'total IS NOT NULL',
    order: 'total DESC',
    better: 'total > ?3 AND ?4 = 0'
  },
  // One board for the whole season, so its period is always the same
  discoveries: {
    table: 'discovery_totals', period: "'all'", tieBreak: 'obsurd',
    columns: 'total AS score, obsurd',
    counts: 'total > 0',
    order: 'total DESC, obsurd DESC',
    better: '(total > ?3 OR (total = ?3 AND obsurd > ?4))'
  }
};

function getPeriod(type, query, now) {
  if (type === 'discoveries') return 'all';
  const today = getUkTime(new Date(now)).date;
  if (type === 'week') {
    const week = query.get('week');
    if (!schedule.some(({ date }) => date <= today && getWeek(date) === week)) {
      throw new ApiError(400, 'unknown_week');
    }
    return week;
  }
  const entry = schedule.find(({ day }) => day === Number(query.get('day')));
  if (!entry) throw new ApiError(400, 'unknown_day');
  if (entry.date > today) throw new ApiError(400, 'day_not_open');
  return entry.day;
}

/** The top score of the week before `week` and everyone who got it, or null if nobody scored. */
async function getLastWinners(week, readTop) {
  const { results } = await readTop(getWeek(new Date(Date.parse(week) - 86400000).toISOString().slice(0, 10)));
  const score = results[0]?.score;
  if (!score) return null;
  return { score, usernames: results.filter((row) => row.score === score).map(({ username }) => username) };
}

async function getOptionalPlayer(ctx) {
  try {
    return ctx.token ? await requirePlayer(ctx) : null;
  } catch (error) {
    if (error.code === 'not_logged_in') return null;
    throw error;
  }
}

export async function getLeaderboard(ctx) {
  const { db, query, now } = ctx;
  const type = query.get('type');
  if (!Object.hasOwn(BOARDS, type)) throw new ApiError(400, 'bad_request');
  const { table, period, columns, counts, order, better, tieBreak = 'tries' } = BOARDS[type];
  const value = getPeriod(type, query, now);
  const player = await getOptionalPlayer(ctx);
  const isJoined = player?.show_on_leaderboard === 1;

  // CROSS JOIN makes the database start from the scores, which are already in order
  const joined = `FROM ${table} CROSS JOIN players ON players.id = player_id
    WHERE season = ?1 AND ${period} = ?2 AND ${counts} AND show_on_leaderboard = 1`;
  const readTop = (when) =>
    db
      .prepare(`SELECT player_id, username, ${columns} ${joined} ORDER BY ${order} LIMIT ${BOARD_SIZE}`)
      .bind(config.season, when)
      .all();
  const { results } = await readTop(value);

  const isTied = (a, b) => a.score === b.score && a[tieBreak] === b[tieBreak];
  let place = 0;
  const entries = results.map(({ player_id: id, ...row }, i) => {
    if (i === 0 || !isTied(row, results[i - 1])) place = i + 1;
    return { place, ...row, isYou: isJoined && id === player.id };
  });

  const mine = player && await db
    .prepare(
      `SELECT ${columns} FROM ${table}
       WHERE player_id = ?3 AND season = ?1 AND ${period} = ?2 AND ${counts}`
    )
    .bind(config.season, value, player.id)
    .first();
  let you = null;
  if (mine) {
    const { ahead } = await db
      .prepare(`SELECT COUNT(*) AS ahead ${joined} AND ${better}`)
      .bind(config.season, value, mine.score, mine[tieBreak])
      .first();
    you = { place: ahead + 1, ...mine };
  }
  const reply = { isLoggedIn: Boolean(player), isJoined, entries, you };
  // Only this week's board says who won the last one
  if (type === 'week' && value === getWeek(getUkTime(new Date(now)).date)) {
    reply.lastWeek = await getLastWinners(value, readTop);
  }
  return reply;
}

/** Joining shows scores the server has already checked. Leaving hides them straight away. */
export async function setJoined(ctx) {
  const player = await requirePlayer(ctx);
  if (typeof ctx.body.join !== 'boolean') throw new ApiError(400, 'bad_request');
  await ctx.db
    .prepare('UPDATE players SET show_on_leaderboard = ? WHERE id = ?')
    .bind(Number(ctx.body.join), player.id)
    .run();
  return { isJoined: ctx.body.join };
}
