/**
 * Math-illion Main Application Controller
 * Loads question banks, manages round state, and delegates root UI events.
 */

import { createTimer, updateTimerUI } from './timer.js';
import {
  scoreAnswer,
  getTodayKey,
  loadStats,
  recordRoundResult
} from './scoring.js';
import {
  shuffle,
  renderLoading,
  renderError,
  renderHome,
  renderQuestion,
  renderSpellcheckSuggestion,
  renderRetryPrompt,
  renderFeedback,
  renderSummary
} from './renderers.js';

const ROUND_LENGTH = 5;
const rootEl = document.getElementById('app');
const timer = createTimer({ urgentAt: 10, tickMs: 100 });

const state = {
  config: null,
  questions: [],
  mode: 'daily',
  roundQuestions: [],
  currentIndex: 0,
  currentTiles: [],
  equationBuffer: '',
  locked: false,
  history: []
};

/* =========================================
   1. Deterministic Daily & Varied Round Picker
   ========================================= */
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr) {
  let a = hashString(seedStr);
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickBalancedRound(questions, shuffleFn) {
  const byType = new Map();
  for (const q of questions) {
    if (!byType.has(q.type)) byType.set(q.type, []);
    byType.get(q.type).push(q);
  }

  const types = shuffleFn([...byType.keys()]);
  const selected = [];

  for (const type of types) {
    if (selected.length >= ROUND_LENGTH) break;
    const pool = shuffleFn(byType.get(type));
    selected.push(pool[0]);
  }

  if (selected.length < ROUND_LENGTH) {
    const usedIds = new Set(selected.map((q) => q.id));
    const extras = shuffleFn(questions.filter((q) => !usedIds.has(q.id)));
    selected.push(...extras.slice(0, ROUND_LENGTH - selected.length));
  }

  return shuffleFn(selected);
}

/* =========================================
   2. Screen Transitions
   ========================================= */
function showHome() {
  timer.stop();
  const stats = loadStats();
  const playedToday = stats.lastPlayedDate === getTodayKey();
  rootEl.innerHTML = renderHome({
    stats,
    totalQuestions: state.questions.length,
    playedToday
  });
}

function startRound(mode) {
  state.mode = mode;
  state.currentIndex = 0;
  state.history = [];

  if (mode === 'daily') {
    const rng = createSeededRng(`mathillion_${getTodayKey()}`);
    state.roundQuestions = pickBalancedRound(state.questions, (arr) => seededShuffle(arr, rng));
  } else {
    state.roundQuestions = pickBalancedRound(state.questions, shuffle);
  }

  showQuestion();
}

function showQuestion() {
  const question = state.roundQuestions[state.currentIndex];
  state.locked = false;
  state.equationBuffer = '';
  state.currentTiles = question.type === 'grid_hunt' ? shuffle(question.tiles || []) : [];

  rootEl.innerHTML = renderQuestion({
    question,
    index: state.currentIndex,
    total: state.roundQuestions.length,
    tiles: state.currentTiles
  });

  const pillEl = document.getElementById('timer-pill');
  const fillEl = document.getElementById('timer-fill');

  timer.start(question.timeLimit, {
    onTick(tickState) {
      updateTimerUI(pillEl, fillEl, tickState);
    },
    onExpire() {
      handleSubmission({ timedOut: true });
    }
  });

  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    requestAnimationFrame(() => inputEl.focus());
  }
}

/* =========================================
   3. Answer Handling, Retries & Buzzer Submit
   ========================================= */
function stripHtml(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || '';
}

function revealGridTiles(selectedIndex) {
  const tileEls = rootEl.querySelectorAll('.grid-tile');
  tileEls.forEach((btn, idx) => {
    btn.disabled = true;
    const tile = state.currentTiles[idx];
    if (!tile) return;
    if (idx === selectedIndex) {
      btn.classList.add('is-selected');
    }
    const cssTier = tile.rarity === 'mathillion' ? 'mythic' : tile.rarity;
    btn.classList.add(`reveal-${cssTier}`);
  });
}

function lockStandardInputs() {
  const inputEl = document.getElementById('answer-input');
  const submitBtn = document.getElementById('submit-btn');
  if (inputEl) inputEl.disabled = true;
  if (submitBtn) submitBtn.disabled = true;
  rootEl.querySelectorAll('.key-btn').forEach((btn) => {
    btn.disabled = true;
  });
}

function clearInputsForRetry(question) {
  if (question.type === 'dynamic_eval') {
    state.equationBuffer = '';
    updateEquationDisplay();
    return;
  }
  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    inputEl.value = '';
    inputEl.focus();
  }
}

function handleSubmission({ timedOut = false, tileIndex = null } = {}) {
  if (state.locked) return;

  const question = state.roundQuestions[state.currentIndex];
  let rawInput = null;
  let answerDisplay = '';

  if (question.type === 'grid_hunt') {
    if (!timedOut && tileIndex === null) return;
    const pickedTile = tileIndex !== null ? state.currentTiles[tileIndex] : null;
    rawInput = pickedTile;
    answerDisplay = pickedTile ? stripHtml(pickedTile.html) : '';
  } else if (question.type === 'dynamic_eval') {
    const expr = state.equationBuffer.trim();
    if (!timedOut && !expr) return;
    rawInput = expr;
    answerDisplay = expr;
  } else {
    const inputEl = document.getElementById('answer-input');
    const val = (inputEl?.value ?? '').trim();
    if (!timedOut && !val) {
      inputEl?.focus();
      return;
    }
    rawInput = val;
    answerDisplay = val;
  }

  const result = scoreAnswer(question, rawInput, state.config.rarityMeta);
  const feedbackSlot = document.getElementById('feedback-slot');
  const spellcheckSlot = document.getElementById('spellcheck-slot');

  // If timer is still running and non-grid answer is invalid, wipe input & prompt retry or spelling fix
  if (!timedOut && question.type !== 'grid_hunt' && result.points === 0) {
    clearInputsForRetry(question);

    if (result.suggestion) {
      if (feedbackSlot) feedbackSlot.innerHTML = '';
      if (spellcheckSlot) {
        spellcheckSlot.innerHTML = renderSpellcheckSuggestion(result.suggestion);
      }
    } else {
      if (spellcheckSlot) spellcheckSlot.innerHTML = '';
      if (feedbackSlot) {
        feedbackSlot.innerHTML = renderRetryPrompt({
          submittedText: answerDisplay,
          result
        });
      }
    }
    return;
  }

  // Otherwise lock the question (valid answer, grid tap, or timer expired)
  state.locked = true;
  timer.stop();

  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  if (question.type === 'grid_hunt') {
    revealGridTiles(tileIndex);
  } else {
    lockStandardInputs();
  }

  // Buzzer auto-submit: if timer ran out while a valid answer was sitting in the box, accept it!
  const acceptedAtBuzzer = timedOut && result.points > 0;
  const finalTimedOut = timedOut && !acceptedAtBuzzer;

  state.history.push({
    question,
    answerDisplay,
    result,
    timedOut: finalTimedOut
  });

  if (feedbackSlot) {
    feedbackSlot.innerHTML = renderFeedback({
      question,
      result,
      isLast: state.currentIndex === state.roundQuestions.length - 1,
      timedOut: finalTimedOut,
      autoSubmitted: acceptedAtBuzzer
    });
  }
}

function applySpellingSuggestion(suggestion) {
  if (state.locked) return;
  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    inputEl.value = suggestion;
    inputEl.focus();
    inputEl.setSelectionRange(suggestion.length, suggestion.length);
  }
  const spellcheckSlot = document.getElementById('spellcheck-slot');
  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  const feedbackSlot = document.getElementById('feedback-slot');
  if (feedbackSlot) feedbackSlot.innerHTML = '';
}

function updateEquationDisplay() {
  const displayEl = document.getElementById('math-display');
  if (!displayEl) return;

  if (!state.equationBuffer) {
    displayEl.textContent = 'Tap keys to build equation…';
    displayEl.classList.add('is-empty');
  } else {
    displayEl.textContent = state.equationBuffer;
    displayEl.classList.remove('is-empty');
  }
}

function handleKeypadPress(key) {
  if (state.locked) return;

  if (key === 'C') {
    state.equationBuffer = '';
  } else if (key === '⌫') {
    if (state.equationBuffer.endsWith('√(')) {
      state.equationBuffer = state.equationBuffer.slice(0, -2);
    } else {
      state.equationBuffer = state.equationBuffer.slice(0, -1);
    }
  } else if (key === '√') {
    state.equationBuffer += '√(';
  } else {
    state.equationBuffer += key;
  }

  updateEquationDisplay();
}

function advanceRound() {
  if (state.currentIndex + 1 < state.roundQuestions.length) {
    state.currentIndex += 1;
    showQuestion();
    return;
  }

  const totalScore = state.history.reduce((sum, item) => sum + item.result.points, 0);
  const hitMathillion = state.history.some((item) => item.result.rarity === 'mathillion');
  const stats = recordRoundResult({ score: totalScore, hitMathillion });

  rootEl.innerHTML = renderSummary({
    history: state.history,
    totalScore,
    stats,
    rarityMeta: state.config.rarityMeta,
    mode: state.mode
  });
}

/* =========================================
   4. Root Event Delegation & Bootstrap
   ========================================= */
rootEl.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;

  switch (action) {
    case 'reload':
      init();
      break;
    case 'start-daily':
      startRound('daily');
      break;
    case 'start-practice':
      startRound('practice');
      break;
    case 'go-home':
      showHome();
      break;
    case 'select-tile':
      handleSubmission({ tileIndex: Number(target.dataset.index) });
      break;
    case 'key-press':
      handleKeypadPress(target.dataset.key);
      break;
    case 'apply-suggestion':
      applySpellingSuggestion(target.dataset.suggestion);
      break;
    case 'submit-answer':
      handleSubmission();
      break;
    case 'next-question':
      advanceRound();
      break;
  }
});

rootEl.addEventListener('submit', (event) => {
  if (event.target.id === 'answer-form') {
    event.preventDefault();
    handleSubmission();
  }
});

async function init() {
  rootEl.innerHTML = renderLoading();

  try {
    const configRes = await fetch('data/config.json');
    if (!configRes.ok) throw new Error('Could not load data/config.json');
    state.config = await configRes.json();

    const bankResponses = await Promise.all(
      state.config.banks.map(async (path) => {
        const res = await fetch(path);
        if (!res.ok) throw new Error(`Could not load ${path}`);
        return res.json();
      })
    );

    state.questions = bankResponses.flat();
    if (!state.questions.length) {
      throw new Error('No questions found in data banks.');
    }

    showHome();
  } catch (err) {
    rootEl.innerHTML = renderError(err.message || 'Unexpected error loading game data.');
  }
}

init();