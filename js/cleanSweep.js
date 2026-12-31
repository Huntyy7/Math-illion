/**
 * js/cleanSweep.js
 * Clean Sweep: dealing the 12 tiles, drawing them, and the reveal. Its rules and points
 * are in scoring.js, because the server uses them too.
 */
import { SWEEP_RANKS, SWEEP_SIZE } from './scoring.js';
import { escapeHtml, formatMathHtml, getTileKey, shuffle } from './renderers.js';

// The first few right tiles are gettable, the fourth takes thought, and the last two are hard
const DEAL = { easy: 2, medium: 1, hard: 1, top: 2, plain: 1, trap: 2, nasty: 3 };

const RARITIES = {
  common: { label: 'Common', colour: '#5b616e' },
  uncommon: { label: 'Uncommon', colour: '#15803d', sparks: ['#16a34a', '#4ade80'] },
  rare: { label: 'Rare', colour: '#2563eb', sparks: ['#2563eb', '#60a5fa', '#93c5fd'] },
  epic: { label: 'Epic', colour: '#9333ea', sparks: ['#9333ea', '#c084fc', '#e879f9'] },
  mathillion: { label: 'Obsurd', colour: '#b45309', sparks: ['#d97706', '#f59e0b', '#fbbf24', '#dc143c'] },
  miss: { label: 'Miss', colour: '#dc143c' }
};

// Pause in ms before each box lights up, slower near the top
const GAPS = [450, 550, 750, 1000, 1350, 1800];

const rankOf = (count, rarityMeta) => {
  const rarity = SWEEP_RANKS[count];
  return { rarity, points: rarityMeta[rarity].points, ...RARITIES[rarity] };
};

/* =========================================
   1. Dealing and Drawing
   ========================================= */
// The tiles each question dealt last time, so playing again gives new ones where it can
const lastDealt = new Map();

/** Deals 12 tiles, 6 of them right, with the same mix of difficulty every time. */
export function dealSweep(question) {
  const last = lastDealt.get(question.id) ?? new Set();
  const tiles = Object.entries(DEAL).flatMap(([level, count]) =>
    shuffle(question.tiles.filter((tile) => tile.level === level))
      .sort((a, b) => last.has(getTileKey(a)) - last.has(getTileKey(b)))
      .slice(0, count)
  );
  lastDealt.set(question.id, new Set(tiles.map(getTileKey)));
  return shuffle(tiles);
}

const isMaths = (tile) => tile.html.startsWith('$');

/** Braces around each bracket stop it being split when a long expression goes onto two lines. */
const renderTileContent = ({ html }) =>
  formatMathHtml(html.replace(/^\$\\frac/, '$\\dfrac').replace(/\([^()]*\)/g, '{$&}'));

const renderSteps = (count, rarityMeta) =>
  Array.from({ length: SWEEP_SIZE }, (_, i) => {
    const { colour, points } = rankOf(i + 1, rarityMeta);
    return `<span style="--r:${colour}" class="${i < count ? 'is-on' : ''}">${i + 1}<br>${points}</span>`;
  }).join('');

export const renderSweep = (tiles, rarityMeta) => `
  <div class="sweep" id="sweep">
    <div class="sweep-result" id="sweep-result" hidden></div>
    <div class="sweep-steps" id="sweep-steps" aria-hidden="true">${renderSteps(0, rarityMeta)}</div>
    <div class="sweep-grid" id="sweep-grid">
      ${tiles
        .map((tile, i) =>
          `<button type="button" class="sweep-tile ${isMaths(tile) ? '' : 'is-words'}" data-action="toggle-tile" data-index="${i}" aria-pressed="false">${
            isMaths(tile) ? renderTileContent(tile) : `<span>${formatMathHtml(tile.html)}</span>`
          }</button>`)
        .join('')}
    </div>
    <p class="sweep-live" id="sweep-live" role="status">Tap a tile you’re sure about</p>
    <button class="btn btn-primary" type="button" id="submit-btn" data-action="submit-answer" disabled>Lock in</button>
    <p class="sweep-said" id="sweep-said" role="status"></p>
  </div>`;

/** Shows what the tapped tiles would score. `isFull` means a seventh tile was just tapped. */
export function updateSweep(selected, rarityMeta, { isFull = false } = {}) {
  const count = selected.size;
  document.querySelectorAll('.sweep-tile').forEach((tile, i) =>
    tile.setAttribute('aria-pressed', String(selected.has(i))));
  document.getElementById('sweep-steps').innerHTML = renderSteps(count, rarityMeta);
  document.getElementById('submit-btn').disabled = !count;

  const live = document.getElementById('sweep-live');
  if (isFull) {
    live.textContent = `Only ${SWEEP_SIZE} are correct. Untap one to swap it.`;
  } else if (!count) {
    live.textContent = 'Tap a tile you’re sure about';
  } else {
    const { label, points, colour } = rankOf(count, rarityMeta);
    live.innerHTML =
      `${count} selected: <b class="sweep-rarity" style="--r:${colour}">${label}, ${points} points</b><br>if ${count === 1 ? 'it’s correct' : 'they’re all correct'}`;
  }
}

/** Long expressions go onto two lines, and only shrink if they still don't fit. */
export function fitSweepTiles() {
  document.querySelectorAll('.sweep-tile').forEach((tile) => {
    const maths = tile.querySelector('.katex');
    const room = tile.clientWidth - 8;
    if (!maths || room <= 0) return;
    maths.style.fontSize = maths.style.whiteSpace = '';
    let width = maths.getBoundingClientRect().width;
    if (width > room * 1.12) {
      maths.style.whiteSpace = 'normal';
      const parts = [...maths.querySelectorAll('.katex-html > .base')];
      width = Math.max(...parts.map((part) => part.getBoundingClientRect().width));
    }
    if (width > room) maths.style.fontSize = `${Math.floor((room / width) * 100) / 100}em`;
  });
}

/* =========================================
   2. The Reveal
   ========================================= */
/**
 * Lights up one box for each right tile. A miss climbs just as far as the right tiles go,
 * then crashes. The tapped tiles all change together, so it never shows which were right.
 * `sounds` is `{ step, tension, land, miss }`. Returns `{ skip, cancel }`.
 */
export function revealSweep({ selected, wrong, result, timedOut, rarityMeta, sounds, onDone }) {
  const byId = (id) => document.getElementById(id);
  const root = byId('sweep');
  const steps = byId('sweep-steps');
  const grid = byId('sweep-grid');
  const card = byId('sweep-result');
  const count = selected.size;
  const right = count - wrong;
  const picked = [];
  let timer = null;
  let stopFireworks = () => {};
  let isDone = false;

  const drawSteps = (lit) => {
    steps.innerHTML = renderSteps(lit, rarityMeta);
    if (count) steps.children[count - 1].classList.add('is-target');
  };
  const drawCard = (colour, title, text) => {
    card.style.setProperty('--r', colour);
    card.innerHTML = `<strong>${title}</strong><span>${escapeHtml(text)}</span>${
      isDone ? '' : '<button type="button" class="sweep-skip" data-action="skip-reveal">Tap to skip</button>'
    }`;
  };
  const colourTiles = (colour) =>
    picked.forEach((tile) => {
      tile.style.setProperty('--r', colour);
      tile.classList.add('is-lit');
    });

  grid.querySelectorAll('.sweep-tile').forEach((tile, i) => {
    tile.disabled = true;
    if (selected.has(i)) picked.push(tile);
    else tile.classList.add('is-unpicked');
  });
  byId('sweep-live').hidden = byId('submit-btn').hidden = true;
  root.dataset.action = 'skip-reveal';
  card.hidden = false;
  drawSteps(0);
  drawCard('#52525b', '0 points', timedOut ? 'Time’s up! Checking your tiles…' : 'Checking your tiles…');

  const finish = () => {
    if (isDone) return;
    isDone = true;
    clearTimeout(timer);
    delete root.dataset.action;
    grid.classList.remove('is-tense', 'is-tenser');

    const { label, colour } = RARITIES[result.rarity];
    if (wrong) {
      steps.innerHTML = renderSteps(0, rarityMeta);
      root.classList.add('is-bust');
      picked.forEach((tile) => tile.classList.remove('is-lit'));
    } else if (count) {
      drawSteps(count);
      steps.children[count - 1].classList.replace('is-target', 'is-landed');
      colourTiles(colour);
      picked.forEach((tile) => tile.insertAdjacentHTML('beforeend', '<em aria-hidden="true">✓</em>'));
      stopFireworks = launchFireworks(count, steps.children[count - 1]);
    }
    drawCard(
      colour,
      `${label}: ${result.points} points`,
      `${timedOut && count ? 'Time ran out, so your tiles were locked in. ' : ''}${count ? result.feedback : 'You didn’t pick a tile in time.'}`
    );
    card.classList.add('is-landed');
    byId('sweep-said').textContent = card.innerText;
    if (result.points) sounds.land(result.rarity);
    else sounds.miss();
    onDone();
  };

  // The last box and the score land together, so the final step is always `finish`
  const climb = (step) => {
    if (step > 1) grid.classList.add('is-tense');
    if (step > 4) {
      grid.classList.add('is-tenser');
      sounds.tension(step - 2);
    }
    timer = setTimeout(() => {
      if (step > right || step === count) {
        finish();
        return;
      }
      const { colour, points } = rankOf(step, rarityMeta);
      drawSteps(step);
      steps.children[step - 1].classList.add('is-new');
      colourTiles(colour);
      drawCard(colour, `${points} points`, step === count - 1 ? 'One more to go…' : `${step} correct…`);
      sounds.step(step - 1);
      climb(step + 1);
    }, GAPS[step - 1]);
  };
  if (count) climb(1);
  else finish();

  return {
    skip: finish,
    cancel() {
      isDone = true;
      clearTimeout(timer);
      stopFireworks();
    }
  };
}

/* =========================================
   3. Fireworks
   ========================================= */
// How many bursts, sparks in each, and how far they fly, by the number of right tiles
const FIREWORKS = { 2: [1, 18, 3], 3: [1, 24, 3.5], 4: [3, 34, 5], 5: [5, 44, 6], 6: [12, 60, 7.5] };
const BURST_GAP = 230;

/** Draws fireworks over the page, starting from `fromEl`. Returns a function that stops them. */
function launchFireworks(count, fromEl) {
  if (!FIREWORKS[count] || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

  const [bursts, sparkCount, power] = FIREWORKS[count];
  const colours = RARITIES[SWEEP_RANKS[count]].sparks;
  const { innerWidth: width, innerHeight: height } = window;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.className = 'sweep-sky';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width * scale;
  canvas.height = height * scale;
  document.body.append(canvas);
  const pen = canvas.getContext('2d');
  pen.scale(scale, scale);
  pen.lineCap = 'round';

  let sparks = [];
  let frame = 0;
  const burst = (x, y) => {
    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount + Math.random() * 0.2;
      const speed = power * (0.45 + Math.random() * 0.55);
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 1, colour: colours[i % colours.length], size: 1.6 + Math.random() * 1.8
      });
    }
  };

  const box = fromEl.getBoundingClientRect();
  burst(box.left + box.width / 2, box.top + box.height / 2);
  const timers = Array.from({ length: bursts - 1 }, (_, i) =>
    setTimeout(
      () => burst(width * (0.12 + Math.random() * 0.76), height * (0.12 + Math.random() * 0.5)),
      (i + 1) * BURST_GAP
    ));

  const stop = () => {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    canvas.remove();
  };

  let last = performance.now();
  const end = last + bursts * BURST_GAP + 1500;
  const draw = (now) => {
    if (now >= end) {
      stop();
      return;
    }
    // Keeps the same speed on 60Hz and 120Hz screens
    const frames = Math.max(0, Math.min((now - last) / 16.7, 3));
    last = now;
    pen.clearRect(0, 0, width, height);
    sparks = sparks.filter((spark) => spark.life > 0);
    for (const spark of sparks) {
      const { x, y } = spark;
      spark.x += spark.vx * frames;
      spark.y += spark.vy * frames;
      spark.vx *= 0.965 ** frames;
      spark.vy = spark.vy * 0.965 ** frames + 0.07 * frames;
      spark.life -= 0.016 * frames;
      pen.globalAlpha = Math.max(spark.life, 0);
      pen.strokeStyle = spark.colour;
      pen.lineWidth = spark.size;
      pen.beginPath();
      pen.moveTo(x - spark.vx * 1.5, y - spark.vy * 1.5);
      pen.lineTo(spark.x, spark.y);
      pen.stroke();
    }
    pen.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return stop;
}
