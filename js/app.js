/**
 * Math-illion Main Application Controller
 * Loads question banks, manages round state, natural-display math keypad & Grid Hunt lock-in.
 */

import { createTimer, updateTimerUI } from './timer.js';
import {
  scoreAnswer,
  getTodayKey,
  loadStats,
  recordRoundResult
} from './scoring.js';
import {
  escapeHtml,
  shuffle,
  isMathKeypadQuestion,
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
  selectedTileIndex: null,
  calcRoot: [],
  calcCursor: null,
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
   2. Natural-Display Math Keypad Engine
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
  if (state.locked) return;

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
    let start = index;
    while (start > 0) {
      const tok = list[start - 1];
      if (tok.type === 'tok' && ['+', '−', '×', '÷', '=', '('].includes(tok.val)) break;
      start -= 1;
    }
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

function isSimpleAtom(str) {
  return /^[0-9a-zA-Z.]+$/.test(str);
}

function serializeCalcList(list, forDisplay = false) {
  return list
    .map((node) => {
      if (node.type === 'tok') return node.val;
      if (node.type === 'frac') {
        const n = serializeCalcList(node.num, forDisplay);
        const d = serializeCalcList(node.den, forDisplay);
        if (isSimpleAtom(n) && isSimpleAtom(d)) {
          return `${n}/${d}`;
        }
        return forDisplay ? `(${n})/(${d})` : `((${n})/(${d}))`;
      }
      if (node.type === 'pow') {
        const b = serializeCalcList(node.body, forDisplay);
        return isSimpleAtom(b) ? `^${b}` : `^(${b})`;
      }
      if (node.type === 'sqrt') {
        return `√(${serializeCalcList(node.body, forDisplay)})`;
      }
      if (node.type === 'cbrt') {
        return `∛(${serializeCalcList(node.body, forDisplay)})`;
      }
      if (node.type === 'abs') {
        return `abs(${serializeCalcList(node.body, forDisplay)})`;
      }
      return '';
    })
    .join('');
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
    displayEl.textContent = displayEl.dataset.emptyLabel || 'Enter your answer…';
    displayEl.classList.add('is-empty');
  } else {
    displayEl.innerHTML = renderCalcListHtml(state.calcRoot);
    displayEl.classList.remove('is-empty');
  }
}

/* =========================================
   3. Screen Transitions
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
  state.selectedTileIndex = null;
  resetCalculator();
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
   4. Answer Handling, Grid Highlight & Buzzer Submit
   ========================================= */
function selectGridTile(tileIndex) {
  if (state.locked) return;
  state.selectedTileIndex = tileIndex;

  rootEl.querySelectorAll('.grid-tile').forEach((btn, idx) => {
    btn.classList.toggle('is-selected', idx === tileIndex);
  });

  const submitBtn = document.getElementById('submit-btn');
  if (submitBtn) {
    submitBtn.disabled = false;
  }
}

function revealGridTiles(selectedIndex) {
  const tileEls = rootEl.querySelectorAll('.grid-tile');
  tileEls.forEach((btn, idx) => {
    btn.disabled = true;
    const tile = state.currentTiles[idx];
    if (!tile) return;
    btn.classList.toggle('is-selected', idx === selectedIndex);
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
  if (isMathKeypadQuestion(question)) {
    resetCalculator();
    updateEquationDisplay();
    return;
  }
  const inputEl = document.getElementById('answer-input');
  if (inputEl) {
    inputEl.value = '';
    inputEl.focus();
  }
}

function handleSubmission({ timedOut = false } = {}) {
  if (state.locked) return;

  const question = state.roundQuestions[state.currentIndex];
  const usesMathPad = isMathKeypadQuestion(question);
  let rawInput = null;
  let answerDisplay = '';

  if (question.type === 'grid_hunt') {
    if (!timedOut && state.selectedTileIndex === null) return;
    const pickedTile =
      state.selectedTileIndex !== null ? state.currentTiles[state.selectedTileIndex] : null;
    rawInput = pickedTile;
    answerDisplay = pickedTile ? pickedTile.html : '';
  } else if (usesMathPad) {
    const expr = serializeCalcList(state.calcRoot, false).trim();
    if (!timedOut && !expr) return;
    rawInput = expr;
    answerDisplay = serializeCalcList(state.calcRoot, true).trim();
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

  // Otherwise lock the question (valid answer, locked-in grid tap, or timer expired)
  state.locked = true;
  timer.stop();

  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  if (question.type === 'grid_hunt') {
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    revealGridTiles(state.selectedTileIndex);
  } else {
    if (usesMathPad) {
      const displayEl = document.getElementById('math-display');
      if (displayEl && state.calcRoot.length > 0) {
        displayEl.innerHTML = renderStaticCalcHtml(state.calcRoot);
      }
    }
    lockStandardInputs();
  }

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
   5. Root Event Delegation & Bootstrap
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
      selectGridTile(Number(target.dataset.index));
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

const homeBtn = document.getElementById('home-btn');
if (homeBtn) {
  homeBtn.addEventListener('click', () => {
    if (state.questions.length) {
      showHome();
    }
  });
}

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

    state.questions = bankResponses.flat().map((q) => ({
      ...q,
      timeLimit: q.timeLimit === 20 ? 30 : q.timeLimit
    }));
    if (!state.questions.length) {
      throw new Error('No questions found in data banks.');
    }

    showHome();
  } catch (err) {
    rootEl.innerHTML = renderError(err.message || 'Unexpected error loading game data.');
  }
}

init();