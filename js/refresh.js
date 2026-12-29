/**
 * Refreshes the game when someone comes back to it on a new day, or after a while away.
 * Phones keep home screen apps open for days, and those have no refresh button.
 */
import { getTodayKey } from './stats.js';

export const AWAY_MS = 10 * 60 * 1000;
const CHECK_TIMEOUT_MS = 5000;
// Not questions, results, account screens or bug reports, where something could be lost
const SAFE_VIEWS = ['home', 'archive', 'leaderboard', 'discoveries', 'stats', 'how-to-play', 'preview'];

export const isRefreshDue = ({ view, isTyping, isNewDay, awayMs }) =>
  SAFE_VIEWS.includes(view) && !isTyping && (isNewDay || awayMs >= AWAY_MS);

/** Refreshing with no connection would leave a home screen app on an error page. */
async function isSiteReachable() {
  try {
    const { ok } = await fetch('./', { cache: 'no-store', signal: AbortSignal.timeout?.(CHECK_TIMEOUT_MS) });
    return ok;
  } catch {
    return false;
  }
}

/** `onNewDay` shows the new day when the site can't be reached to refresh. */
export function startRefresh({ onNewDay }) {
  let day = getTodayKey();
  let hiddenAt = null;

  const getState = (awayMs) => ({
    view: document.body.dataset.view,
    isTyping: [...document.querySelectorAll('#app input, #app textarea')].some(({ value }) => value),
    isNewDay: getTodayKey() !== day,
    awayMs
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      return;
    }
    if (hiddenAt === null) return;
    const awayMs = Date.now() - hiddenAt;
    hiddenAt = null;
    if (!isRefreshDue(getState(awayMs))) return;

    const isReachable = await isSiteReachable();
    // They may have started playing or left again while that was checked
    const state = getState(awayMs);
    if (document.hidden || !isRefreshDue(state)) return;
    if (isReachable) {
      history.replaceState({ page: state.isNewDay || state.view === 'preview' ? 'home' : state.view }, '');
      location.reload();
    } else if (state.isNewDay) {
      day = getTodayKey();
      onNewDay();
    }
  });
}

/** The page to return to after a refresh, if there was one. */
export function takeRefreshedPage() {
  const page = history.state?.page;
  if (page) history.replaceState(null, '');
  return page;
}
