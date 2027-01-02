/**
 * Anonymous totals: how often each question is missed, skipped or found at each rarity. They only
 * help to improve the questions. Nothing here says who played, and no answers are sent.
 */

import { countAttempt, getSecret, isTester, requirePlayer } from './accounts.js';
import { ApiError } from './http.js';
import { config, days, questionMap } from './questions.js';
import { getUkTime } from './rounds.js';

const RARITIES = Object.keys(config.rarityMeta);
const MAX_SECONDS = 600;
/** The game opens each day by the player's own clock, and the first places on Earth are 14 hours ahead of UTC. */
const FIRST_ZONE_MS = 14 * 60 * 60 * 1000;

function readItem(raw, questionId) {
  const isKnown = raw?.questionId === questionId && RARITIES.includes(raw.rarity);
  if (!isKnown) throw new ApiError(400, 'bad_request');
  const isMiss = raw.rarity === 'miss';
  const skipped = isMiss && raw.skipped === true;
  const { timeTakenSec: time } = raw;
  const isTimed = !skipped && typeof time === 'number' && Number.isFinite(time) && time >= 0;
  const limit = Number(questionMap.get(questionId).timeLimit) || MAX_SECONDS;
  return {
    questionId,
    rarity: raw.rarity,
    skipped: Number(skipped),
    timedOut: Number(isMiss && !skipped && raw.timedOut === true),
    seconds: isTimed ? Math.round(Math.min(time, limit)) : 0,
    timed: Number(isTimed),
    gain: 0
  };
}

/** How much a replay changed each question of a best game, or null if it wasn't a new best. */
function readGains(raw, items) {
  const gains = raw.map(({ gain }) => gain);
  // The points before must have been between 0 and the most there are
  const isPossible = gains.every((gain, i) => {
    const before = config.rarityMeta[items[i].rarity].points - gain;
    return Number.isInteger(gain) && before >= 0 && before <= config.rarityMeta.mathillion.points;
  });
  return isPossible && gains.reduce((a, b) => a + b, 0) > 0 ? gains : null;
}

/** Adds one finished game to the totals. It is never linked to an account. */
export async function addToTotals(ctx) {
  const { db, body, now, network } = ctx;
  if (body.season !== config.season) throw new ApiError(409, 'old_season');
  const { date } = getUkTime(new Date(now));
  const entry = days.find(({ day }) => day === body.day);
  const latestDate = new Date(now + FIRST_ZONE_MS).toISOString().slice(0, 10);
  if (!entry || entry.date > latestDate) throw new ApiError(400, 'day_not_open');
  if (!Array.isArray(body.items) || body.items.length !== entry.questions.length) {
    throw new ApiError(400, 'bad_request');
  }
  const isFirst = Number(body.isFirstTry === true);
  const items = entry.questions.map((id, i) => readItem(body.items[i], id));
  const gains = isFirst ? null : readGains(body.items, items);
  items.forEach((item, i) => { item.gain = gains?.[i] ?? 0; });
  await countAttempt(ctx, await getSecret(db), 'totalsByNetwork', network);

  const score = items.reduce((sum, { rarity }) => sum + config.rarityMeta[rarity].points, 0);
  const add = (column) => `${column} = ${column} + excluded.${column}`;
  const counts = RARITIES.map((rarity) => `value ->> 'rarity' = '${rarity}'`);
  await db.batch([
    db
      .prepare(
        `INSERT INTO question_totals (season, question_id, is_first, played, ${RARITIES.join(', ')},
           skipped, timed_out, seconds, timed, gain)
         SELECT ?1, value ->> 'questionId', ?2, 1, ${counts.join(', ')},
           value ->> 'skipped', value ->> 'timedOut', value ->> 'seconds', value ->> 'timed',
           value ->> 'gain'
         FROM json_each(?3) WHERE true
         ON CONFLICT DO UPDATE SET
           ${['played', ...RARITIES, 'skipped', 'timed_out', 'seconds', 'timed', 'gain'].map(add).join(', ')}`
      )
      .bind(config.season, isFirst, JSON.stringify(items)),
    db
      .prepare(
        `INSERT INTO date_totals (season, date, games, first_games, first_score, new_players)
         VALUES (?, ?, 1, ?, ?, ?)
         ON CONFLICT DO UPDATE SET
           ${['games', 'first_games', 'first_score', 'new_players'].map(add).join(', ')}`
      )
      .bind(config.season, date, isFirst, isFirst * score, Number(body.isNewPlayer === true)),
    db
      .prepare(
        `INSERT INTO day_totals (season, day, first_games, first_score, replays, replayers, gain)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT DO UPDATE SET
           ${['first_games', 'first_score', 'replays', 'replayers', 'gain'].map(add).join(', ')}`
      )
      .bind(
        config.season, entry.day, isFirst, isFirst * score, 1 - isFirst,
        // Only a second try is a new person replaying
        Number(!isFirst && body.isSecondTry === true), items.reduce((sum, { gain }) => sum + gain, 0)
      )
  ]);
  return { ok: true };
}

/** Only for the owner's account. */
export async function getTotals(ctx) {
  const player = await requirePlayer(ctx);
  if (!isTester(ctx, player)) throw new ApiError(404, 'not_found');
  const list = async (sql) => (await ctx.db.prepare(sql).bind(config.season).all()).results;
  const [dates, questions, gameDays] = await Promise.all([
    list('SELECT * FROM date_totals WHERE season = ? ORDER BY date DESC'),
    list('SELECT * FROM question_totals WHERE season = ? ORDER BY question_id'),
    list('SELECT * FROM day_totals WHERE season = ? ORDER BY day DESC')
  ]);
  return { dates, questions, days: gameDays };
}
