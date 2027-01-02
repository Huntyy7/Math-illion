/**
 * Obsurd Main Application Controller
 * Manages daily schedule, archive page, 16-of-37 Grid Hunt & Visual Grid Hunt deals,
 * Letter Rack & Number Rack tile input, keyboard shortcuts & shuffle, single-tile reveal,
 * Question lead-in countdown with tap-to-start skip, math keypad,
 * Ultra Dramatic Rarity Escalator, Game Show Web Audio & Discovery Tracking.
 */

import { showBugReport } from './bugReport.js';
import { showAccountView } from './accountView.js';
import { withDayChallenge } from './challenge.js';
import { IS_PUBLIC_TESTING } from './testing.js';
import { areTotalsOn, sendTotals, setTotals } from './totals.js';
import { showTotals } from './totalsView.js';
import { pickRandomChallenge, useDayChallenge } from './challengePicker.js';
import { canUseTestMode, getLoginState, getMergeableGuest, isMergeOffered, sync } from './account.js';
import { getFirstScoreWarning, showDiscoveryBoard, showDiscoveryPlace, showLeaderboard, showPlace } from './leaderboardView.js';
import { startLogo } from './logo.js';
import { startRefresh, takeRefreshedPage } from './refresh.js';
import { createTimer, updateTimerUI } from './timer.js';
import { findFractionStart, serializeCalcList } from './keypad.js';
import {
  scoreAnswer,
  validateLetterRackInput,
  evalNumberRackPreview,
  formatNumberRackTokens,
  normalizeText,
  normalizeFoundKey,
  SWEEP_SIZE,
  countSweep
} from './scoring.js';
import {
  getTodayKey,
  isAccountOpen,
  loadStats,
  getStreaks,
  cleanupLegacyFoundAnswers,
  recordFoundAnswer,
  recordRunStart,
  recordRunComplete,
  getBestItems,
  getStatsSummary,
  rerollPlayerName,
  resetLocalStats,
  applySeason,
  replaceStats,
  saveRoundQuestion,
  saveRoundAnswer,
  discardRound,
  updateFoundAnswers
} from './stats.js';
import { createBackupCode, readBackupCode } from './backup.js';
import {
  QUESTION_TYPE_LABELS,
  escapeHtml,
  shuffle,
  isMathKeypadQuestion,
  dealTextGrid,
  dealVisualGrid,
  restoreGridTiles,
  getTileKey,
  renderVisualTileSummary,
  withCurlyX,
  renderLoading,
  renderError,
  DEFAULT_DISCOVERY_FILTERS,
  renderDiscoveries,
  renderDiscoveryResults,
  renderHome,
  getMonthJump,
  renderArchive,
  getLeadInSeconds,
  renderQuestion,
  renderSpellcheckSuggestion,
  renderAmbiguousPrompt,
  renderRetryPrompt,
  renderDuplicatePrompt,
  renderFeedback,
  renderNextButton,
  renderSummary,
  renderStats
} from './renderers.js';
import { updateOldCode } from './updateCode.js';
import { mountThemeToggle } from './theme.js';
import { buildShareText, shareText } from './share.js';
import { renderDayPreview, renderGuide, renderHowToPlay } from './howToPlay.js';
import { CHECKLIST_RANKS, getRulesMet, markRule } from './checklist.js';
import { createGaps, isGapsFull, pressGapKey, updateGaps } from './fillGaps.js';
import { dealSweep, fitSweepTiles, revealSweep, updateSweep } from './cleanSweep.js';

const LEAD_IN_RING_CIRCUMFERENCE = 2 * Math.PI * 34;

const SOUND_MUTE_KEY = 'mathillion_sound_muted';
const ESCALATOR_ORDER = ['common', 'uncommon', 'rare', 'epic', 'mathillion'];
const ESCALATOR_POINTS = [10, 30, 60, 85, 100];
// Ultra Dramatic pacing (ms pause before stepping onto each rung)
const ULTRA_DRAMATIC_DELAYS = [220, 440, 720, 1050, 1480];
// Checklist uses the same pacing, but no rule is marked quicker than this
const MIN_RULE_MS = 440;

const TIER_LABELS = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  mathillion: 'Obsurd'
};

const NR_KEY_TO_OP = {
  '+': '+',
  '-': '−',
  '_': '−',
  '*': '×',
  'x': '×',
  'X': '×',
  '/': '÷',
  '^': '^',
  '(': '(',
  ')': ')'
};

const rootEl = document.getElementById('app');
const timer = createTimer({ urgentAt: 10, tickMs: 100 });
const rackPressTimers = new WeakMap();

const statsUiState = {
  scope: 'first',
  groupBy: 'type',
  showAllDays: false,
  confirmReset: false,
  backup: {}
};

let discoveryFilters = { ...DEFAULT_DISCOVERY_FILTERS };

// Made when the page opens, because Safari only allows copying straight after a tap
let backupCode = null;
let backupRequest = null;


const state = {
  config: null,
  questions: [],
  questionMap: new Map(),
  days: [],
  activeDay: null,
  isTestMode: false,
  isTimerOff: false,
  // True while a first attempt is being saved question by question
  isRoundSaved: false,
  // Fixed when the round starts, so finishing after midnight still counts for the streak
  startedAsToday: false,
  currentAttempt: 0,
  roundQuestions: [],
  lastTry: null,
  currentIndex: 0,
  currentTiles: [],
  selectedTileIndex: null,
  // The tiles tapped in Clean Sweep, by their place on the board
  sweepTiles: new Set(),
  // What's typed in Fill the Gaps or Checklist, and which gap is selected
  gaps: { values: [], selected: 0 },
  calcRoot: [],
  calcCursor: null,
  nrTokens: [],
  nrCursor: 0,
  nrKeyBuffer: '',
  nrKeyBufferTimer: null,
  locked: false,
  pendingDuplicateKey: null,
  inLeadIn: false,
  leadInRaf: null,
  leadInQuestion: null,
  questionStartedAt: null,
  history: [],
  revealTimers: [],
  revealContext: null,
  sweepReveal: null
};

function isGridQuestion(question) {
  return question?.type === 'grid_hunt' || question?.type === 'visual_grid_hunt';
}

function isSweepQuestion(question) {
  return question?.type === 'clean_sweep';
}

/** Fill the Gaps and Checklist share their boxes and keypad. */
function isGapsQuestion(question) {
  return question?.type === 'fill_gaps' || isChecklistQuestion(question);
}

function isChecklistQuestion(question) {
  return question?.type === 'checklist';
}

function isLetterRackQuestion(question) {
  return question?.type === 'letter_rack';
}

function isNumberRackQuestion(question) {
  return question?.type === 'number_rack';
}

function syncVisualViewport() {
  const vv = window.visualViewport;
  const offset = vv ? Math.max(0, vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--vv-offset', `${offset}px`);

  const floatingPill = document.getElementById('floating-timer-pill');
  const mainPill = document.getElementById('timer-pill');
  if (!floatingPill) return;

  if (!mainPill || state.locked || state.inLeadIn) {
    floatingPill.classList.remove('is-visible');
    return;
  }

  const rect = mainPill.getBoundingClientRect();
  const isScrolledOutOfView = rect.bottom < offset + 4;
  floatingPill.classList.toggle('is-visible', isScrolledOutOfView);
}

function fitGridTiles() {
  fitSweepTiles();
  const tiles = [...rootEl.querySelectorAll('.grid-tile:not(.visual-grid-tile)')]
    .map((tile) => ({ tile, inner: tile.querySelector('.grid-tile-inner') }))
    .filter(({ inner }) => inner);
  tiles.forEach(({ inner }) => (inner.style.fontSize = ''));
  // Each tile's text fills the space it has. Long ones shrink, and short ones grow up to a limit,
  // which is higher for fractions because their numbers start off smaller
  const scales = tiles.map(({ tile, inner }) => {
    const { paddingTop, paddingBottom } = getComputedStyle(tile);
    const width = tile.clientWidth - 10;
    const height = tile.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
    if (width <= 0) return 1;
    const mostGrowth = inner.querySelector('.mfrac, .math-frac') ? 1.45 : 1.2;
    const growth = Math.max(1, Math.min(mostGrowth, height / inner.scrollHeight));
    return Math.max(0.6, Math.min(growth, width / inner.scrollWidth));
  });
  tiles.forEach(({ inner }, i) => {
    if (Math.abs(scales[i] - 1) > 0.01) inner.style.fontSize = `${(scales[i] * 100).toFixed(1)}%`;
  });
}

function renderMath(container = rootEl) {
  if (!container || typeof window.renderMathInElement !== 'function') return;
  window.renderMathInElement(container, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false }
    ],
    throwOnError: false
  });
  fitGridTiles();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => fitGridTiles());
  }
}

/* =========================================
   0. Game Show Web Audio Synthesizer
   ========================================= */
let audioCtx = null;
let soundMuted = false;

try {
  soundMuted = localStorage.getItem(SOUND_MUTE_KEY) === '1';
} catch {
  soundMuted = false;
}

function unlockAudio() {
  if (soundMuted) return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({
  freq,
  endFreq = null,
  type = 'triangle',
  startOffset = 0,
  duration = 0.18,
  gain = 0.14,
  attack = 0.008
}) {
  const ctx = unlockAudio();
  if (!ctx || soundMuted) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playGameShowStep(stepIdx) {
  const baseNotes = [392.0, 440.0, 523.25, 659.25, 783.99];
  const f = baseNotes[Math.min(stepIdx, baseNotes.length - 1)];
  playTone({ freq: f, type: 'triangle', duration: 0.24, gain: 0.13 });
  playTone({ freq: f * 2, type: 'sine', duration: 0.18, gain: 0.05 });
}

function playGameShowTension(targetIdx) {
  const pulses = targetIdx >= 4 ? 4 : 2;
  const startFreq = targetIdx >= 4 ? 330 : 293.66;
  for (let i = 0; i < pulses; i++) {
    playTone({
      freq: startFreq + i * 28,
      type: 'sine',
      startOffset: 0.16 + i * 0.24,
      duration: 0.14,
      gain: 0.045
    });
  }
}

function playGameShowLand(rarity) {
  switch (rarity) {
    case 'common':
      playTone({ freq: 523.25, type: 'triangle', duration: 0.28, gain: 0.14 });
      playTone({ freq: 659.25, type: 'sine', startOffset: 0.06, duration: 0.3, gain: 0.1 });
      break;

    case 'uncommon':
      playTone({ freq: 523.25, type: 'triangle', duration: 0.18, gain: 0.13 });
      playTone({ freq: 659.25, type: 'triangle', startOffset: 0.09, duration: 0.34, gain: 0.15 });
      playTone({ freq: 1318.5, type: 'sine', startOffset: 0.09, duration: 0.28, gain: 0.05 });
      break;

    case 'rare':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone({ freq: f, type: 'triangle', startOffset: i * 0.075, duration: 0.36, gain: 0.13 });
        playTone({ freq: f * 2, type: 'sine', startOffset: i * 0.075, duration: 0.24, gain: 0.045 });
      });
      break;

    case 'epic':
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone({
          freq: f,
          type: i < 2 ? 'sawtooth' : 'triangle',
          startOffset: i * 0.07,
          duration: 0.45,
          gain: i < 2 ? 0.055 : 0.13
        });
      });
      playTone({ freq: 523.25, type: 'sine', startOffset: 0.3, duration: 0.65, gain: 0.09 });
      playTone({ freq: 783.99, type: 'sine', startOffset: 0.3, duration: 0.65, gain: 0.08 });
      playTone({ freq: 1046.5, type: 'triangle', startOffset: 0.3, duration: 0.72, gain: 0.12 });
      break;

    case 'mathillion':
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        playTone({
          freq: f,
          type: 'triangle',
          startOffset: i * 0.065,
          duration: 0.55,
          gain: 0.13
        });
        playTone({
          freq: f * 2,
          type: 'sine',
          startOffset: i * 0.065 + 0.02,
          duration: 0.38,
          gain: 0.05
        });
      });
      [261.63, 523.25, 659.25, 783.99, 1046.5].forEach((f) => {
        playTone({
          freq: f,
          type: 'triangle',
          startOffset: 0.42,
          duration: 1.05,
          gain: 0.075,
          attack: 0.02
        });
      });
      break;

    default:
      playGameShowMiss();
  }
}

function playGameShowMiss() {
  playTone({ freq: 246.94, endFreq: 220.0, type: 'triangle', startOffset: 0, duration: 0.22, gain: 0.13 });
  playTone({ freq: 196.0, endFreq: 164.81, type: 'triangle', startOffset: 0.2, duration: 0.38, gain: 0.13 });
}

function playRackClick({ isGold = false } = {}) {
  if (isGold) {
    // Crisp keycap tap with a subtle bright chime for the required gold tile
    playTone({ freq: 784, endFreq: 523.25, type: 'triangle', duration: 0.055, gain: 0.065, attack: 0.003 });
    playTone({ freq: 1568, endFreq: 1318.5, type: 'sine', startOffset: 0.01, duration: 0.075, gain: 0.032, attack: 0.004 });
    return;
  }

  // Short, low-gain mechanical keycap click
  playTone({ freq: 580, endFreq: 240, type: 'triangle', duration: 0.045, gain: 0.06, attack: 0.003 });
  playTone({ freq: 1320, endFreq: 880, type: 'sine', duration: 0.022, gain: 0.025, attack: 0.002 });
}

function playNrOpClick() {
  playTone({ freq: 440, endFreq: 220, type: 'triangle', duration: 0.04, gain: 0.05, attack: 0.003 });
}

function playRackShuffle() {
  // Quick 4-tap riffle (~135ms) synced to the .is-shuffling pop animation
  const notes = [340, 460, 390, 560];
  notes.forEach((freq, i) => {
    playTone({
      freq,
      endFreq: freq * 0.65,
      type: 'triangle',
      startOffset: i * 0.032,
      duration: 0.038,
      gain: 0.045,
      attack: 0.003
    });
  });
}

function mountSoundToggle() {
  if (document.getElementById('sound-toggle-btn')) return;

  const homeBtn = document.getElementById('home-btn');
  const header =
    homeBtn?.parentElement ||
    document.querySelector('.app-header') ||
    document.querySelector('header');
  if (!header) return;

  let actionsEl = header.classList.contains('header-actions')
    ? header
    : header.querySelector('.header-actions');

  if (!actionsEl) {
    actionsEl = document.createElement('div');
    actionsEl.className = 'header-actions';
    if (homeBtn && homeBtn.parentElement) {
      homeBtn.parentElement.insertBefore(actionsEl, homeBtn);
      actionsEl.appendChild(homeBtn);
    } else {
      header.appendChild(actionsEl);
    }
  }

  const barEl = actionsEl.parentElement;
  if (barEl) {
    barEl.classList.add('header-single-row');
    barEl.appendChild(actionsEl);
  }

  const btn = document.createElement('button');
  btn.id = 'sound-toggle-btn';
  btn.type = 'button';
  btn.className = 'header-home-btn header-sound-btn';

  const syncLabel = () => {
    btn.textContent = soundMuted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', soundMuted ? 'Unmute game sounds' : 'Mute game sounds');
    btn.title = soundMuted ? 'Sound off' : 'Sound on';
  };

  syncLabel();
  btn.addEventListener('click', () => {
    soundMuted = !soundMuted;
    try {
      localStorage.setItem(SOUND_MUTE_KEY, soundMuted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    syncLabel();
    if (!soundMuted) {
      unlockAudio();
      playTone({ freq: 659.25, type: 'triangle', duration: 0.14, gain: 0.1 });
    }
  });

  actionsEl.insertBefore(btn, actionsEl.firstChild);
}

/* =========================================
   1. Question Lead-In Controller
   ========================================= */
function cancelLeadIn() {
  if (state.leadInRaf !== null) {
    cancelAnimationFrame(state.leadInRaf);
    state.leadInRaf = null;
  }
  state.inLeadIn = false;
  state.leadInQuestion = null;
}

function setLeadInControlsDisabled(disabled, question) {
  if (!question) return;

  if (isGridQuestion(question)) {
    rootEl.querySelectorAll('.grid-tile').forEach((btn) => {
      btn.disabled = disabled;
    });
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) {
      submitBtn.disabled = disabled || state.selectedTileIndex === null;
    }
    return;
  }

  if (isSweepQuestion(question)) {
    rootEl.querySelectorAll('.sweep-tile').forEach((btn) => {
      btn.disabled = disabled;
    });
    document.getElementById('submit-btn').disabled = disabled || !state.sweepTiles.size;
    return;
  }

  if (isGapsQuestion(question)) {
    updateGaps(question, state.gaps, disabled);
    return;
  }

  if (isMathKeypadQuestion(question)) {
    rootEl.querySelectorAll('.key-btn').forEach((btn) => {
      btn.disabled = disabled || btn.hasAttribute('data-banned');
    });
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = disabled;
    return;
  }

  if (isNumberRackQuestion(question)) {
    rootEl.querySelectorAll('.nr-tile, .nr-action-btn').forEach((btn) => {
      btn.disabled = disabled;
    });
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = disabled || state.nrTokens.length === 0;
    return;
  }

  if (isLetterRackQuestion(question)) {
    rootEl.querySelectorAll('.rack-tile, .rack-action-btn').forEach((btn) => {
      btn.disabled = disabled;
    });
  }

  const inputEl = document.getElementById('answer-input');
  const submitBtn = document.getElementById('submit-btn');
  if (inputEl) inputEl.disabled = disabled;
  if (submitBtn) submitBtn.disabled = disabled;
}

function startRoundTimer(question, elapsedMs = 0) {
  const pillEl = document.getElementById('timer-pill');
  const fillEl = document.getElementById('timer-fill');
  const floatingPillEl = document.getElementById('floating-timer-pill');

  if (pillEl) pillEl.classList.remove('is-primed');
  if (fillEl) fillEl.classList.remove('is-primed');

  state.questionStartedAt = performance.now() - elapsedMs;

  if (state.isTestMode && state.isTimerOff) {
    showTimerOff();
    return;
  }

  timer.start(question.timeLimit, {
    elapsedMs,
    onTick(tickState) {
      updateTimerUI(pillEl, fillEl, tickState);
      if (floatingPillEl && pillEl) {
        floatingPillEl.textContent = pillEl.textContent;
        floatingPillEl.classList.toggle('is-urgent', pillEl.classList.contains('is-urgent'));
      }
    },
    onExpire() {
      handleSubmission({ timedOut: true });
    }
  });
}

function finishLeadIn({ byUserGesture = false, elapsedMs = 0 } = {}) {
  if (!state.inLeadIn) return;

  const question = state.leadInQuestion || state.roundQuestions[state.currentIndex];
  cancelLeadIn();

  const stageEl = document.getElementById('leadin-stage');
  const contentEl = document.getElementById('leadin-content');
  const veilEl = document.getElementById('leadin-veil');

  if (stageEl) {
    stageEl.classList.remove('is-veiled');
    stageEl.classList.add('is-unlocked');
  }
  if (contentEl) {
    contentEl.removeAttribute('aria-hidden');
  }
  if (veilEl) {
    veilEl.classList.add('is-dismissing');
    veilEl.setAttribute('aria-hidden', 'true');
    veilEl.removeAttribute('data-action');
    veilEl.removeAttribute('tabindex');
    setTimeout(() => veilEl.remove(), 220);
  }

  setLeadInControlsDisabled(false, question);
  if (isLetterRackQuestion(question)) {
    syncLetterRackUI(question);
  } else if (isNumberRackQuestion(question)) {
    syncNumberRackUI(question);
  }
  fitGridTiles();
  saveOpenQuestion(Date.now() - elapsedMs);
  startRoundTimer(question, elapsedMs);
  syncVisualViewport();

  const inputEl = document.getElementById('answer-input');
  if (inputEl && !isLetterRackQuestion(question) && !isNumberRackQuestion(question)) {
    if (byUserGesture) {
      // Synchronous focus inside the tap handler lets iOS Safari open the keyboard
      inputEl.focus({ preventScroll: true });
    } else {
      requestAnimationFrame(() => inputEl.focus({ preventScroll: true }));
    }
  }
}

function saveOpenQuestion(startsAt) {
  if (!state.isRoundSaved) return;
  saveRoundQuestion(state.activeDay.day, {
    index: state.currentIndex,
    startsAt,
    tiles: state.currentTiles.map(getTileKey)
  });
}

function startLeadIn(question) {
  cancelLeadIn();
  timer.stop();
  state.questionStartedAt = null;

  state.inLeadIn = true;
  state.leadInQuestion = question;
  setLeadInControlsDisabled(true, question);

  const pillEl = document.getElementById('timer-pill');
  const fillEl = document.getElementById('timer-fill');
  if (pillEl) pillEl.classList.add('is-primed');
  if (fillEl) {
    fillEl.classList.add('is-primed');
    fillEl.style.width = '100%';
  }

  syncVisualViewport();

  const leadInMs = getLeadInSeconds(question) * 1000;
  const ringEl = document.getElementById('leadin-ring-progress');
  const countEl = document.getElementById('leadin-count');
  const startTime = performance.now();
  let lastWhole = Math.ceil(leadInMs / 1000);

  if (countEl) {
    countEl.textContent = String(lastWhole);
  }
  if (ringEl) {
    ringEl.style.strokeDashoffset = '0';
  }

  const tick = (now) => {
    if (!state.inLeadIn) return;

    // The first frame can start just before startTime
    const elapsed = Math.max(0, now - startTime);
    const remaining = Math.max(0, leadInMs - elapsed);
    const fraction = remaining / leadInMs;

    if (ringEl) {
      ringEl.style.strokeDashoffset = (LEAD_IN_RING_CIRCUMFERENCE * (1 - fraction)).toFixed(2);
    }

    const whole = Math.max(1, Math.ceil(remaining / 1000));
    if (countEl && whole !== lastWhole) {
      lastWhole = whole;
      countEl.textContent = String(whole);
      countEl.classList.remove('is-tick');
      void countEl.offsetWidth;
      countEl.classList.add('is-tick');
    }

    if (remaining <= 0) {
      finishLeadIn({ byUserGesture: false });
      return;
    }

    state.leadInRaf = requestAnimationFrame(tick);
  };

  state.leadInRaf = requestAnimationFrame(tick);
}

/* =========================================
   2. Rarity Escalator Animation Controller
   ========================================= */
function cancelRevealAnimation() {
  for (const id of state.revealTimers) {
    clearTimeout(id);
  }
  state.revealTimers = [];
  state.revealContext = null;
  state.sweepReveal?.cancel();
  state.sweepReveal = null;
}

function spawnRevealSparkles(rarity) {
  const host = document.getElementById('reveal-sparkles');
  if (!host) return;
  const count = rarity === 'mathillion' ? 18 : rarity === 'epic' ? 12 : rarity === 'rare' ? 7 : 0;
  if (!count) return;

  const palette = {
    rare: ['#2563eb', '#60a5fa', '#93c5fd'],
    epic: ['#9333ea', '#c084fc', '#e879f9'],
    mathillion: ['#d97706', '#f59e0b', '#fbbf24', '#dc143c']
  }[rarity] || ['#f59e0b'];

  let html = '';
  for (let i = 0; i < count; i++) {
    const angle = (360 / count) * i + Math.random() * 14;
    const dist = 36 + Math.random() * 54;
    const tx = Math.cos((angle * Math.PI) / 180) * dist;
    const ty = Math.sin((angle * Math.PI) / 180) * dist * 0.65;
    const color = palette[i % palette.length];
    const delay = (Math.random() * 0.12).toFixed(2);
    html += `<span class="reveal-spark" style="--tx:${tx.toFixed(1)}px; --ty:${ty.toFixed(1)}px; --c:${color}; animation-delay:${delay}s;"></span>`;
  }
  host.innerHTML = html;
}

function finalizeReveal({ result, autoSubmitted, rulesMet }) {
  cancelRevealAnimation();
  rulesMet?.forEach((isMet, i) => markRule(i, isMet));

  const boxEl = document.getElementById('reveal-box');
  const ptsEl = document.getElementById('reveal-pts');
  const buzzerEl = document.getElementById('reveal-buzzer');
  const footerEl = document.getElementById('reveal-footer');
  const hintEl = document.getElementById('escalator-hint');
  const wrapEl = document.getElementById('escalator-wrap');

  const targetIdx = ESCALATOR_ORDER.indexOf(result.rarity);

  if (wrapEl && targetIdx >= 0) {
    wrapEl.removeAttribute('data-action');
    wrapEl.removeAttribute('tabindex');
    wrapEl.classList.add('is-done');

    wrapEl.querySelectorAll('.escalator-rung').forEach((el) => {
      const idx = ESCALATOR_ORDER.indexOf(el.dataset.rung);
      el.classList.remove('is-climbing', 'is-passed', 'is-landed');
      if (idx < targetIdx) {
        el.classList.add('is-passed');
      } else if (idx === targetIdx) {
        el.classList.add('is-landed');
      }
    });
  }

  if (hintEl) hintEl.remove();

  if (boxEl) {
    boxEl.classList.remove('is-climbing');
    boxEl.classList.add(`landed-${result.rarity}`);
  }

  if (ptsEl) {
    ptsEl.textContent = `+${result.points} pts`;
    ptsEl.classList.remove('is-pop');
    void ptsEl.offsetWidth;
    ptsEl.classList.add('is-pop');
  }

  if (buzzerEl && autoSubmitted) {
    buzzerEl.style.display = 'inline-block';
  }

  if (footerEl) {
    footerEl.classList.remove('is-pending');
    scrollToReveal();
  }

  spawnRevealSparkles(result.rarity);
  playGameShowLand(result.rarity);
}

/** Moves the ladder up to a rung, before the final one lands. */
function climbTo(step) {
  document.querySelectorAll('#escalator-wrap .escalator-rung').forEach((el) => {
    const idx = ESCALATOR_ORDER.indexOf(el.dataset.rung);
    el.classList.toggle('is-passed', idx < step);
    el.classList.toggle('is-climbing', idx === step);
  });
  const ptsEl = document.getElementById('reveal-pts');
  if (ptsEl) ptsEl.textContent = `+${ESCALATOR_POINTS[step]} pts`;
  playGameShowStep(step);
}

function startEscalatorReveal({ result, autoSubmitted }) {
  cancelRevealAnimation();

  if (result.points <= 0 || result.rarity === 'miss') {
    playGameShowMiss();
    return;
  }

  const targetIdx = ESCALATOR_ORDER.indexOf(result.rarity);
  if (targetIdx < 0) {
    finalizeReveal({ result, autoSubmitted });
    return;
  }

  state.revealContext = { result, autoSubmitted };

  let elapsed = 0;

  for (let step = 0; step <= targetIdx; step++) {
    const stepDelay = ULTRA_DRAMATIC_DELAYS[step] ?? 450;

    if (step === targetIdx && targetIdx >= 3) {
      const tensionTimer = setTimeout(() => {
        if (!state.revealContext) return;
        playGameShowTension(targetIdx);
      }, elapsed + 120);
      state.revealTimers.push(tensionTimer);
    }

    elapsed += stepDelay;

    const stepTimer = setTimeout(() => {
      if (!state.revealContext) return;

      if (step === targetIdx) {
        finalizeReveal({ result, autoSubmitted });
        return;
      }

      climbTo(step);
    }, elapsed);

    state.revealTimers.push(stepTimer);
  }
}

/** Brings the Next button back into view if the note pushed it off the screen. */
function scrollToReveal() {
  requestAnimationFrame(() => {
    document.getElementById('reveal-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}

/** Marks a Checklist answer one rule at a time, with the ladder climbing as each one is ticked. */
function startChecklistReveal({ result, autoSubmitted, rulesMet }) {
  cancelRevealAnimation();
  const context = { result, autoSubmitted, rulesMet };

  if (result.points <= 0) {
    rulesMet.forEach((isMet, i) => markRule(i, isMet));
    scrollToReveal();
    playGameShowMiss();
    return;
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finalizeReveal(context);
    return;
  }

  state.revealContext = context;
  const steps = rulesMet.map((isMet, i) => ({ rule: i, isMet }));
  // All five rules only reach Epic, so an Obsurd answer has one more rung to go
  if (result.rarity === 'mathillion') steps.push({ rung: ESCALATOR_ORDER.indexOf('mathillion') });

  let matched = 0;
  let elapsed = 0;
  steps.forEach(({ rule, isMet, rung }, i) => {
    // Each wait is as long as the next rung would take on other questions, whether or not the
    // rule turns out to be met, so the pace doesn't give it away
    const nextRung = rung ?? ESCALATOR_ORDER.indexOf(CHECKLIST_RANKS[matched + 1]);
    if (isMet) matched++;
    if (nextRung >= 3) {
      state.revealTimers.push(setTimeout(() => playGameShowTension(nextRung), elapsed + 120));
    }
    elapsed += Math.max(MIN_RULE_MS, ULTRA_DRAMATIC_DELAYS[nextRung]);

    state.revealTimers.push(setTimeout(() => {
      if (i === steps.length - 1) {
        finalizeReveal(context);
        return;
      }
      markRule(rule, isMet);
      if (isMet) climbTo(nextRung);
    }, elapsed));
  });
}

/* =========================================
   3. Daily Schedule & 16-of-37 Grid Dealer
   ========================================= */
function getLiveDays() {
  const todayKey = getTodayKey();
  const sorted = [...state.days].sort((a, b) => a.day - b.day);
  const released = sorted.filter((d) => !d.date || d.date <= todayKey);
  return released.length ? released : sorted;
}

function getTodayDay() {
  const live = getLiveDays();
  return live[live.length - 1] || null;
}

/* =========================================
   4. Natural-Display Math Keypad Engine
   ========================================= */
function resetCalculator() {
  state.calcRoot = [];
  state.calcCursor = { list: state.calcRoot, index: 0 };
}

function insertCalcNode(node) {
  const { list, index } = state.calcCursor;
  list.splice(index, 0, node);
  state.calcCursor.index = index + 1;
}

function findParentSlot(nodes, targetList) {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'frac') {
      if (node.num === targetList) return { parentList: nodes, nodeIndex: i, slotName: 'num' };
      if (node.den === targetList) return { parentList: nodes, nodeIndex: i, slotName: 'den' };
      const nested = findParentSlot(node.num, targetList) || findParentSlot(node.den, targetList);
      if (nested) return nested;
    } else if (node.body) {
      if (node.body === targetList) return { parentList: nodes, nodeIndex: i, slotName: 'body' };
      const nested = findParentSlot(node.body, targetList);
      if (nested) return nested;
    }
  }
  return null;
}

function moveCursorLeft() {
  const { list, index } = state.calcCursor;
  if (index > 0) {
    const prev = list[index - 1];
    if (prev.type === 'frac') {
      state.calcCursor = { list: prev.den, index: prev.den.length };
    } else if (prev.body) {
      state.calcCursor = { list: prev.body, index: prev.body.length };
    } else {
      state.calcCursor.index -= 1;
    }
    return;
  }

  const parent = findParentSlot(state.calcRoot, list);
  if (!parent) return;
  if (parent.slotName === 'den') {
    const fracNode = parent.parentList[parent.nodeIndex];
    state.calcCursor = { list: fracNode.num, index: fracNode.num.length };
  } else {
    state.calcCursor = { list: parent.parentList, index: parent.nodeIndex };
  }
}

function moveCursorRight() {
  const { list, index } = state.calcCursor;
  if (index < list.length) {
    const next = list[index];
    if (next.type === 'frac') {
      state.calcCursor = { list: next.num, index: 0 };
    } else if (next.body) {
      state.calcCursor = { list: next.body, index: 0 };
    } else {
      state.calcCursor.index += 1;
    }
    return;
  }

  const parent = findParentSlot(state.calcRoot, list);
  if (!parent) return;
  if (parent.slotName === 'num') {
    const fracNode = parent.parentList[parent.nodeIndex];
    state.calcCursor = { list: fracNode.den, index: 0 };
  } else {
    state.calcCursor = { list: parent.parentList, index: parent.nodeIndex + 1 };
  }
}

function handleCalcBackspace() {
  const { list, index } = state.calcCursor;
  if (index > 0) {
    const prev = list[index - 1];
    if (prev.type === 'frac') {
      if (prev.num.length === 0 && prev.den.length === 0) {
        list.splice(index - 1, 1);
        state.calcCursor.index -= 1;
      } else {
        state.calcCursor = { list: prev.den, index: prev.den.length };
      }
    } else if (prev.body) {
      if (prev.body.length === 0) {
        list.splice(index - 1, 1);
        state.calcCursor.index -= 1;
      } else {
        state.calcCursor = { list: prev.body, index: prev.body.length };
      }
    } else {
      list.splice(index - 1, 1);
      state.calcCursor.index -= 1;
    }
    return;
  }

  const parent = findParentSlot(state.calcRoot, list);
  if (!parent) return;
  const node = parent.parentList[parent.nodeIndex];

  if (node.type === 'frac') {
    if (parent.slotName === 'den') {
      state.calcCursor = { list: node.num, index: node.num.length };
    } else {
      const merged = [...node.num, ...node.den];
      parent.parentList.splice(parent.nodeIndex, 1, ...merged);
      state.calcCursor = { list: parent.parentList, index: parent.nodeIndex };
    }
  } else if (node.body) {
    parent.parentList.splice(parent.nodeIndex, 1, ...node.body);
    state.calcCursor = { list: parent.parentList, index: parent.nodeIndex };
  }
}

function handleKeypadPress(key) {
  if (state.locked || state.inLeadIn) return;
  if (key !== 'left' && key !== 'right') clearPendingDuplicate();

  if (key === 'C') {
    resetCalculator();
  } else if (key === '⌫') {
    handleCalcBackspace();
  } else if (key === 'left') {
    moveCursorLeft();
  } else if (key === 'right') {
    moveCursorRight();
  } else if (key === 'frac') {
    const { list, index } = state.calcCursor;
    const start = findFractionStart(list, index);
    const numNodes = list.splice(start, index - start);
    const fracNode = { type: 'frac', num: numNodes, den: [] };
    list.splice(start, 0, fracNode);
    state.calcCursor = { list: numNodes.length ? fracNode.den : fracNode.num, index: 0 };
  } else if (key === 'sq') {
    const powNode = { type: 'pow', body: [{ type: 'tok', val: '2' }] };
    insertCalcNode(powNode);
  } else if (key === 'pow') {
    const powNode = { type: 'pow', body: [] };
    insertCalcNode(powNode);
    state.calcCursor = { list: powNode.body, index: 0 };
  } else if (key === 'sqrt' || key === 'cbrt' || key === 'abs') {
    const boxNode = { type: key, body: [] };
    insertCalcNode(boxNode);
    state.calcCursor = { list: boxNode.body, index: 0 };
  } else if (['sin', 'cos', 'tan', 'log', 'ln'].includes(key)) {
    insertCalcNode({ type: 'tok', val: `${key}(` });
  } else {
    insertCalcNode({ type: 'tok', val: key });
  }

  updateEquationDisplay();
}

function renderCalcListHtml(list) {
  const isCursorHere = state.calcCursor.list === list;
  let html = '';

  if (list.length === 0 && !isCursorHere) {
    return '<span class="math-slot"></span>';
  }

  for (let i = 0; i <= list.length; i++) {
    if (isCursorHere && state.calcCursor.index === i) {
      html += '<span class="math-cursor"></span>';
    }
    if (i === list.length) break;

    const node = list[i];
    if (node.type === 'tok') {
      html += node.val === 'x'
        ? '<var class="math-var">x</var>'
        : escapeHtml(node.val);
    } else if (node.type === 'frac') {
      html += `<span class="math-frac"><span class="math-num">${renderCalcListHtml(node.num)}</span><span class="math-den">${renderCalcListHtml(node.den)}</span></span>`;
    } else if (node.type === 'pow') {
      html += `<sup>${renderCalcListHtml(node.body)}</sup>`;
    } else if (node.type === 'sqrt') {
      html += `<span class="math-sqrt"><span class="math-rad-sign">√</span><span class="math-radicand">${renderCalcListHtml(node.body)}</span></span>`;
    } else if (node.type === 'cbrt') {
      html += `<span class="math-sqrt"><span class="math-root-idx">3</span><span class="math-rad-sign">√</span><span class="math-radicand">${renderCalcListHtml(node.body)}</span></span>`;
    } else if (node.type === 'abs') {
      html += `|${renderCalcListHtml(node.body)}|`;
    }
  }

  return html;
}

function renderStaticCalcHtml(list) {
  return list
    .map((node) => {
      if (node.type === 'tok') {
        return node.val === 'x' ? '<var class="math-var">x</var>' : escapeHtml(node.val);
      }
      if (node.type === 'frac') {
        return `<span class="math-frac"><span class="math-num">${renderStaticCalcHtml(node.num)}</span><span class="math-den">${renderStaticCalcHtml(node.den)}</span></span>`;
      }
      if (node.type === 'pow') {
        return `<sup>${renderStaticCalcHtml(node.body)}</sup>`;
      }
      if (node.type === 'sqrt') {
        return `<span class="math-sqrt"><span class="math-rad-sign">√</span><span class="math-radicand">${renderStaticCalcHtml(node.body)}</span></span>`;
      }
      if (node.type === 'cbrt') {
        return `<span class="math-sqrt"><span class="math-root-idx">3</span><span class="math-rad-sign">√</span><span class="math-radicand">${renderStaticCalcHtml(node.body)}</span></span>`;
      }
      if (node.type === 'abs') {
        return `|${renderStaticCalcHtml(node.body)}|`;
      }
      return '';
    })
    .join('');
}

function updateEquationDisplay() {
  const displayEl = document.getElementById('math-display');
  if (!displayEl) return;

  if (state.calcRoot.length === 0) {
    displayEl.innerHTML = withCurlyX(escapeHtml(displayEl.dataset.emptyLabel || 'Enter your answer…'));
    displayEl.classList.add('is-empty');
  } else {
    displayEl.innerHTML = renderCalcListHtml(state.calcRoot);
    displayEl.classList.remove('is-empty');
  }
}

/* =========================================
   4b. Letter Rack Tile & Live Status Controller
   ========================================= */
function triggerTilePressVisual(tile) {
  if (!tile) return;
  const prevTimer = rackPressTimers.get(tile);
  if (prevTimer) clearTimeout(prevTimer);

  tile.classList.add('is-pressed');
  rackPressTimers.set(
    tile,
    setTimeout(() => {
      tile.classList.remove('is-pressed');
      rackPressTimers.delete(tile);
    }, 130)
  );
}

function flashRackTile(letter) {
  const targetNorm = normalizeText(letter).replace(/[^a-z0-9]/g, '');
  if (!targetNorm) return;

  const tile = Array.from(
    rootEl.querySelectorAll('#letter-rack-grid .rack-tile:not(:disabled)')
  ).find((btn) => normalizeText(btn.dataset.letter || '').replace(/[^a-z0-9]/g, '') === targetNorm);

  if (!tile) return;

  playRackClick({ isGold: tile.classList.contains('is-gold') });
  triggerTilePressVisual(tile);
}

function syncLetterRackUI(question) {
  if (!isLetterRackQuestion(question)) return;

  const inputEl = document.getElementById('answer-input');
  const statusEl = document.getElementById('rack-status');
  const reqBadge = document.getElementById('rack-required-badge');
  const rawVal = inputEl?.value ?? '';
  const chars = normalizeText(rawVal).replace(/[^a-z0-9]/g, '');

  const usedCounts = new Map();
  for (const ch of chars) {
    usedCounts.set(ch, (usedCounts.get(ch) || 0) + 1);
  }

  const allowReuse = question.allowReuse !== false;
  const remainingUsed = new Map(usedCounts);

  rootEl.querySelectorAll('.rack-tile').forEach((btn) => {
    const ch = normalizeText(btn.dataset.letter || '').replace(/[^a-z0-9]/g, '');
    const count = ch ? (remainingUsed.get(ch) || 0) : 0;

    if (allowReuse) {
      btn.classList.remove('is-spent');
      btn.disabled = state.locked || state.inLeadIn;
    } else {
      const isSpent = Boolean(ch) && count > 0;
      if (isSpent) remainingUsed.set(ch, count - 1);
      btn.classList.toggle('is-spent', isSpent);
      btn.disabled = state.locked || state.inLeadIn || isSpent;
    }
  });

  if (reqBadge && question.requiredLetter) {
    const reqNorm = normalizeText(question.requiredLetter).replace(/[^a-z0-9]/g, '');
    const reqUpper = escapeHtml(String(question.requiredLetter).toUpperCase());
    const hasReq = Boolean(reqNorm) && chars.includes(reqNorm);
    reqBadge.classList.toggle('is-satisfied', hasReq);
    reqBadge.innerHTML = hasReq
      ? `✓ Includes <strong>${reqUpper}</strong>`
      : `★ Must include <strong>${reqUpper}</strong>`;
  }

  if (!statusEl) return;
  statusEl.classList.remove('is-error', 'is-warn', 'is-ready');

  if (!chars || state.locked) {
    statusEl.textContent = '';
    return;
  }

  const check = validateLetterRackInput(question, rawVal);
  if (check.reason === 'invalid_letters') {
    statusEl.textContent = `Not in rack: ${check.invalidLetters.join(', ')}`;
    statusEl.classList.add('is-error');
  } else if (check.reason === 'overused_letters') {
    statusEl.textContent = `Tile already used: ${check.overusedLetters.join(', ')}`;
    statusEl.classList.add('is-error');
  } else if (check.reason === 'missing_required') {
    const req = String(question.requiredLetter || '').toUpperCase();
    statusEl.textContent = `Include ★ ${req}`;
    statusEl.classList.add('is-warn');
  } else if (check.reason === 'too_short') {
    statusEl.textContent = `At least ${question.minLength} letters needed`;
    statusEl.classList.add('is-warn');
  } else if (check.valid) {
    statusEl.textContent = '✓ Ready to submit';
    statusEl.classList.add('is-ready');
  } else {
    statusEl.textContent = check.feedback || '';
    statusEl.classList.add('is-error');
  }
}

function handleRackLetter(letter) {
  if (state.locked || state.inLeadIn || !letter) return;
  const question = state.roundQuestions[state.currentIndex];
  const inputEl = document.getElementById('answer-input');
  if (!inputEl) return;

  clearPendingDuplicate(question);

  const isGold =
    Boolean(question?.requiredLetter) &&
    normalizeText(letter).replace(/[^a-z0-9]/g, '') ===
      normalizeText(question.requiredLetter).replace(/[^a-z0-9]/g, '');

  playRackClick({ isGold });

  inputEl.value += String(letter).toLowerCase();
  syncLetterRackUI(question);
}

function handleRackBackspace() {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  const inputEl = document.getElementById('answer-input');
  if (!inputEl || !inputEl.value) return;

  clearPendingDuplicate(question);
  inputEl.value = inputEl.value.slice(0, -1);
  syncLetterRackUI(question);
}

function handleRackClear() {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  const inputEl = document.getElementById('answer-input');
  if (!inputEl) return;

  clearPendingDuplicate(question);
  inputEl.value = '';
  syncLetterRackUI(question);
}

function handleRackShuffle() {
  if (state.locked || state.inLeadIn) return;
  const grid = document.getElementById('letter-rack-grid');
  if (!grid) return;

  const tiles = Array.from(grid.querySelectorAll('.rack-tile'));
  if (tiles.length < 2) return;

  playRackShuffle();

  const originalOrder = tiles.map((el) => el.dataset.letter);
  const hasDistinctLetters = new Set(originalOrder).size > 1;

  let nextTiles = shuffle(tiles);
  if (hasDistinctLetters) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const changed = nextTiles.some((el, i) => el.dataset.letter !== originalOrder[i]);
      if (changed) break;
      nextTiles = shuffle(tiles);
    }
  }

  nextTiles.forEach((tile) => {
    tile.classList.remove('is-shuffling');
    grid.appendChild(tile);
    void tile.offsetWidth;
    tile.classList.add('is-shuffling');
  });
}

/* =========================================
   4c. Number Rack Tile, Superscript Bar & Keyboard Controller
   ========================================= */
function clearNrKeyBuffer() {
  if (state.nrKeyBufferTimer !== null) {
    clearTimeout(state.nrKeyBufferTimer);
    state.nrKeyBufferTimer = null;
  }
  state.nrKeyBuffer = '';
}

function resetNumberRack() {
  clearNrKeyBuffer();
  state.nrTokens = [];
  state.nrCursor = 0;
}

function clampNrCursor() {
  state.nrCursor = Math.max(0, Math.min(state.nrCursor, state.nrTokens.length));
}

function clearRetryFeedbackIfUnlocked() {
  if (state.locked) return;
  clearPendingDuplicate();
  const feedbackSlot = document.getElementById('feedback-slot');
  if (feedbackSlot && feedbackSlot.innerHTML) {
    feedbackSlot.innerHTML = '';
  }
}

function findNrExponentEnd(tokens, startIdx, endIdx) {
  let i = startIdx;
  while (i < endIdx && tokens[i].type === 'op' && tokens[i].value === '−') {
    i += 1;
  }
  if (i >= endIdx) return i;

  if (tokens[i].type === 'num') {
    i += 1;
  } else if (tokens[i].type === 'op' && tokens[i].value === '(') {
    let depth = 0;
    while (i < endIdx) {
      if (tokens[i].type === 'op' && tokens[i].value === '(') depth += 1;
      else if (tokens[i].type === 'op' && tokens[i].value === ')') depth -= 1;
      i += 1;
      if (depth === 0) break;
    }
  } else {
    return startIdx;
  }

  if (i < endIdx && tokens[i].type === 'op' && tokens[i].value === '^') {
    const nextEnd = findNrExponentEnd(tokens, i + 1, endIdx);
    return nextEnd > i + 1 ? nextEnd : i + 1;
  }

  return i;
}

function renderNrCaretHtml(opts) {
  if (opts.isStatic || opts.caretPlaced) return '';
  opts.caretPlaced = true;
  const pendingHtml = opts.keyBuffer
    ? `<span class="nr-tok-pending">${escapeHtml(opts.keyBuffer)}</span>`
    : '';
  return `${pendingHtml}<span class="math-cursor nr-cursor"></span>`;
}

function renderNrSliceHtml(tokens, startIdx, endIdx, opts) {
  let html = '';
  const { isStatic, requiredNumber, cursor } = opts;
  const hasRequired = requiredNumber !== undefined && requiredNumber !== null;
  const reqNum = hasRequired ? Number(requiredNumber) : null;

  let i = startIdx;
  while (i < endIdx) {
    if (!isStatic && cursor === i) {
      html += renderNrCaretHtml(opts);
    }

    const tok = tokens[i];
    const prev = i > startIdx ? tokens[i - 1] : null;

    if (tok.type === 'num') {
      const goldCls = hasRequired && Number(tok.value) === reqNum ? ' is-gold' : '';
      html += `<span class="nr-tok-num${goldCls}" data-nr-idx="${i}">${escapeHtml(String(tok.value))}</span>`;
      i += 1;
      continue;
    }

    const op = tok.value;

    if (op === '^') {
      const hasValidBase =
        prev && (prev.type === 'num' || (prev.type === 'op' && prev.value === ')'));
      if (!hasValidBase) {
        html += `<span class="nr-tok-op" data-nr-idx="${i}">^</span>`;
        i += 1;
        continue;
      }

      const expStart = i + 1;
      const expEnd = findNrExponentEnd(tokens, expStart, endIdx);

      if (expEnd === expStart) {
        if (expStart === endIdx) {
          const caretInSlot = !isStatic && cursor === expStart ? renderNrCaretHtml(opts) : '';
          html += isStatic
            ? `<span class="nr-tok-op" data-nr-idx="${i}">^</span>`
            : `<sup class="nr-tok-sup" data-nr-idx="${i}">${caretInSlot}<span class="nr-exp-slot">□</span></sup>`;
        } else {
          html += `<span class="nr-tok-op" data-nr-idx="${i}">^</span>`;
        }
        i += 1;
        continue;
      }

      const innerHtml = renderNrSliceHtml(tokens, expStart, expEnd, opts);
      let isOnlyUnaryMinus = expEnd > expStart;
      for (let k = expStart; k < expEnd; k++) {
        if (tokens[k].type !== 'op' || tokens[k].value !== '−') {
          isOnlyUnaryMinus = false;
          break;
        }
      }
      const trailingSlot =
        !isStatic && expEnd === tokens.length && isOnlyUnaryMinus
          ? '<span class="nr-exp-slot">□</span>'
          : '';

      html += `<sup class="nr-tok-sup">${innerHtml}${trailingSlot}</sup>`;
      i = expEnd;
      continue;
    }

    if (op === '(' || op === ')') {
      html += `<span class="nr-tok-paren" data-nr-idx="${i}">${escapeHtml(op)}</span>`;
      i += 1;
      continue;
    }

    const isUnaryMinus =
      op === '−' && (!prev || (prev.type === 'op' && prev.value !== ')'));

    if (isUnaryMinus) {
      html += `<span class="nr-tok-unary" data-nr-idx="${i}">−</span>`;
    } else {
      html += `<span class="nr-tok-op" data-nr-idx="${i}"> ${escapeHtml(op)} </span>`;
    }
    i += 1;
  }

  return html;
}

function renderNumberRackTokensHtml(
  tokens,
  { isStatic = false, requiredNumber = null, cursor = tokens.length, keyBuffer = '' } = {}
) {
  if (!Array.isArray(tokens) || (!tokens.length && !keyBuffer)) return '';
  const opts = { isStatic, requiredNumber, cursor, keyBuffer, caretPlaced: false };
  let html = renderNrSliceHtml(tokens, 0, tokens.length, opts);
  if (!isStatic && !opts.caretPlaced && cursor >= tokens.length) {
    html += renderNrCaretHtml(opts);
  }
  return html;
}

function syncNumberRackUI(question) {
  if (!isNumberRackQuestion(question)) return;

  clampNrCursor();
  const preview = evalNumberRackPreview(question, state.nrTokens);
  const barEl = document.getElementById('nr-expression-bar');
  const displayEl = document.getElementById('nr-expression-display');
  const previewPill = document.getElementById('nr-preview-pill');
  const statusEl = document.getElementById('nr-status');
  const reqBadge = document.getElementById('nr-required-badge');
  const submitBtn = document.getElementById('submit-btn');

  const isWinningMatch =
    preview.hasValue &&
    preview.equalsTarget &&
    preview.validTiles &&
    preview.requiredSurvived &&
    preview.activeOps.length > 0;

  if (displayEl) {
    if (state.nrTokens.length === 0 && !state.nrKeyBuffer) {
      displayEl.textContent = displayEl.dataset.emptyLabel || 'Tap tiles to build an expression…';
      displayEl.classList.add('is-empty');
    } else {
      displayEl.innerHTML = renderNumberRackTokensHtml(state.nrTokens, {
        isStatic: state.locked,
        requiredNumber: question.requiredNumber,
        cursor: state.nrCursor,
        keyBuffer: state.nrKeyBuffer
      });
      displayEl.classList.remove('is-empty');
    }
  }

  if (previewPill) {
    previewPill.classList.remove('is-empty', 'is-match', 'is-mismatch', 'is-error');
    if (state.nrTokens.length === 0) {
      previewPill.textContent = '';
      previewPill.title = '';
      previewPill.classList.add('is-empty');
    } else if (preview.evalError) {
      previewPill.textContent = '!';
      previewPill.title = preview.evalError;
      previewPill.classList.add('is-error');
    } else if (!preview.hasValue) {
      previewPill.textContent = '= …';
      previewPill.title = '';
      previewPill.classList.add('is-empty');
    } else {
      previewPill.textContent = `= ${preview.displayValue}`;
      previewPill.title = '';
      previewPill.classList.add(isWinningMatch ? 'is-match' : 'is-mismatch');
    }
  }

  if (barEl) {
    barEl.classList.toggle('is-match', isWinningMatch);
    barEl.classList.toggle('is-error', Boolean(preview.evalError));
  }

  // Sync number tiles (spent state if reuse is disabled)
  const allowReuse = Boolean(question.allowReuse);
  const usedTileIds = new Set(
    state.nrTokens
      .filter((t) => t.type === 'num' && t.tileId !== null && t.tileId !== undefined)
      .map((t) => String(t.tileId))
  );

  rootEl.querySelectorAll('#nr-number-grid .nr-num-tile').forEach((btn) => {
    const isSpent = !allowReuse && usedTileIds.has(String(btn.dataset.tileId));
    btn.classList.toggle('is-spent', isSpent);
    btn.disabled = state.locked || state.inLeadIn || isSpent;
  });

  rootEl.querySelectorAll('#nr-op-grid .nr-op-tile, .nr-action-btn').forEach((btn) => {
    btn.disabled = state.locked || state.inLeadIn;
  });

  const leftBtn = rootEl.querySelector('[data-action="nr-left"]');
  const rightBtn = rootEl.querySelector('[data-action="nr-right"]');
  if (leftBtn) leftBtn.disabled = state.locked || state.inLeadIn || state.nrCursor <= 0;
  if (rightBtn) rightBtn.disabled = state.locked || state.inLeadIn || state.nrCursor >= state.nrTokens.length;

  // Sync operator rarity checklist pills
  rootEl.querySelectorAll('#nr-op-checklist .nr-op-chip').forEach((chip) => {
    const op = chip.dataset.op;
    const isActive = preview.activeOps.includes(op);
    const isPadded = !isActive && preview.paddedOps.includes(op);
    chip.classList.toggle('is-active', isActive);
    chip.classList.toggle('is-padded', isPadded);
  });

  // Sync required gold number badge
  if (reqBadge && question.requiredNumber !== undefined && question.requiredNumber !== null) {
    const reqText = escapeHtml(String(question.requiredNumber));
    if (preview.hasRequired && preview.hasValue && !preview.requiredSurvived) {
      reqBadge.classList.remove('is-satisfied');
      reqBadge.classList.add('is-cancelled');
      reqBadge.innerHTML = `⚠ <strong>${reqText}</strong> cancelled out`;
    } else if (preview.hasRequired) {
      reqBadge.classList.add('is-satisfied');
      reqBadge.classList.remove('is-cancelled');
      reqBadge.innerHTML = `✓ Includes <strong>${reqText}</strong>`;
    } else {
      reqBadge.classList.remove('is-satisfied', 'is-cancelled');
      reqBadge.innerHTML = `★ Must include <strong>${reqText}</strong>`;
    }
  }

  if (submitBtn) {
    submitBtn.disabled = state.locked || state.inLeadIn || state.nrTokens.length === 0;
  }

  if (!statusEl) return;
  statusEl.classList.remove('is-error', 'is-warn', 'is-ready');

  if (state.nrTokens.length === 0) {
    statusEl.textContent = '';
    return;
  }

  if (preview.evalError) {
    statusEl.textContent = preview.evalError;
    statusEl.classList.add('is-error');
  } else if (preview.hasValue && preview.equalsTarget && preview.activeOps.length === 0) {
    statusEl.textContent = 'Use at least one operation';
    statusEl.classList.add('is-warn');
  } else if (preview.hasValue && preview.hasRequired && !preview.requiredSurvived) {
    statusEl.textContent = `Gold ${question.requiredNumber} cancelled out`;
    statusEl.classList.add('is-warn');
  } else if (preview.missingRequired && preview.hasValue && preview.equalsTarget) {
    statusEl.textContent = `Include ★ ${question.requiredNumber}`;
    statusEl.classList.add('is-warn');
  } else if (preview.missingRequired) {
    statusEl.textContent = `Include ★ ${question.requiredNumber}`;
    statusEl.classList.add('is-warn');
  } else {
    statusEl.textContent = '';
  }
}

function handleNrMoveCursor(delta) {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  flushNrKeyBuffer();
  state.nrCursor = Math.max(0, Math.min(state.nrTokens.length, state.nrCursor + delta));
  syncNumberRackUI(question);
}

function handleNrNumber(tileId, value) {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  const numVal = Number(value);
  if (!Number.isFinite(numVal)) return;

  const cleanId = tileId !== undefined && tileId !== null ? String(tileId) : null;
  const allowReuse = Boolean(question.allowReuse);
  if (
    !allowReuse &&
    cleanId !== null &&
    state.nrTokens.some((t) => t.type === 'num' && String(t.tileId) === cleanId)
  ) {
    return;
  }

  clearNrKeyBuffer();
  clearRetryFeedbackIfUnlocked();
  clampNrCursor();

  const isGold =
    question.requiredNumber !== undefined &&
    question.requiredNumber !== null &&
    numVal === Number(question.requiredNumber);

  playRackClick({ isGold });
  state.nrTokens.splice(state.nrCursor, 0, { type: 'num', value: numVal, tileId: cleanId });
  state.nrCursor += 1;
  syncNumberRackUI(question);
}

function handleNrOp(op) {
  if (state.locked || state.inLeadIn || !op) return false;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return false;

  flushNrKeyBuffer();
  clampNrCursor();

  if (op === '^') {
    const prev = state.nrCursor > 0 ? state.nrTokens[state.nrCursor - 1] : null;
    const hasValidBase =
      prev && (prev.type === 'num' || (prev.type === 'op' && prev.value === ')'));
    if (!hasValidBase) return false;
  }

  clearRetryFeedbackIfUnlocked();
  playNrOpClick();
  state.nrTokens.splice(state.nrCursor, 0, { type: 'op', value: op });
  state.nrCursor += 1;
  syncNumberRackUI(question);
  return true;
}

function handleNrBackspace() {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  if (state.nrKeyBuffer.length > 0) {
    state.nrKeyBuffer = state.nrKeyBuffer.slice(0, -1);
    if (!state.nrKeyBuffer) clearNrKeyBuffer();
    syncNumberRackUI(question);
    return;
  }

  clampNrCursor();
  if (state.nrCursor <= 0) return;
  clearRetryFeedbackIfUnlocked();
  state.nrTokens.splice(state.nrCursor - 1, 1);
  state.nrCursor -= 1;
  syncNumberRackUI(question);
}

function handleNrDeleteForward() {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  flushNrKeyBuffer();
  clampNrCursor();
  if (state.nrCursor >= state.nrTokens.length) return;
  clearRetryFeedbackIfUnlocked();
  state.nrTokens.splice(state.nrCursor, 1);
  syncNumberRackUI(question);
}

function handleNrClear() {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  clearNrKeyBuffer();
  clearRetryFeedbackIfUnlocked();
  state.nrTokens = [];
  state.nrCursor = 0;
  syncNumberRackUI(question);
}

function handleNrDisplayClick(event) {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question) || !state.nrTokens.length) return;

  flushNrKeyBuffer();

  const tokEl = event.target.closest('[data-nr-idx]');
  if (tokEl) {
    const idx = Number(tokEl.dataset.nrIdx);
    const rect = tokEl.getBoundingClientRect();
    const after = event.clientX >= rect.left + rect.width / 2;
    state.nrCursor = after ? idx + 1 : idx;
  } else {
    const displayEl = document.getElementById('nr-expression-display');
    const tokEls = displayEl ? Array.from(displayEl.querySelectorAll('[data-nr-idx]')) : [];
    if (!tokEls.length) {
      state.nrCursor = state.nrTokens.length;
    } else {
      const firstRect = tokEls[0].getBoundingClientRect();
      state.nrCursor = event.clientX < firstRect.left ? 0 : state.nrTokens.length;
    }
  }

  clampNrCursor();
  syncNumberRackUI(question);
}

function handleNrShuffle() {
  if (state.locked || state.inLeadIn) return;
  const grid = document.getElementById('nr-number-grid');
  if (!grid) return;

  const tiles = Array.from(grid.querySelectorAll('.nr-num-tile'));
  if (tiles.length < 2) return;

  playRackShuffle();

  const originalOrder = tiles.map((el) => el.dataset.tileId);
  let nextTiles = shuffle(tiles);
  for (let attempt = 0; attempt < 8; attempt++) {
    const changed = nextTiles.some((el, i) => el.dataset.tileId !== originalOrder[i]);
    if (changed) break;
    nextTiles = shuffle(tiles);
  }

  nextTiles.forEach((tile) => {
    tile.classList.remove('is-shuffling');
    grid.appendChild(tile);
    void tile.offsetWidth;
    tile.classList.add('is-shuffling');
  });
}

function getAvailableNrNumTiles() {
  return Array.from(rootEl.querySelectorAll('#nr-number-grid .nr-num-tile:not(:disabled)'));
}

function commitNrKeyTile(tile) {
  if (!tile) return;
  triggerTilePressVisual(tile);
  handleNrNumber(tile.dataset.tileId, Number(tile.dataset.value));
}

function flushNrKeyBuffer() {
  if (!state.nrKeyBuffer) return false;
  const buf = state.nrKeyBuffer;
  clearNrKeyBuffer();

  const match = getAvailableNrNumTiles().find((btn) => String(btn.dataset.value) === buf);
  if (match) {
    commitNrKeyTile(match);
    return true;
  }

  const question = state.roundQuestions[state.currentIndex];
  if (isNumberRackQuestion(question)) syncNumberRackUI(question);
  return false;
}

function handleNrDigitKey(digit) {
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question)) return;

  const tryMatchBuffer = (buf) => {
    const avail = getAvailableNrNumTiles();
    const exact = avail.find((btn) => String(btn.dataset.value) === buf) || null;
    const hasLonger = avail.some((btn) => {
      const valStr = String(btn.dataset.value);
      return valStr.startsWith(buf) && valStr.length > buf.length;
    });
    return { exact, hasLonger };
  };

  if (state.nrKeyBufferTimer !== null) {
    clearTimeout(state.nrKeyBufferTimer);
    state.nrKeyBufferTimer = null;
  }

  let nextBuf = state.nrKeyBuffer + digit;
  let { exact, hasLonger } = tryMatchBuffer(nextBuf);

  if (!exact && !hasLonger && state.nrKeyBuffer) {
    // Commit any exact match in the previous buffer, then treat this digit as a fresh start
    flushNrKeyBuffer();
    nextBuf = digit;
    ({ exact, hasLonger } = tryMatchBuffer(nextBuf));
  }

  if (exact && !hasLonger) {
    commitNrKeyTile(exact);
    return;
  }

  if (exact && hasLonger) {
    clearRetryFeedbackIfUnlocked();
    state.nrKeyBuffer = nextBuf;
    syncNumberRackUI(question);
    state.nrKeyBufferTimer = setTimeout(() => {
      flushNrKeyBuffer();
    }, 420);
    return;
  }

  if (!exact && hasLonger) {
    clearRetryFeedbackIfUnlocked();
    state.nrKeyBuffer = nextBuf;
    syncNumberRackUI(question);
    state.nrKeyBufferTimer = setTimeout(() => {
      clearNrKeyBuffer();
      syncNumberRackUI(question);
    }, 900);
    return;
  }

  clearNrKeyBuffer();
  syncNumberRackUI(question);
}

function handleNrGlobalKeydown(event) {
  const question = state.roundQuestions[state.currentIndex];
  if (!isNumberRackQuestion(question) || state.locked || state.inLeadIn) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (event.key === 'Enter') {
    event.preventDefault();
    unlockAudio();
    flushNrKeyBuffer();
    handleSubmission();
    return;
  }

  if (event.key === 'Escape') {
    event.preventDefault();
    handleNrClear();
    return;
  }

  if (event.key === 'Backspace') {
    event.preventDefault();
    handleNrBackspace();
    return;
  }

  if (event.key === 'Delete') {
    event.preventDefault();
    handleNrDeleteForward();
    return;
  }

  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    handleNrMoveCursor(-1);
    return;
  }

  if (event.key === 'ArrowRight') {
    event.preventDefault();
    handleNrMoveCursor(1);
    return;
  }

  if (event.key === 'Home') {
    event.preventDefault();
    handleNrMoveCursor(-state.nrTokens.length);
    return;
  }

  if (event.key === 'End') {
    event.preventDefault();
    handleNrMoveCursor(state.nrTokens.length);
    return;
  }

  if (/^[0-9]$/.test(event.key)) {
    event.preventDefault();
    unlockAudio();
    handleNrDigitKey(event.key);
    return;
  }

  const mappedOp = NR_KEY_TO_OP[event.key];
  if (mappedOp) {
    event.preventDefault();
    unlockAudio();
    const opBtn = Array.from(
      rootEl.querySelectorAll('#nr-op-grid .nr-op-tile:not(:disabled)')
    ).find((btn) => btn.dataset.op === mappedOp);
    if (opBtn && handleNrOp(mappedOp)) {
      triggerTilePressVisual(opBtn);
    }
  }
}

/* =========================================
   5. Screen Transitions
   ========================================= */
/** Records any round whose last question was answered but whose results page was never reached. */
function recordAnsweredRounds() {
  for (const { day, date, round } of Object.values(loadStats().days)) {
    if (!round || round.items.length < round.questionIds.length) continue;
    const history = restoreHistory(round, day);
    recordRunComplete({
      day,
      date,
      score: getTotalScore(history),
      attemptNumber: round.attempt,
      isToday: round.startedAsToday,
      history
    });
  }
}

const getTotalScore = (history) => history.reduce((sum, item) => sum + item.result.points, 0);

function restoreHistory(round, day) {
  return round.items.map((item) => {
    const { label, css } = state.config.rarityMeta[item.rarity];
    const question = state.questionMap.get(item.questionId);
    return {
      ...item,
      question: question ? withDayChallenge(question, day) : { ...item, id: item.questionId },
      result: { rarity: item.rarity, points: item.points, label, css },
      timeTakenSec: item.timeTakenSec ?? undefined
    };
  });
}

function getHomeNote({ day }, stats) {
  const login = getLoginState();
  if (login === 'ended') return 'Your login has ended. Log in again to save your latest scores.';
  if (!IS_PUBLIC_TESTING && login === 'out' && !stats.days[day]) {
    return 'You’re not logged in. If you have an account, log in first so this game counts for the leaderboard.';
  }
  return getFirstScoreWarning(day, 'Today’s game');
}

/** Shows whether someone is logged in. The full username is on the homepage, as it can be too long for here. */
function drawAccountButton() {
  const button = document.getElementById('account-btn');
  const isLoggedIn = getLoginState() === 'in';
  button.classList.toggle('is-logged-in', isLoggedIn);
  button.textContent = isLoggedIn ? 'Logged in' : 'Log in';
}

/** Marks the open page in the tab bar. The bar is hidden while a question is on screen. */
function setView(name) {
  document.body.dataset.view = name;
  drawAccountButton();
  document.querySelectorAll('.tab-bar [data-open]').forEach((tab) => {
    if (tab.dataset.open === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
}

/** Stops anything a round was doing, ready to show another page. */
function leaveRound() {
  recordAnsweredRounds();
  timer.stop();
  cancelLeadIn();
  cancelRevealAnimation();
  resetNumberRack();
  state.questionStartedAt = null;
  state.locked = true;
  state.roundQuestions = [];
  state.currentIndex = 0;
  state.pendingDuplicateKey = null;
  syncVisualViewport();
}

function openPage(name) {
  switch (name) {
    case 'home': return showHome();
    case 'archive': return showArchive();
    case 'leaderboard': return openLeaderboard();
    case 'discoveries': return showDiscoveries();
    case 'stats': return showStats();
    case 'account': return showAccount();
    case 'how-to-play': return showHowToPlay();
    case 'report': return openBugReport();
  }
}

function openLeaderboard(day) {
  leaveRound();
  setView('leaderboard');
  showLeaderboard(rootEl, { days: getLiveDays(), day });
}

function showDiscoveries() {
  leaveRound();
  setView('discoveries');
  drawDiscoveries();
  window.scrollTo({ top: 0 });
}

const getDiscoveryData = () => ({
  stats: loadStats(),
  days: getLiveDays(),
  questionMap: state.questionMap,
  filters: discoveryFilters
});

function drawDiscoveries() {
  rootEl.innerHTML = renderDiscoveries(getDiscoveryData());
  renderMath(rootEl);
  const place = rootEl.querySelector('.discovery-place');
  if (place) showDiscoveryPlace(place);
}

/** Only redraws the list, so the filter being used keeps its place. */
function updateDiscoveries(changes) {
  discoveryFilters = { ...discoveryFilters, ...changes };
  const results = document.getElementById('discovery-results');
  results.innerHTML = renderDiscoveryResults(getDiscoveryData());
  renderMath(results);
}

function openBugReport() {
  leaveRound();
  setView('report');
  showBugReport(rootEl);
  window.scrollTo({ top: 0 });
}

function showHowToPlay() {
  leaveRound();
  setView('how-to-play');
  rootEl.innerHTML = renderHowToPlay(state.questions, state.config.rarityMeta);
  window.scrollTo({ top: 0 });
}

function showHome() {
  // The cards turn over when the page opens, but not when it is only being updated
  const isUpdate = document.body.dataset.view === 'home';
  leaveRound();
  setView('home');
  const liveDays = getLiveDays();
  const todayDay = liveDays[liveDays.length - 1];
  const stats = loadStats();
  rootEl.innerHTML = renderHome({
    stats,
    todayDay,
    isAnimated: !isUpdate,
    isMergeOffered: isMergeOffered(state.config.season),
    note: getHomeNote(todayDay, stats),
    username: getLoginState() === 'in' ? stats.playerName : '',
    testCount: canUseTestMode() ? state.questions.length : 0,
    isTotalsOn: areTotalsOn()
  });
}

// The day chosen on Previous Days, so it's still there after playing it
let archiveDay = null;

/** Moves to another day or month without losing keyboard focus. */
function updateArchive(day, focusOn) {
  if (day === null) return;
  archiveDay = day;
  drawArchive();
  rootEl.querySelector(`${focusOn}:not(:disabled)`)?.focus({ preventScroll: true });
}

const getPreviousDays = () => getLiveDays().slice(0, -1);

function showArchive() {
  leaveRound();
  setView('archive');
  drawArchive();
}

function drawArchive() {
  const liveDays = getLiveDays();
  const todayDay = liveDays[liveDays.length - 1];
  const stats = loadStats();
  const guest = isAccountOpen() ? getMergeableGuest(state.config.season) : null;
  const maxRoundScore =
    (todayDay?.questions.length || 5) * (state.config.rarityMeta.mathillion?.points || 100);

  rootEl.innerHTML = renderArchive({
    stats,
    previousDays: getPreviousDays(),
    selectedDay: archiveDay,
    today: todayDay?.date,
    maxRoundScore,
    getNote: ({ day }) => getFirstScoreWarning(day, `Day ${day}`),
    canAddGuestDay: ({ day }) => Boolean(guest?.days[day]?.completed && !stats.days[day]?.completed)
  });
}

function refreshStatsView() {
  const todayDay = getTodayDay();
  const maxRoundScore =
    (todayDay?.questions.length || 5) *
    (state.config.rarityMeta.mathillion?.points || 100);

  const summary = getStatsSummary(loadStats(), {
    latestDayNumber: todayDay?.day ?? null,
    maxRoundScore,
    questions: state.questions
  });

  backupCode = null;
  const latest = (backupRequest = createBackupCode(loadStats()));
  latest.then(
    (code) => {
      if (latest === backupRequest) backupCode = code;
    },
    () => {}
  );

  renderStats(rootEl, summary, statsUiState, {
    onBackup: handleBackup,
    onBack: () => {
      statsUiState.confirmReset = false;
      showHome();
    },
    onPlayToday: todayDay
      ? () => {
          startDay(todayDay.day);
        }
      : null,
    onChangeScope: (nextScope) => {
      if (statsUiState.scope === nextScope) return;
      statsUiState.scope = nextScope;
      refreshStatsView();
    },
    onChangeGroupBy: (nextGroup) => {
      if (statsUiState.groupBy === nextGroup) return;
      statsUiState.groupBy = nextGroup;
      refreshStatsView();
    },
    onToggleShowAllDays: () => {
      statsUiState.showAllDays = !statsUiState.showAllDays;
      refreshStatsView();
    },
    onRerollName: () => {
      rerollPlayerName();
      refreshStatsView();
    },
    onRequestReset: () => {
      statsUiState.confirmReset = true;
      refreshStatsView();
    },
    onCancelReset: () => {
      statsUiState.confirmReset = false;
      refreshStatsView();
    },
    onConfirmReset: () => {
      resetLocalStats();
      statsUiState.confirmReset = false;
      statsUiState.showAllDays = false;
      refreshStatsView();
    }
  });
}

const describeStats = (stats) => ({
  name: stats.playerName,
  days: Object.values(stats.days).filter((d) => d.completed).length,
  bestStreak: getStreaks(stats).best
});

function setBackupView(view) {
  statsUiState.backup = view;
  refreshStatsView();
  if (view.code) document.getElementById('backup-code')?.select();
  if (view.mode === 'import') document.getElementById('backup-input')?.focus();
}

async function checkBackup(draft) {
  try {
    const { stats, savedAt } = await readBackupCode(draft, state.config.season);
    setBackupView({
      mode: 'confirm',
      stats,
      pending: { ...describeStats(stats), savedAt },
      current: describeStats(loadStats())
    });
  } catch (err) {
    setBackupView({ mode: 'import', draft, error: err.message });
  }
}

async function handleBackup(action, file) {
  switch (action) {
    case 'copy': {
      const code = backupCode ?? (await createBackupCode(loadStats()));
      try {
        await navigator.clipboard.writeText(code);
        setBackupView({ message: 'Copied. Paste it somewhere safe, such as your notes.' });
      } catch {
        // Copying is blocked in some browsers, so show the code to copy by hand
        setBackupView({ code });
      }
      break;
    }
    case 'download': {
      const code = backupCode ?? (await createBackupCode(loadStats()));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
      link.download = `obsurd-backup-${getTodayKey()}.txt`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      setBackupView({ message: 'Backup file created. Keep it somewhere safe.' });
      break;
    }
    case 'import':
      setBackupView({ mode: 'import' });
      break;
    case 'check':
      await checkBackup(document.getElementById('backup-input')?.value ?? '');
      break;
    case 'file':
      if (file) await checkBackup(await file.text());
      break;
    case 'confirm':
      replaceStats(statsUiState.backup.stats);
      setBackupView({ message: 'Your backup has been restored.' });
      break;
    case 'cancel':
      setBackupView({});
      break;
  }
}

function showStats() {
  leaveRound();
  setView('stats');
  statsUiState.confirmReset = false;
  statsUiState.backup = {};
  refreshStatsView();
  window.scrollTo({ top: 0 });
}

function showAccount(page) {
  const isFromStats = Boolean(rootEl.querySelector('.stats-identity-card'));
  leaveRound();
  setView('account');
  showAccountView(rootEl, {
    page,
    season: state.config.season,
    onUpdate: redrawStats,
    onDraw: drawAccountButton,
    onBack: () => {
      // Logging in or out may have switched to stats from before a launch reset
      applySeason(state.config.season);
      if (isFromStats) showStats();
      else showHome();
    }
  });
}

/** Sends finished rounds and picks up anything played on another device. */
async function syncAccount({ reload = false } = {}) {
  if (!isAccountOpen()) return;
  await sync({ season: state.config.season, reload });
  drawAccountButton();
  redrawStats();
}

/** Only redraws a page that shows stats and isn't being used for anything else. */
function redrawStats() {
  if (rootEl.querySelector('.today-card')) showHome();
  else if (rootEl.querySelector('.stats-identity-card')) refreshStatsView();
  else if (rootEl.querySelector('.discoveries-page')) drawDiscoveries();
}

/** Shows what's coming up before the first go at a day. Replays and unfinished games go straight in. */
function openDay(dayNumber) {
  const record = loadStats().days[dayNumber];
  const dayEntry = state.days.find(({ day }) => day === dayNumber);
  if (!dayEntry || record?.completed || record?.round) {
    startDay(dayNumber);
    return;
  }
  leaveRound();
  setView('preview');
  rootEl.innerHTML = renderDayPreview({
    dayEntry,
    questions: dayEntry.questions.map((id) => state.questionMap.get(id)).filter(Boolean),
    isToday: getTodayDay()?.day === dayNumber
  });
  window.scrollTo({ top: 0 });
}

function startDay(dayNumber) {
  unlockAudio();
  cancelLeadIn();
  cancelRevealAnimation();
  const dayEntry = state.days.find((d) => d.day === dayNumber);
  if (!dayEntry) return;

  const resolvedQuestions = dayEntry.questions
    .map((id) => state.questionMap.get(id))
    .filter(Boolean);

  if (!resolvedQuestions.length) return;

  const savedRound = loadStats().days[dayEntry.day]?.round;
  if (savedRound && !savedRound.questionIds.every((id) => state.questionMap.has(id))) {
    discardRound(dayEntry.day);
  }

  const isToday = getTodayDay()?.day === dayEntry.day;
  const { attemptNumber, round } = recordRunStart({
    day: dayEntry.day,
    date: dayEntry.date,
    questionIds: resolvedQuestions.map((q) => q.id),
    isToday
  });

  state.isTestMode = false;
  state.isRoundSaved = Boolean(round);
  state.startedAsToday = round ? round.startedAsToday : isToday;
  state.activeDay = dayEntry;
  state.currentAttempt = attemptNumber;
  // Everyone's first go has the same challenge. Each replay gets a random one.
  state.roundQuestions = round
    ? round.questionIds.map((id) => useDayChallenge(state.questionMap.get(id), dayEntry.day))
    : resolvedQuestions.map(pickRandomChallenge);
  state.history = round ? restoreHistory(round, dayEntry.day) : [];
  state.currentIndex = state.history.length;

  if (state.currentIndex >= state.roundQuestions.length) {
    finishRound();
    return;
  }
  showQuestion(round?.current);
}

// Only the owner needs this, so nobody else downloads it
let testMode = null;

async function openLookup({ id = null, onBack = null } = {}) {
  if (!canUseTestMode()) return;
  leaveRound();
  setView('lookup');
  rootEl.innerHTML = renderLoading();
  try {
    testMode ??= await import('./testMode.js');
  } catch {
    rootEl.innerHTML = renderError('Couldn’t load this page. Check your connection and try again.');
    return;
  }
  // They may have gone to another page while it loaded
  if (document.body.dataset.view !== 'lookup') return;
  const { questions, questionMap, days } = state;
  testMode.showLookup(rootEl, {
    data: { questions, questionMap, days, rarityMeta: state.config.rarityMeta },
    onPlay: startTest,
    renderMath,
    id,
    onBack
  });
  window.scrollTo({ top: 0 });
}

function openTotals() {
  leaveRound();
  setView('totals');
  showTotals(rootEl, { questionMap: state.questionMap, typeNames: QUESTION_TYPE_LABELS, rarityMeta: state.config.rarityMeta });
  window.scrollTo({ top: 0 });
}

function startTest(questions, { isTimerOff }) {
  unlockAudio();
  cancelLeadIn();
  cancelRevealAnimation();
  if (!questions.length || !canUseTestMode()) return;

  state.isTestMode = true;
  state.isTimerOff = isTimerOff;
  state.isRoundSaved = false;
  state.activeDay = {
    day: 0,
    date: getTodayKey(),
    questions: questions.map((q) => q.id)
  };
  state.currentAttempt = 1;
  state.roundQuestions = questions.map(pickRandomChallenge);
  state.currentIndex = 0;
  state.history = [];

  showQuestion();
  window.scrollTo({ top: 0 });
}

function mountTestBar() {
  if (!state.isTestMode) return;
  testMode.mountTestBar(rootEl, {
    questions: state.roundQuestions,
    index: state.currentIndex,
    onJump(index) {
      timer.stop();
      state.currentIndex = index;
      showQuestion();
    },
    onNote() {
      if (state.locked) return;
      // Counts as a tap, so the answer box takes focus now and not after the note has it
      finishLeadIn({ byUserGesture: true });
      timer.stop();
      showTimerOff();
    }
  });
}

/** Test Mode can be played without the timer. */
function showTimerOff() {
  for (const id of ['timer-pill', 'floating-timer-pill']) {
    const pillEl = document.getElementById(id);
    if (!pillEl) continue;
    pillEl.textContent = '⏱ Off';
    pillEl.classList.remove('is-urgent');
  }
  const fillEl = document.getElementById('timer-fill');
  if (fillEl) fillEl.style.width = '0%';
}

function getBestFoundTier(question) {
  if (!question || isGridQuestion(question)) return null;
  const record = loadStats().foundAnswers?.[question.id];
  if (!record) return null;

  for (let i = ESCALATOR_ORDER.length - 1; i >= 0; i--) {
    const rarity = ESCALATOR_ORDER[i];
    const entries = record[rarity];
    if (Array.isArray(entries) && entries.some(Boolean)) {
      const label = state.config?.rarityMeta?.[rarity]?.label || TIER_LABELS[rarity];
      return { rarity, label };
    }
  }

  return null;
}

/** `saved` is set when returning to a question that was already open. */
function showQuestion(saved = null) {
  cancelLeadIn();
  cancelRevealAnimation();
  state.questionStartedAt = null;
  const question = state.roundQuestions[state.currentIndex];
  state.locked = false;
  state.lastTry = null;
  state.pendingDuplicateKey = null;
  state.selectedTileIndex = null;
  state.sweepTiles = new Set();
  state.gaps = createGaps(question);
  resetCalculator();
  resetNumberRack();
  state.currentTiles =
    restoreGridTiles(question, saved?.tiles) ??
    (question.type === 'visual_grid_hunt'
      ? dealVisualGrid(question)
      : question.type === 'grid_hunt'
        ? dealTextGrid(question)
        : isSweepQuestion(question)
          ? dealSweep(question)
          : []);

  setView('play');
  rootEl.innerHTML = renderQuestion({
    dayNumber: state.activeDay.day,
    question,
    index: state.currentIndex,
    total: state.roundQuestions.length,
    tiles: state.currentTiles,
    isTestMode: state.isTestMode,
    bestTier: getBestFoundTier(question),
    rarityMeta: state.config.rarityMeta
  });
  mountTestBar();
  renderMath(rootEl);

  startLeadIn(question);
  if (state.isTestMode && state.isTimerOff) {
    finishLeadIn();
  } else if (saved) {
    // The clock kept running while the player was away
    finishLeadIn({ elapsedMs: Math.max(0, Date.now() - saved.startsAt) });
  } else {
    saveOpenQuestion(Date.now() + getLeadInSeconds(question) * 1000);
  }
}

/* =========================================
   5b. Duplicate-Answer Check Helpers
   ========================================= */
function getDefaultSubmitLabel(question) {
  if (!question) return 'Submit Answer';
  if (isNumberRackQuestion(question) || isGapsQuestion(question) || question.type === 'dynamic_eval') {
    return 'Lock in answer';
  }
  return 'Submit Answer';
}

function clearPendingDuplicate(question = state.roundQuestions[state.currentIndex]) {
  if (!state.pendingDuplicateKey) return;
  state.pendingDuplicateKey = null;

  const submitBtn = document.getElementById('submit-btn');
  if (submitBtn) {
    submitBtn.classList.remove('is-confirm-duplicate');
    submitBtn.textContent = getDefaultSubmitLabel(question);
  }

  const feedbackSlot = document.getElementById('feedback-slot');
  if (feedbackSlot && feedbackSlot.querySelector('.duplicate-box')) {
    feedbackSlot.innerHTML = '';
  }
}

function getMathillionBankEntries(question) {
  const container = question?.answers || question?.tiers || question?.pool;
  if (!container) return [];
  if (Array.isArray(container)) {
    return container.filter((item) => item && item.rarity === 'mathillion');
  }
  return Array.isArray(container.mathillion) ? container.mathillion : [];
}

function getBankEntryKeys(entry) {
  if (typeof entry === 'string' || typeof entry === 'number') {
    const key = normalizeFoundKey(entry);
    return key ? [key] : [];
  }
  if (!entry || typeof entry !== 'object') return [];

  const rawValues = [
    entry.display,
    entry.canonical,
    entry.answer,
    entry.value,
    entry.word,
    entry.text,
    entry.label,
    entry.id,
    ...(Array.isArray(entry.aliases) ? entry.aliases : []),
    ...(Array.isArray(entry.accepted) ? entry.accepted : [])
  ];

  return [...new Set(rawValues.map(normalizeFoundKey).filter(Boolean))];
}

function hasFoundAllMathillions(question, stats) {
  if (!question) return false;
  if (question.type === 'dynamic_eval' || question.type === 'number_rack') {
    return false;
  }

  const foundList = Array.isArray(stats?.foundAnswers?.[question.id]?.mathillion)
    ? stats.foundAnswers[question.id].mathillion
    : [];
  if (!foundList.length) return false;

  const foundKeys = new Set(foundList.map(normalizeFoundKey).filter(Boolean));
  const bankEntries = getMathillionBankEntries(question);
  if (!bankEntries.length) return false;

  return bankEntries.every((entry) => {
    const entryKeys = getBankEntryKeys(entry);
    return entryKeys.length > 0 && entryKeys.some((k) => foundKeys.has(k));
  });
}

function checkDuplicateAnswer(question, result, answerDisplay) {
  const stats = loadStats();
  const foundList = Array.isArray(stats?.foundAnswers?.[question.id]?.[result.rarity])
    ? stats.foundAnswers[question.id][result.rarity]
    : [];
  if (!foundList.length) {
    return { isDuplicate: false, key: '' };
  }

  const foundKeys = new Set(foundList.map(normalizeFoundKey).filter(Boolean));
  const candidates = [result.matchedDisplay, answerDisplay]
    .map(normalizeFoundKey)
    .filter(Boolean);

  const matchedKey = candidates.find((k) => foundKeys.has(k));
  if (!matchedKey) {
    return { isDuplicate: false, key: '' };
  }

  if (result.rarity === 'mathillion' && hasFoundAllMathillions(question, stats)) {
    return { isDuplicate: false, key: '' };
  }

  return { isDuplicate: true, key: `${result.rarity}:${matchedKey}` };
}

/* =========================================
   6. Answer Handling, Single-Tile Grid Reveal & Buzzer Submit
   ========================================= */
function selectGridTile(tileIndex) {
  if (state.locked || state.inLeadIn) return;
  state.selectedTileIndex = tileIndex;

  rootEl.querySelectorAll('.grid-tile').forEach((btn, idx) => {
    btn.classList.toggle('is-selected', idx === tileIndex);
  });

  const submitBtn = document.getElementById('submit-btn');
  if (submitBtn) {
    submitBtn.disabled = false;
  }
}

function toggleSweepTile(index) {
  if (state.locked || state.inLeadIn) return;
  const { sweepTiles } = state;
  const isFull = !sweepTiles.has(index) && sweepTiles.size === SWEEP_SIZE;
  if (!isFull && !sweepTiles.delete(index)) sweepTiles.add(index);
  updateSweep(sweepTiles, state.config.rarityMeta, { isFull });
}

function selectGap(index) {
  if (state.locked || state.inLeadIn) return;
  state.gaps.selected = index;
  updateGaps(state.roundQuestions[state.currentIndex], state.gaps);
}

function handleGapKey(key) {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  clearPendingDuplicate(question);
  pressGapKey(state.gaps, key);
  updateGaps(question, state.gaps);
}

function handleGapsKeydown(event) {
  if (!isGapsQuestion(state.roundQuestions[state.currentIndex]) || state.locked || state.inLeadIn) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName)) return;

  const hasPoint = Boolean(document.querySelector('#gap-pad [data-key="."]'));
  if (/^\d$/.test(event.key) || (event.key === '.' && hasPoint)) {
    handleGapKey(event.key);
  } else if (event.key === 'Backspace') {
    event.preventDefault();
    handleGapKey('delete');
  } else if (event.key === 'Enter' && !event.target.closest('button:not(.gap, .key-btn)')) {
    // Enter on any other button, such as Skip, presses that button
    event.preventDefault();
    handleSubmission();
  }
}

function startSweepReveal(question, answer, result, timedOut) {
  // The button keeps its space while it's hidden, so nothing moves when it appears
  const feedbackSlot = document.getElementById('feedback-slot');
  feedbackSlot.classList.add('is-waiting');
  feedbackSlot.innerHTML = renderNextButton(state.currentIndex === state.roundQuestions.length - 1);

  state.sweepReveal = revealSweep({
    selected: state.sweepTiles,
    wrong: countSweep(question, answer).wrong,
    result,
    timedOut,
    rarityMeta: state.config.rarityMeta,
    sounds: {
      step: playGameShowStep,
      tension: playGameShowTension,
      land: playGameShowLand,
      miss: playGameShowMiss
    },
    onDone: () => feedbackSlot.classList.remove('is-waiting')
  });
  rootEl.querySelector('.q-prompt').scrollIntoView({ block: 'start' });
}

function revealSelectedGridTile(selectedIndex) {
  const tileEls = rootEl.querySelectorAll('.grid-tile');
  tileEls.forEach((btn, idx) => {
    btn.disabled = true;
    if (idx === selectedIndex) {
      const tile = state.currentTiles[idx];
      if (!tile) return;
      btn.classList.add('is-selected', `reveal-${tile.rarity}`);
    } else {
      btn.classList.remove('is-selected');
      btn.classList.add('is-unpicked');
    }
  });
}

function lockStandardInputs() {
  const inputEl = document.getElementById('answer-input');
  const submitBtn = document.getElementById('submit-btn');
  if (inputEl) inputEl.disabled = true;
  if (submitBtn) submitBtn.disabled = true;
  rootEl.querySelectorAll('.key-btn, .rack-tile, .rack-action-btn, .nr-tile, .nr-action-btn').forEach((btn) => {
    btn.disabled = true;
  });
}

function clearInputsForRetry(question) {
  if (isNumberRackQuestion(question) || isGapsQuestion(question)) {
    // Keep what the player built, so they can tweak it
    return;
  }
  if (isMathKeypadQuestion(question)) {
    resetCalculator();
    updateEquationDisplay();
    return;
  }
  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    inputEl.value = '';
    if (isLetterRackQuestion(question)) {
      syncLetterRackUI(question);
    } else {
      inputEl.focus({ preventScroll: true });
    }
  }
}

function handleSubmission({ timedOut = false } = {}) {
  if (state.locked || state.inLeadIn) return;
  if (!timedOut) unlockAudio();

  const question = state.roundQuestions[state.currentIndex];
  const usesMathPad = isMathKeypadQuestion(question);
  const usesNumberRack = isNumberRackQuestion(question);
  let rawInput = null;
  let answerDisplay = '';
  // The answer as text, which is what the server scores
  let answer = '';

  if (isGridQuestion(question)) {
    if (!timedOut && state.selectedTileIndex === null) return;
    const pickedTile =
      state.selectedTileIndex !== null ? state.currentTiles[state.selectedTileIndex] : null;
    rawInput = pickedTile;
    answer = pickedTile ? getTileKey(pickedTile) : '';
    answerDisplay = !pickedTile
      ? ''
      : question.type === 'visual_grid_hunt'
        ? (pickedTile.id || renderVisualTileSummary(pickedTile))
        : (pickedTile.html || pickedTile.label || pickedTile.ariaLabel || 'Selected tile');
  } else if (isSweepQuestion(question)) {
    if (!timedOut && !state.sweepTiles.size) return;
    const keys = [...state.sweepTiles].map((index) => getTileKey(state.currentTiles[index]));
    answer = rawInput = keys.length ? JSON.stringify(keys) : '';
  } else if (isGapsQuestion(question)) {
    if (!timedOut && !isGapsFull(state.gaps)) return;
    answer = rawInput = answerDisplay = isGapsFull(state.gaps) ? state.gaps.values.join(',') : '';
  } else if (usesNumberRack) {
    flushNrKeyBuffer();
    if (!timedOut && state.nrTokens.length === 0) return;
    rawInput = [...state.nrTokens];
    answerDisplay = formatNumberRackTokens(rawInput);
    answer = answerDisplay;
  } else if (usesMathPad) {
    const expr = serializeCalcList(state.calcRoot, false).trim();
    if (!timedOut && !expr) return;
    rawInput = expr;
    answer = expr;
    answerDisplay = serializeCalcList(state.calcRoot, true).trim();
  } else {
    const inputEl = document.getElementById('answer-input');
    const val = (inputEl?.value ?? '').trim();
    if (!timedOut && !val) {
      if (!isLetterRackQuestion(question)) {
        inputEl?.focus({ preventScroll: true });
      }
      return;
    }
    rawInput = val;
    answerDisplay = val;
    answer = val;
  }

  const result = scoreAnswer(question, rawInput, state.config.rarityMeta);
  const feedbackSlot = document.getElementById('feedback-slot');
  const spellcheckSlot = document.getElementById('spellcheck-slot');
  const gapsHint = document.getElementById('gaps-hint');

  // Tiles are final once they're locked in. Other answers can be tried again
  const isTiles = isGridQuestion(question) || isSweepQuestion(question);
  if (!timedOut && !isTiles && result.points === 0) {
    const hint = result.ambiguous ? 'Be more specific.' : result.suggestion ? `Did you mean ${result.suggestion}?` : result.feedback;
    state.lastTry = { answer, answerDisplay, submittedText: gapsHint ? '' : answerDisplay, result: { feedback: hint } };
    clearPendingDuplicate(question);
    clearInputsForRetry(question);

    if (result.ambiguous) {
      if (feedbackSlot) feedbackSlot.innerHTML = '';
      if (spellcheckSlot) {
        spellcheckSlot.innerHTML = renderAmbiguousPrompt('Be more specific');
      }
    } else if (result.suggestion) {
      if (feedbackSlot) feedbackSlot.innerHTML = '';
      if (spellcheckSlot) {
        spellcheckSlot.innerHTML = renderSpellcheckSuggestion(result.suggestion);
      }
    } else {
      if (spellcheckSlot) spellcheckSlot.innerHTML = '';
      // Fill the Gaps shows this above its keypad, next to the numbers that need changing
      const slot = gapsHint ?? feedbackSlot;
      if (slot) {
        slot.innerHTML = renderRetryPrompt({
          submittedText: gapsHint ? '' : answerDisplay,
          result
        });
        renderMath(slot);
      }
    }
    return;
  }

  if (!timedOut && !isTiles && result.points > 0 && result.rarity !== 'miss') {
    if (gapsHint) gapsHint.innerHTML = '';
    const dupCheck = checkDuplicateAnswer(question, result, answerDisplay);
    if (dupCheck.isDuplicate && state.pendingDuplicateKey !== dupCheck.key) {
      state.pendingDuplicateKey = dupCheck.key;
      if (spellcheckSlot) spellcheckSlot.innerHTML = '';
      if (feedbackSlot) {
        feedbackSlot.innerHTML = renderDuplicatePrompt({
          submittedText: answerDisplay,
          question
        });
        renderMath(feedbackSlot);
        requestAnimationFrame(() => {
          feedbackSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      const submitBtn = document.getElementById('submit-btn');
      if (submitBtn) {
        submitBtn.textContent = 'Submit Anyway';
        submitBtn.classList.add('is-confirm-duplicate');
      }
      return;
    }
  }

  // The message is kept if it's still showing when time runs out
  const isStillShowing = Boolean(
    spellcheckSlot?.innerHTML.trim() || (gapsHint ?? feedbackSlot)?.querySelector('.feedback-box:not(.duplicate-box)')
  );
  const lastTry = timedOut && result.points === 0 && isStillShowing ? state.lastTry : null;
  // The summary explains whatever was typed when time ran out, or the last wrong answer if that was nothing
  const triedAnswer = answer || (state.lastTry?.answer ?? '');
  const triedDisplay = answer ? answerDisplay : (state.lastTry?.answerDisplay ?? '');
  state.lastTry = null;
  clearPendingDuplicate(question);

  const rawTimeLimit = Number(question.timeLimit);
  const elapsedSec =
    state.questionStartedAt !== null
      ? (performance.now() - state.questionStartedAt) / 1000
      : null;
  const timeTakenSec = timedOut
    ? (Number.isFinite(rawTimeLimit) && rawTimeLimit > 0
      ? Number(rawTimeLimit.toFixed(1))
      : elapsedSec !== null
        ? Number(Math.max(0, elapsedSec).toFixed(1))
        : undefined)
    : elapsedSec !== null
      ? Number(
        Math.min(
          Number.isFinite(rawTimeLimit) && rawTimeLimit > 0 ? rawTimeLimit : Infinity,
          Math.max(0, elapsedSec)
        ).toFixed(1)
      )
      : undefined;
  state.questionStartedAt = null;

  state.locked = true;
  cancelLeadIn();
  clearNrKeyBuffer();
  timer.stop();
  syncVisualViewport();

  const skipRow = document.getElementById('skip-row');
  if (skipRow) skipRow.style.display = 'none';

  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  if (isGridQuestion(question)) {
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    revealSelectedGridTile(state.selectedTileIndex);
  } else if (!isSweepQuestion(question)) {
    if (usesMathPad) {
      const displayEl = document.getElementById('math-display');
      if (displayEl && state.calcRoot.length > 0) {
        displayEl.innerHTML = renderStaticCalcHtml(state.calcRoot);
      }
    } else if (usesNumberRack) {
      syncNumberRackUI(question);
    } else if (isLetterRackQuestion(question)) {
      syncLetterRackUI(question);
    } else if (isGapsQuestion(question)) {
      updateGaps(question, state.gaps, true);
      gapsHint.innerHTML = '';
      document.getElementById('gap-pad').hidden = true;
    }
    lockStandardInputs();
  }

  const acceptedAtBuzzer = timedOut && result.points > 0;
  // Running out of time in Clean Sweep locks in the tapped tiles, so it still counts as an answer
  const finalTimedOut =
    timedOut && !acceptedAtBuzzer && !(isSweepQuestion(question) && state.sweepTiles.size);

  const isVisualGrid = question.type === 'visual_grid_hunt';
  const savedDisplay = isVisualGrid
    ? (result.matchedId || answerDisplay)
    : (result.matchedDisplay || answerDisplay);
  const discoveryDisplay = isVisualGrid
    ? (result.matchedDisplay || (rawInput ? renderVisualTileSummary(rawInput) : ''))
    : savedDisplay;

  let isNewDiscovery = false;
  if (
    !state.isTestMode &&
    result.points > 0 &&
    result.rarity !== 'miss' &&
    (result.matchedId || discoveryDisplay)
  ) {
    const discovery = recordFoundAnswer({
      questionId: question.id,
      rarity: result.rarity,
      answerDisplay: discoveryDisplay,
      answerId: isVisualGrid || isSweepQuestion(question) ? result.matchedId : null
    });
    isNewDiscovery = discovery.isNewDiscovery;
  }

  state.history.push({
    question,
    answer,
    answerDisplay: savedDisplay || answerDisplay,
    result,
    timedOut: finalTimedOut,
    skipped: false,
    ...(finalTimedOut && { triedAnswer, triedDisplay }),
    isNewDiscovery,
    timeTakenSec
  });
  if (state.isRoundSaved) saveRoundAnswer(state.activeDay.day, state.history.at(-1));

  if (isSweepQuestion(question)) {
    startSweepReveal(question, answer, result, timedOut);
    return;
  }

  if (!feedbackSlot) return;
  feedbackSlot.innerHTML = renderFeedback({
    question,
    result,
    isLast: state.currentIndex === state.roundQuestions.length - 1,
    timedOut: finalTimedOut,
    autoSubmitted: acceptedAtBuzzer,
    lastTry
  });
  renderMath(feedbackSlot);

  const rulesMet = isChecklistQuestion(question) ? getRulesMet(question, answer) : null;
  if (rulesMet) {
    requestAnimationFrame(() => scrollToChecklistReveal(feedbackSlot));
    startChecklistReveal({ result, autoSubmitted: acceptedAtBuzzer, rulesMet });
    return;
  }

  startEscalatorReveal({
    result,
    autoSubmitted: acceptedAtBuzzer
  });

  requestAnimationFrame(() => {
    feedbackSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}

/** Keeps the rules and the ladder on screen together, with the question too if there's room. */
function scrollToChecklistReveal(feedbackSlot) {
  const promptEl = rootEl.querySelector('.q-prompt');
  const height = feedbackSlot.getBoundingClientRect().bottom - promptEl.getBoundingClientRect().top;
  const topEl = height <= window.innerHeight ? promptEl : document.getElementById('rules');
  topEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function handleSkipQuestion() {
  if (state.locked) return;
  unlockAudio();

  state.locked = true;
  state.pendingDuplicateKey = null;
  state.questionStartedAt = null;
  cancelLeadIn();
  clearNrKeyBuffer();
  timer.stop();
  syncVisualViewport();

  const question = state.roundQuestions[state.currentIndex];
  const baseMiss = scoreAnswer(question, '', state.config.rarityMeta);
  const result = {
    ...baseMiss,
    points: 0,
    feedback: 'Question skipped.'
  };

  state.history.push({
    question,
    answerDisplay: '',
    result,
    timedOut: false,
    skipped: true,
    triedAnswer: state.lastTry?.answer ?? '',
    triedDisplay: state.lastTry?.answerDisplay ?? '',
    isNewDiscovery: false,
    timeTakenSec: undefined
  });
  if (state.isRoundSaved) saveRoundAnswer(state.activeDay.day, state.history.at(-1));
  state.lastTry = null;

  advanceRound();
}

function applySpellingSuggestion(suggestion) {
  if (state.locked || state.inLeadIn) return;
  const question = state.roundQuestions[state.currentIndex];
  clearPendingDuplicate(question);
  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    inputEl.value = suggestion;
    if (isLetterRackQuestion(question)) {
      syncLetterRackUI(question);
    } else {
      inputEl.focus({ preventScroll: true });
      inputEl.setSelectionRange(suggestion.length, suggestion.length);
    }
  }
  const spellcheckSlot = document.getElementById('spellcheck-slot');
  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  const feedbackSlot = document.getElementById('feedback-slot');
  if (feedbackSlot) feedbackSlot.innerHTML = '';
}

function dismissHint() {
  if (state.locked || state.inLeadIn) return;
  const spellcheckSlot = document.getElementById('spellcheck-slot');
  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  const inputEl = document.getElementById('answer-input');
  if (
    inputEl &&
    !isLetterRackQuestion(state.roundQuestions[state.currentIndex]) &&
    !isNumberRackQuestion(state.roundQuestions[state.currentIndex])
  ) {
    inputEl.focus({ preventScroll: true });
  }
}

function advanceRound() {
  cancelLeadIn();
  cancelRevealAnimation();
  clearNrKeyBuffer();
  state.questionStartedAt = null;

  if (state.currentIndex + 1 < state.roundQuestions.length) {
    state.currentIndex += 1;
    showQuestion();
    return;
  }
  finishRound();
}

function finishRound() {
  const totalScore = getTotalScore(state.history);
  setView('summary');

  if (state.isTestMode) {
    const stats = loadStats();
    rootEl.innerHTML = renderSummary({
      dayEntry: state.activeDay,
      isToday: false,
      isTestMode: true,
      history: state.history,
      totalScore,
      dayRecord: null,
      isNewBest: false,
      foundAnswers: stats.foundAnswers || {},
      rarityMeta: state.config.rarityMeta
    });
    renderMath(rootEl);
    return;
  }

  const isToday = state.startedAsToday;

  const previousBest = getBestItems(loadStats().days[state.activeDay.day] ?? {});
  const { stats, dayRecord, isNewBest } = recordRunComplete({
    day: state.activeDay.day,
    date: state.activeDay.date,
    score: totalScore,
    attemptNumber: state.currentAttempt,
    isToday,
    history: state.history
  });

  rootEl.innerHTML = renderSummary({
    dayEntry: state.activeDay,
    isToday,
    isTestMode: false,
    history: state.history,
    totalScore,
    dayRecord,
    isNewBest,
    foundAnswers: stats.foundAnswers || {},
    rarityMeta: state.config.rarityMeta
  });
  renderMath(rootEl);
  state.shareText = buildShareText({
    day: state.activeDay.day,
    score: totalScore,
    maxScore: state.history.length * state.config.rarityMeta.mathillion.points,
    rarities: state.history.map(({ result }) => result.rarity),
    isReplay: state.currentAttempt > 1
  });
  // The owner's own games would skew them
  if (!canUseTestMode()) {
    sendTotals({
      season: state.config.season,
      day: state.activeDay.day,
      tryNumber: dayRecord.completedRuns,
      previousBest,
      history: state.history
    });
  }
  showPlace(document.getElementById('place-slot'), { day: state.activeDay.day, record: dayRecord });
}

async function shareResult() {
  const text = state.shareText;
  const outcome = await shareText(text);
  const slot = document.getElementById('share-slot');
  if (!slot) return;
  if (outcome === 'copied') {
    slot.textContent = 'Copied. Paste it into a message.';
  } else if (outcome === 'blocked') {
    slot.innerHTML = `<label for="share-text">Copy this to share it:</label><textarea id="share-text" class="stats-backup-input" rows="3" readonly>${escapeHtml(text)}</textarea>`;
  } else {
    slot.textContent = '';
  }
}

/* =========================================
   7. Root Event Delegation & Bootstrap
   ========================================= */
rootEl.addEventListener('click', (event) => {
  if (event.target.closest('#nr-expression-display')) {
    handleNrDisplayClick(event);
    return;
  }

  const target = event.target.closest('[data-action]');
  if (!target) return;

  unlockAudio();
  const action = target.dataset.action;

  switch (action) {
    case 'reload':
      init();
      break;
    case 'open-account':
      showAccount();
      break;
    case 'show-guide':
      rootEl.querySelectorAll('[data-action="show-guide"]').forEach((button) =>
        button.setAttribute('aria-pressed', String(button === target)));
      document.getElementById('guide-detail').innerHTML = renderGuide(state.questions, target.dataset.type);
      break;
    case 'more-discoveries':
      updateDiscoveries({ limit: discoveryFilters.limit + DEFAULT_DISCOVERY_FILTERS.limit });
      break;
    case 'clear-discovery-filters':
      discoveryFilters = { ...DEFAULT_DISCOVERY_FILTERS, sort: discoveryFilters.sort };
      drawDiscoveries();
      break;
    case 'show-collection':
      showDiscoveries();
      break;
    case 'show-discovery-board':
      showDiscoveryBoard(rootEl);
      break;
    case 'share-result':
      shareResult();
      break;
    case 'open-leaderboard':
      openLeaderboard(Number(target.dataset.day));
      break;
    case 'offer-merge':
      showAccount('merge');
      break;
    case 'archive-day':
      updateArchive(Number(target.dataset.day), `[data-action="archive-day"][data-day="${target.dataset.day}"]`);
      break;
    case 'archive-month':
      updateArchive(
        getMonthJump(getPreviousDays(), Number(rootEl.querySelector('.cal-detail [data-day]').dataset.day), Number(target.dataset.step)),
        `[data-action="archive-month"][data-step="${target.dataset.step}"]`
      );
      break;
    case 'play-day':
      openDay(Number(target.dataset.day));
      break;
    case 'start-day':
      startDay(Number(target.dataset.day));
      break;
    case 'show-lookup':
      openLookup();
      break;
    case 'look-up':
      openLookup({ id: target.dataset.id, onBack: openTotals });
      break;
    case 'replay-test':
      startTest(state.activeDay.questions.map((id) => state.questionMap.get(id)), { isTimerOff: state.isTimerOff });
      break;
    case 'show-totals':
      openTotals();
      break;
    case 'switch-totals':
      setTotals(target.dataset.on === 'true');
      showHome();
      rootEl.querySelector('[data-action="switch-totals"]').focus({ preventScroll: true });
      break;
    case 'go-home':
      showHome();
      break;
    case 'toggle-challenge': {
      const isOpen = target.getAttribute('aria-expanded') === 'true';
      target.setAttribute('aria-expanded', String(!isOpen));
      target.textContent = isOpen ? 'Try the Obsurd Challenge' : 'Hide the Obsurd Challenge';
      document.getElementById('challenge-text').hidden = isOpen;
      break;
    }
    case 'skip-leadin':
      finishLeadIn({ byUserGesture: true });
      break;
    case 'select-tile':
      selectGridTile(Number(target.dataset.index));
      break;
    case 'toggle-tile':
      toggleSweepTile(Number(target.dataset.index));
      break;
    case 'select-gap':
      selectGap(Number(target.dataset.index));
      break;
    case 'gap-key':
      handleGapKey(target.dataset.key);
      break;
    case 'key-press':
      handleKeypadPress(target.dataset.key);
      break;
    case 'rack-letter':
      handleRackLetter(target.dataset.letter);
      break;
    case 'rack-backspace':
      handleRackBackspace();
      break;
    case 'rack-shuffle':
      handleRackShuffle();
      break;
    case 'rack-clear':
      handleRackClear();
      break;
    case 'nr-num':
      handleNrNumber(target.dataset.tileId, target.dataset.value);
      break;
    case 'nr-op':
      handleNrOp(target.dataset.op);
      break;
    case 'nr-left':
      handleNrMoveCursor(-1);
      break;
    case 'nr-right':
      handleNrMoveCursor(1);
      break;
    case 'nr-backspace':
      handleNrBackspace();
      break;
    case 'nr-shuffle':
      handleNrShuffle();
      break;
    case 'nr-clear':
      handleNrClear();
      break;
    case 'apply-suggestion':
      applySpellingSuggestion(target.dataset.suggestion);
      break;
    case 'dismiss-hint':
      dismissHint();
      break;
    case 'submit-answer':
      handleSubmission();
      break;
    case 'skip-question':
      handleSkipQuestion();
      break;
    case 'skip-reveal':
      state.sweepReveal?.skip();
      if (state.revealContext) {
        finalizeReveal(state.revealContext);
      }
      break;
    case 'next-question':
      advanceRound();
      break;
  }
});

rootEl.addEventListener('change', (event) => {
  const filter = event.target.dataset.discoveryFilter;
  if (filter) updateDiscoveries({ [filter]: event.target.value, limit: DEFAULT_DISCOVERY_FILTERS.limit });
});

rootEl.addEventListener('input', (event) => {
  if (event.target.id === 'answer-input') {
    const question = state.roundQuestions[state.currentIndex];
    clearPendingDuplicate(question);
    if (isLetterRackQuestion(question)) {
      syncLetterRackUI(question);
    }
  }
});

rootEl.addEventListener('keydown', (event) => {
  if (
    event.target.id === 'answer-input' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.length === 1 &&
    !state.locked &&
    !state.inLeadIn
  ) {
    const question = state.roundQuestions[state.currentIndex];
    if (isLetterRackQuestion(question)) {
      flashRackTile(event.key);
    }
  }

  if (event.key !== 'Enter' && event.key !== ' ') return;

  const leadInTarget = event.target.closest('[data-action="skip-leadin"]');
  if (leadInTarget && state.inLeadIn) {
    event.preventDefault();
    finishLeadIn({ byUserGesture: true });
    return;
  }

  const target = event.target.closest('[data-action="skip-reveal"]');
  if (target && state.revealContext) {
    event.preventDefault();
    finalizeReveal(state.revealContext);
  }
});

window.addEventListener('keydown', handleNrGlobalKeydown);
window.addEventListener('keydown', handleGapsKeydown);

rootEl.addEventListener('submit', (event) => {
  if (event.target.id === 'answer-form') {
    event.preventDefault();
    handleSubmission();
  }
});

const clearBusyPage = () =>
  document.querySelectorAll('[data-open][aria-busy]').forEach((el) => el.removeAttribute('aria-busy'));

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-open]');
  // Until the game has loaded, the tap is remembered by the script in index.html
  if (!target || !state.questionMap.size) return;
  clearBusyPage();
  openPage(target.dataset.open);
});

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncVisualViewport);
  window.visualViewport.addEventListener('scroll', syncVisualViewport);
}
window.addEventListener('online', () => {
  if (state.config) syncAccount();
});
window.addEventListener('scroll', syncVisualViewport, { passive: true });
window.addEventListener('resize', fitGridTiles);
// The maths fonts can arrive after the tiles were measured, which changes their widths
document.fonts?.addEventListener?.('loadingdone', fitGridTiles);

async function init() {
  mountSoundToggle();
  mountThemeToggle();
  syncVisualViewport();
  setView('loading');
  rootEl.innerHTML = renderLoading();

  try {
    // 'no-cache' checks for a new version every time, but only downloads files that have changed
    const configRes = await fetch('data/config.json', { cache: 'no-cache' });
    if (!configRes.ok) throw new Error('Could not load data/config.json');
    state.config = await configRes.json();
    // Leaves the loading screen up while the page reloads
    if (await updateOldCode(state.config.build)) return;

    const daysPath = state.config.days || 'data/days.json';
    const [daysRes, ...bankResponses] = await Promise.all([
      fetch(daysPath, { cache: 'no-cache' }),
      ...state.config.banks.map(async (path) => {
        const res = await fetch(path, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`Could not load ${path}`);
        return res.json();
      })
    ]);

    if (!daysRes.ok) throw new Error(`Could not load ${daysPath}`);
    const rawDays = await daysRes.json();
    state.days = Array.isArray(rawDays) ? rawDays : Array.isArray(rawDays?.days) ? rawDays.days : [];

    const rawQuestions = bankResponses.flatMap((bank) =>
      Array.isArray(bank) ? bank : Array.isArray(bank?.questions) ? bank.questions : []
    );

    state.questions = rawQuestions.map((q) => ({
      ...q,
      timeLimit: q.timeLimit === 20 ? 30 : q.timeLimit
    }));

    if (!state.questions.length) {
      throw new Error('No questions found in data banks.');
    }
    if (!state.days.length) {
      throw new Error(`No daily challenges found in ${daysPath}.`);
    }

    state.questionMap = new Map(state.questions.map((q) => [q.id, q]));
    applySeason(state.config.season);
    cleanupLegacyFoundAnswers(state.questions, renderVisualTileSummary);
    updateFoundAnswers(state.questions, state.config.rarityMeta);
    showHome();
    // Opens a page that was tapped while the game was loading, or that was open before a refresh
    const refreshedPage = takeRefreshedPage();
    openPage(document.querySelector('[data-open][aria-busy]')?.dataset.open ?? refreshedPage);
    syncAccount({ reload: true });
  } catch (err) {
    rootEl.innerHTML = renderError(err.message || 'Unexpected error loading game data.');
  }
  clearBusyPage();
}

startLogo();
startRefresh({ onNewDay: showHome });
init();
