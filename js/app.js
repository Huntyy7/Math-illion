/**
 * Math-illion Main Application Controller
 * Manages daily schedule, archive page, 16-of-37 Grid Hunt deals, single-tile reveal & math keypad.
 */

import { createTimer, updateTimerUI } from './timer.js';
import {
  scoreAnswer,
  getTodayKey,
  loadStats,
  getDisplayStreak,
  recordRunStart,
  recordRunComplete
} from './scoring.js';
import {
  escapeHtml,
  shuffle,
  isMathKeypadQuestion,
  renderLoading,
  renderError,
  renderHome,
  renderArchive,
  renderQuestion,
  renderSpellcheckSuggestion,
  renderRetryPrompt,
  renderFeedback,
  renderSummary
} from './renderers.js';

const GRID_DEAL_QUOTA = {
  common: 2,
  uncommon: 2,
  rare: 2,
  epic: 2,
  mathillion: 1,
  miss: 7
};

const rootEl = document.getElementById('app');
const timer = createTimer({ urgentAt: 10, tickMs: 100 });

const state = {
  config: null,
  questions: [],
  questionMap: new Map(),
  days: [],
  activeDay: null,
  currentAttempt: 0,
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
   1. Daily Schedule & 16-of-37 Grid Dealer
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

function dealGridHuntTiles(question) {
  const pool = question.tiles || [];
  const byRarity = {
    common: [],
    uncommon: [],
    rare: [],
    epic: [],
    mathillion: [],
    miss: []
  };

  for (const tile of pool) {
    if (byRarity[tile.rarity]) {
      byRarity[tile.rarity].push(tile);
    }
  }

  const dealt = [];
  const used = new Set();

  for (const [rarity, count] of Object.entries(GRID_DEAL_QUOTA)) {
    const picked = shuffle(byRarity[rarity]).slice(0, count);
    for (const tile of picked) {
      dealt.push(tile);
      used.add(tile);
    }
  }

  if (dealt.length < 16) {
    const leftovers = shuffle(pool.filter((t) => !used.has(t)));
    dealt.push(...leftovers.slice(0, 16 - dealt.length));
  }

  return shuffle(dealt);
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
  const liveDays = getLiveDays();
  const todayDay = liveDays[liveDays.length - 1];
  const previousDaysCount = Math.max(0, liveDays.length - 1);
  const stats = loadStats();
  const streak = getDisplayStreak(stats, todayDay.day);

  rootEl.innerHTML = renderHome({
    stats,
    streak,
    todayDay,
    previousDaysCount
  });
}

function showArchive() {
  timer.stop();
  const liveDays = getLiveDays();
  const todayDay = liveDays[liveDays.length - 1];
  const previousDays = liveDays.slice(0, -1).reverse();
  const stats = loadStats();
  const maxRoundScore =
    (todayDay?.questions.length || 5) * (state.config.rarityMeta.mathillion?.points || 100);

  rootEl.innerHTML = renderArchive({
    stats,
    previousDays,
    maxRoundScore
  });
}

function startDay(dayNumber) {
  const dayEntry = state.days.find((d) => d.day === dayNumber);
  if (!dayEntry) return;

  const resolvedQuestions = dayEntry.questions
    .map((id) => state.questionMap.get(id))
    .filter(Boolean);

  if (!resolvedQuestions.length) return;

  const { attemptNumber } = recordRunStart({
    day: dayEntry.day,
    date: dayEntry.date
  });

  state.activeDay = dayEntry;
  state.currentAttempt = attemptNumber;
  state.roundQuestions = resolvedQuestions;
  state.currentIndex = 0;
  state.history = [];

  showQuestion();
}

function showQuestion() {
  const question = state.roundQuestions[state.currentIndex];
  state.locked = false;
  state.selectedTileIndex = null;
  resetCalculator();
  state.currentTiles = question.type === 'grid_hunt' ? dealGridHuntTiles(question) : [];

  rootEl.innerHTML = renderQuestion({
    dayNumber: state.activeDay.day,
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
   4. Answer Handling, Single-Tile Grid Reveal & Buzzer Submit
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

  state.locked = true;
  timer.stop();

  if (spellcheckSlot) spellcheckSlot.innerHTML = '';

  if (question.type === 'grid_hunt') {
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    revealSelectedGridTile(state.selectedTileIndex);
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
  const mathillionsInRound = state.history.filter((item) => item.result.rarity === 'mathillion').length;
  const todayDay = getTodayDay();
  const isToday = Boolean(todayDay && state.activeDay.day === todayDay.day);

  const { dayRecord, isNewBest } = recordRunComplete({
    day: state.activeDay.day,
    date: state.activeDay.date,
    score: totalScore,
    mathillionsInRound,
    attemptNumber: state.currentAttempt,
    isToday
  });

  rootEl.innerHTML = renderSummary({
    dayEntry: state.activeDay,
    isToday,
    history: state.history,
    totalScore,
    dayRecord,
    isNewBest,
    rarityMeta: state.config.rarityMeta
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
    case 'open-archive':
      showArchive();
      break;
    case 'play-day':
      startDay(Number(target.dataset.day));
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
    if (state.days.length) {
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

    const daysPath = state.config.days || 'data/days.json';
    const [daysRes, ...bankResponses] = await Promise.all([
      fetch(daysPath),
      ...state.config.banks.map(async (path) => {
        const res = await fetch(path);
        if (!res.ok) throw new Error(`Could not load ${path}`);
        return res.json();
      })
    ]);

    if (!daysRes.ok) throw new Error(`Could not load ${daysPath}`);
    state.days = await daysRes.json();

    state.questions = bankResponses.flat().map((q) => ({
      ...q,
      timeLimit: q.timeLimit === 20 ? 30 : q.timeLimit
    }));

    if (!state.questions.length) {
      throw new Error('No questions found in data banks.');
    }
    if (!state.days.length) {
      throw new Error('No daily challenges found in data/days.json.');
    }

    state.questionMap = new Map(state.questions.map((q) => [q.id, q]));
    showHome();
  } catch (err) {
    rootEl.innerHTML = renderError(err.message || 'Unexpected error loading game data.');
  }
}

init();