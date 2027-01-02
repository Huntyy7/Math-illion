/**
 * Anonymous totals, which show which questions are too easy or too hard. Only results are sent,
 * never a username, an ID or what was typed. Anyone can turn them off on the homepage.
 */
import { request } from './api.js';

const OFF_KEY = 'mathillion_totals_off';
const COUNTED_KEY = 'mathillion_totals_counted';

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage is blocked
  }
};

export const areTotalsOn = () => read(OFF_KEY) !== '1';

export function setTotals(isOn) {
  try {
    if (isOn) localStorage.removeItem(OFF_KEY);
    else localStorage.setItem(OFF_KEY, '1');
  } catch {
    // Storage is blocked, so the choice can't be saved
  }
}

/** Whether this browser can remember a choice. If not, nothing is sent. */
function canRemember() {
  try {
    localStorage.setItem(`${OFF_KEY}_test`, '1');
    localStorage.removeItem(`${OFF_KEY}_test`);
    return true;
  } catch {
    return false;
  }
}

/**
 * How much each question changed when a replay beat their best game. Some can go down, but
 * together they always go up. It's nothing for a first try, or a replay that wasn't a new best.
 */
export function getGains(history, previousBest) {
  const gains = history.map(({ question, result }) => {
    const before = previousBest?.find((item) => item.questionId === question.id);
    return before ? result.points - before.points : 0;
  });
  return gains.reduce((a, b) => a + b, 0) > 0 ? gains : gains.map(() => 0);
}

export async function sendTotals({ season, day, tryNumber, previousBest, history }) {
  if (!canRemember() || !areTotalsOn()) return;
  const gains = getGains(history, previousBest);
  const isNewPlayer = read(COUNTED_KEY) !== '1';
  try {
    await request('totals', {
      body: {
        season,
        day,
        isFirstTry: tryNumber === 1,
        isSecondTry: tryNumber === 2,
        isNewPlayer,
        items: history.map(({ question, result, skipped, timedOut, timeTakenSec }, i) => ({
          questionId: question.id,
          rarity: result.rarity,
          skipped: Boolean(skipped),
          timedOut: Boolean(timedOut),
          timeTakenSec: timeTakenSec ?? null,
          gain: gains[i]
        }))
      }
    });
    if (isNewPlayer) localStorage.setItem(COUNTED_KEY, '1');
  } catch {
    // It's only for improving the game, so a missed one doesn't matter
  }
}
