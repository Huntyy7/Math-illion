/**
 * Browsers can keep the game's code for 10 minutes, but the questions are always checked for
 * changes. Just after an update, that could mean new questions with code that can't show them.
 */
import { BUILD, CODE_FILES } from './build.js';

const TRIED_KEY = 'obsurd_build_tried';
const TIMEOUT_MS = 8000;

/**
 * Downloads the code again and reloads if it doesn't match `latest`, the build in config.json.
 * Returns true if the page is about to reload. Each build is only tried once in a tab, so
 * this can never go round in circles.
 */
export async function updateOldCode(latest) {
  if (!latest || latest === BUILD) return false;
  try {
    if (sessionStorage.getItem(TRIED_KEY) === latest) return false;
    sessionStorage.setItem(TRIED_KEY, latest);

    const signal = AbortSignal.timeout?.(TIMEOUT_MS);
    const replies = await Promise.all(
      // 'reload' replaces the browser's saved copy
      ['./', ...CODE_FILES].map(async (path) => {
        const reply = await fetch(path, { cache: 'reload', signal });
        await reply.arrayBuffer();
        return reply;
      })
    );
    // A missing file was removed in the update, so only other problems matter
    if (replies.some(({ ok, status }) => !ok && status !== 404)) return false;
  } catch {
    // Offline, or storage is blocked: carry on with the code there is
    return false;
  }
  location.reload();
  return true;
}
