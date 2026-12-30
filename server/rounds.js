/**
 * Scores a finished round on the server. The browser sends answers, never points,
 * so a made-up score can't be saved.
 */

import { withDayChallenge, withNamedChallenge } from '../js/challenge.js';
import { scoreAnswer } from '../js/scoring.js';
import { config, days, questionMap } from './questions.js';

const MAX_ANSWER_LENGTH = 200;
const MAX_SWEEP_LENGTH = 1000;
const LATE_FINISH_MINUTES = 30;

/** The date and minutes since midnight in the UK, whatever clock the player's device has. */
export function getUkTime(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute)
  };
}

const dayAfter = (date) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** On time means finished that day, or just after midnight by someone already playing. */
function isOnTime(entry, startedAsToday, uk) {
  if (entry.date === uk.date) return true;
  return Boolean(
    startedAsToday && dayAfter(entry.date) === uk.date && uk.minutes < LATE_FINISH_MINUTES
  );
}

const isGrid = (question) =>
  question.type === 'grid_hunt' || question.type === 'visual_grid_hunt';

function getMaxLength(question) {
  if (isGrid(question)) return Infinity;
  return question.type === 'clean_sweep' ? MAX_SWEEP_LENGTH : MAX_ANSWER_LENGTH;
}

function findTile(question, key) {
  return question.tiles.find((tile) => String(tile.id || tile.html || tile.label) === key) || null;
}

function cleanTime(value, question) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Number(Math.min(value, Number(question.timeLimit) || value).toFixed(1));
}

const fail = (error) => ({ ok: false, error });

/**
 * `round` is `{ day, startedAsToday, answers: [{ questionId, answer, skipped, timedOut, timeTakenSec, challenge }] }`.
 * An `answer` is the typed text, the tile's key for the two grid hunts,
 * or a JSON list of tile keys for Clean Sweep. `challenge` is the Obsurd Challenge that was shown.
 * With `isFirst`, only the day's own challenge counts, so nobody can choose theirs for the leaderboard.
 */
export function scoreRound(round, { now = new Date(), schedule = days, isFirst = false } = {}) {
  const entry = schedule.find(({ day }) => day === round?.day);
  if (!entry) return fail('unknown_day');

  const uk = getUkTime(now);
  if (entry.date > uk.date) return fail('day_not_open');

  const { answers } = round;
  if (
    !Array.isArray(answers) ||
    answers.length !== entry.questions.length ||
    answers.some((item, i) => item?.questionId !== entry.questions[i])
  ) {
    return fail('wrong_questions');
  }

  const items = [];
  const found = [];
  for (const raw of answers) {
    const asked = questionMap.get(raw.questionId);
    const question = isFirst ? withDayChallenge(asked, entry.day) : withNamedChallenge(asked, raw.challenge);
    const answer = raw.answer ?? '';
    if (typeof answer !== 'string' || answer.length > getMaxLength(question)) return fail('bad_answer');

    const skipped = raw.skipped === true;
    const input = skipped ? '' : isGrid(question) ? findTile(question, answer) : answer;
    const result = scoreAnswer(question, input, config.rarityMeta);
    const scored = result.points > 0;

    // Rejected answers are left out, because a player could have typed anything
    items.push({
      questionId: question.id,
      type: question.type,
      strand: question.strand || 'General',
      tier: question.tier || 'Crossover',
      rarity: result.rarity,
      points: result.points,
      skipped,
      timedOut: !skipped && !scored && raw.timedOut === true,
      timeTakenSec: skipped ? null : cleanTime(raw.timeTakenSec, question)
    });
    if (scored) {
      found.push({
        questionId: question.id,
        rarity: result.rarity,
        answer: result.matchedId || result.matchedDisplay || answer.trim()
      });
    }
  }

  return {
    ok: true,
    day: entry.day,
    date: entry.date,
    onTime: isOnTime(entry, round.startedAsToday === true, uk),
    score: items.reduce((sum, item) => sum + item.points, 0),
    hitMathillion: items.some((item) => item.rarity === 'mathillion'),
    items,
    found
  };
}
