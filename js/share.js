/**
 * js/share.js
 * Turns a finished day into a short message to share. It's made on the player's device and nothing is sent to the game.
 * It never includes a username, answers or anything in the link that could show who shared it.
 */
export const SHARE_LINK = 'https://obsurd.co.uk';
const SQUARES = { common: '⬜', uncommon: '🟩', rare: '🟦', epic: '🟪', mathillion: '⭐', miss: '⬛' };

export function buildShareText({ day, score, maxScore, rarities, isReplay = false }) {
  return [
    `Obsurd Day ${day}${isReplay ? ' (replay)' : ''}: ${score}/${maxScore}`,
    rarities.map((rarity) => SQUARES[rarity] ?? SQUARES.miss).join(''),
    SHARE_LINK
  ].join('\n');
}

/** Phones open their share menu, and computers copy. Returns 'shared', 'copied', 'cancelled' or 'blocked'. */
export async function shareText(text, { nav = navigator, isTouch = matchMedia('(pointer: coarse)').matches } = {}) {
  if (isTouch && nav.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await nav.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'blocked';
  }
}
