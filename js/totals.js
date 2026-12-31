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

export async function sendTotals({ season, day, isFirstTry, history }) {
  if (!canRemember() || !areTotalsOn()) return;
  const isNewPlayer = read(COUNTED_KEY) !== '1';
  try {
    await request('totals', {
      body: {
        season,
        day,
        isFirstTry,
        isNewPlayer,
        items: history.map(({ question, result, skipped, timedOut, timeTakenSec }) => ({
          questionId: question.id,
          rarity: result.rarity,
          skipped: Boolean(skipped),
          timedOut: Boolean(timedOut),
          timeTakenSec: timeTakenSec ?? null
        }))
      }
    });
    if (isNewPlayer) localStorage.setItem(COUNTED_KEY, '1');
  } catch {
    // It's only for improving the game, so a missed one doesn't matter
  }
}
