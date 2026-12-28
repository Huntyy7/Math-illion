/**
 * Moving logo: now and then, one random card turns over to a "?" and back.
 * Stays still during questions, and for anyone whose device asks for less motion.
 */

const TURN_MS = 420;
const HOLD_MS = 800;
const FIRST_FLIP_MS = 1500;
const STILL_VIEWS = ['play', 'loading'];

export const isLogoStill = ({ view, isHidden, isReducedMotion }) =>
  isHidden || isReducedMotion || STILL_VIEWS.includes(view);

/** 5 to 9 seconds between flips. */
export const getFlipDelay = (random = Math.random()) => 5000 + random * 4000;

/** Picks any card except the last one flipped. */
export const pickCard = (count, last, random = Math.random()) => {
  const cards = [...Array(count).keys()].filter((i) => i !== last);
  return cards[Math.floor(random * cards.length)];
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);

/** Narrows the card to its edge, swaps the face, then opens it out again. */
const turnCard = (card, isToBack) =>
  new Promise((resolve) => {
    const [front, back] = card.children;
    let start;
    const step = (now) => {
      start ??= now;
      const t = Math.min((now - start) / TURN_MS, 1);
      const isBack = isToBack === t >= 0.5;
      front.setAttribute('visibility', isBack ? 'hidden' : 'visible');
      back.setAttribute('visibility', isBack ? 'visible' : 'hidden');
      if (t < 1) {
        const width = Math.max(Math.abs(Math.cos(Math.PI * ease(t))), 0.02);
        card.setAttribute('transform', `scale(${width.toFixed(3)} 1)`);
        requestAnimationFrame(step);
      } else {
        card.removeAttribute('transform');
        resolve();
      }
    };
    requestAnimationFrame(step);
  });

export function startLogo() {
  const cards = document.querySelectorAll('.logo-card');
  if (!cards.length) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -1;

  const flip = async () => {
    const isStill = isLogoStill({
      view: document.body.dataset.view,
      isHidden: document.hidden,
      isReducedMotion: reducedMotion.matches
    });
    if (!isStill) {
      last = pickCard(cards.length, last);
      await turnCard(cards[last], true);
      await wait(HOLD_MS);
      await turnCard(cards[last], false);
    }
    setTimeout(flip, getFlipDelay());
  };
  setTimeout(flip, FIRST_FLIP_MS);
}
