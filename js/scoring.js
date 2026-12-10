/**
 * Math-illion Scoring, Spell-Check, Equation Evaluator, Per-Day Stats & Discovery Tracker
 */

const STATS_KEY = 'mathillion_stats_v2';
const TIER_ORDER = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

/* =========================================
   1. Input Normalisation & Spell-Checking
   ========================================= */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`".]/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeInput(raw, inputMode) {
  const str = String(raw ?? '').trim();
  if (inputMode === 'fraction' || inputMode === 'math' || inputMode === 'exponent') {
    return str
      .replace(/\s+/g, '')
      .replace(/÷/g, '/')
      .replace(/×/g, '*')
      .replace(/[−–—]/g, '-')
      .replace(/\(([0-9a-zA-Z]+)\)/g, '$1');
  }
  if (inputMode === 'numeric') {
    const cleaned = str
      .replace(/,/g, '')
      .replace(/°|degrees?|deg/gi, '')
      .replace(/^\+/, '')
      .trim();
    return /^\d+$/.test(cleaned) ? String(Number(cleaned)) : normalizeText(str);
  }
  return normalizeText(str);
}

function normalizeFoundKey(value) {
  return normalizeText(value)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, '');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function getMaxEditDistance(len) {
  if (len < 4) return 0;
  if (len <= 6) return 1;
  if (len <= 11) return 2;
  return 3;
}

function findSpellingSuggestion(question, normInput) {
  if (question.inputMode !== 'text' || normInput.length < 4) return null;

  const candidates = [];
  for (const tierKey of TIER_ORDER) {
    for (const ans of question.tiers?.[tierKey] || []) {
      candidates.push({ display: ans, norm: normalizeText(ans) });
    }
  }
  if (question.aliases) {
    for (const alias of Object.keys(question.aliases)) {
      const display = alias.charAt(0).toUpperCase() + alias.slice(1);
      candidates.push({ display, norm: normalizeText(alias) });
    }
  }

  let best = null;
  let bestDist = Infinity;

  for (const cand of candidates) {
    if (!cand.norm || cand.norm.length < 4) continue;
    const maxDist = getMaxEditDistance(Math.max(normInput.length, cand.norm.length));
    if (Math.abs(normInput.length - cand.norm.length) > maxDist) continue;

    const dist = levenshtein(normInput, cand.norm);
    if (dist > 0 && dist <= maxDist && dist < bestDist) {
      bestDist = dist;
      best = cand.display;
    }
  }

  return best;
}

/* =========================================
   2. Rule-Based Epic Evaluators
   ========================================= */
function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false;
  }
  return true;
}

const NO_E_THOUSANDS = new Set([0, 2, 4, 6]);
const NO_E_REMAINDERS = new Set([
  0, 2, 4, 6,
  30, 32, 34, 36,
  40, 42, 44, 46,
  50, 52, 54, 56,
  60, 62, 64, 66
]);

const NAMED_EVEN_POLYGONS_GTE_14 = new Set([
  'tetradecagon', 'tetrakaidecagon', 'hexadecagon', 'hexakaidecagon',
  'octadecagon', 'octakaidecagon', 'icosagon', 'triacontagon',
  'pentacontagon', 'hectogon', 'hecatontagon', 'chiliagon',
  'myriagon', 'megagon'
]);

function checkEpicRule(ruleName, normValue) {
  const num = /^\d+$/.test(normValue) ? Number(normValue) : NaN;

  switch (ruleName) {
    case 'prime_lt_500':
      return Number.isInteger(num) && num >= 2 && num < 500 && isPrime(num);

    case 'square_lt_2000':
      return Number.isInteger(num) && num >= 1 && num < 2000 && Number.isInteger(Math.sqrt(num));

    case 'triangular_lt_10000':
      return Number.isInteger(num) && num >= 1 && num < 10000 && Number.isInteger(Math.sqrt(8 * num + 1));

    case 'no_letter_e_lt_10000':
      return (
        Number.isInteger(num) &&
        num >= 1 &&
        num < 10000 &&
        NO_E_THOUSANDS.has(Math.floor(num / 1000)) &&
        NO_E_REMAINDERS.has(num % 1000)
      );

    case 'regular_even_polygon_gte_14': {
      const m = normValue.match(/^regular (\d+)\s*(?:gon|sided polygon)$/);
      if (m) {
        const sides = Number(m[1]);
        return sides >= 14 && sides % 2 === 0;
      }
      const named = normValue.match(/^regular ([a-z]+)$/);
      return Boolean(named && NAMED_EVEN_POLYGONS_GTE_14.has(named[1]));
    }

    default:
      return false;
  }
}

/* =========================================
   3. Safe Scientific Math Parser & Q008 Grader
   ========================================= */
function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 20) return NaN;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

const FUNC_NAMES = new Set(['sin', 'cos', 'tan', 'sqrt', 'cbrt', 'log', 'ln', 'abs']);

function tokenizeMath(expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) numStr += expr[i++];
      const val = Number(numStr);
      if (Number.isNaN(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (ch === '√') {
      tokens.push({ type: 'func', value: 'sqrt' });
      i++;
      continue;
    }

    if (ch === '∛') {
      tokens.push({ type: 'func', value: 'cbrt' });
      i++;
      continue;
    }

    if (ch === 'π') {
      tokens.push({ type: 'num', value: Math.PI });
      i++;
      continue;
    }

    if (/[a-z]/.test(ch)) {
      let word = '';
      while (i < expr.length && /[a-z]/.test(expr[i])) word += expr[i++];
      if (word === 'x') {
        tokens.push({ type: 'var', value: 'x' });
      } else if (word === 'pi') {
        tokens.push({ type: 'num', value: Math.PI });
      } else if (word === 'e') {
        tokens.push({ type: 'num', value: Math.E });
      } else if (FUNC_NAMES.has(word)) {
        tokens.push({ type: 'func', value: word });
      } else {
        return null;
      }
      continue;
    }

    if ('+-*/^!()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    return null;
  }

  const expanded = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const cur = tokens[idx];
    const prev = expanded[expanded.length - 1];
    if (prev) {
      const prevEndsVal =
        prev.type === 'num' ||
        prev.type === 'var' ||
        (prev.type === 'op' && (prev.value === ')' || prev.value === '!'));
      const curStartsVal =
        cur.type === 'var' ||
        cur.type === 'func' ||
        (cur.type === 'op' && cur.value === '(') ||
        (cur.type === 'num' && prev.type !== 'num');
      if (prevEndsVal && curStartsVal) {
        expanded.push({ type: 'op', value: '*' });
      }
    }
    expanded.push(cur);
  }
  return expanded;
}

function evaluateExpr(rawExpr, xVal) {
  const tokens = tokenizeMath(rawExpr);
  if (!tokens || tokens.length === 0) return NaN;
  let pos = 0;

  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  function parseExpr() {
    let val = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm() {
    let val = parseUnary();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = eat().value;
      const rhs = parseUnary();
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      return op === '-' ? -parseUnary() : parseUnary();
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePostfix();
    if (peek()?.type === 'op' && peek().value === '^') {
      eat();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix() {
    let val = parseAtom();
    while (peek()?.type === 'op' && peek().value === '!') {
      eat();
      val = factorial(val);
    }
    return val;
  }

  function parseAtom() {
    const tok = peek();
    if (!tok) return NaN;

    if (tok.type === 'num') { eat(); return tok.value; }
    if (tok.type === 'var') { eat(); return xVal; }

    if (tok.type === 'func') {
      eat();
      let arg;
      if (peek()?.type === 'op' && peek().value === '(') {
        eat();
        arg = parseExpr();
        if (peek()?.value !== ')') return NaN;
        eat();
      } else {
        arg = parseAtom();
      }
      if (tok.value === 'sqrt') return arg < 0 ? NaN : Math.sqrt(arg);
      if (tok.value === 'cbrt') return Math.cbrt(arg);
      if (tok.value === 'log') return arg <= 0 ? NaN : Math.log10(arg);
      if (tok.value === 'ln') return arg <= 0 ? NaN : Math.log(arg);
      if (tok.value === 'abs') return Math.abs(arg);

      const rad = (arg * Math.PI) / 180;
      if (tok.value === 'sin') return Math.sin(rad);
      if (tok.value === 'cos') return Math.cos(rad);
      if (tok.value === 'tan') return Math.tan(rad);
      return NaN;
    }

    if (tok.type === 'op' && tok.value === '(') {
      eat();
      const val = parseExpr();
      if (peek()?.value !== ')') return NaN;
      eat();
      return val;
    }

    return NaN;
  }

  const result = parseExpr();
  return pos === tokens.length ? result : NaN;
}

function normalizeEquationString(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/°/g, '');
}

function sideDependsOnX(sideExpr) {
  const vals = [-2.5, 1.2, 3.7, 8.4]
    .map((v) => evaluateExpr(sideExpr, v))
    .filter(Number.isFinite);
  if (vals.length < 2) return false;
  return Math.max(...vals) - Math.min(...vals) > 1e-6;
}

function isLinearFunction(fn) {
  const pts = [-2.3, 0.7, 3.1, 7.9]
    .map((x) => ({ x, y: fn(x) }))
    .filter((p) => Number.isFinite(p.y));
  if (pts.length < 3) return false;
  const slope0 = (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x);
  for (let i = 2; i < pts.length; i++) {
    const slope = (pts[i].y - pts[0].y) / (pts[i].x - pts[0].x);
    if (Math.abs(slope - slope0) > 1e-5) return false;
  }
  return true;
}

function scoreEquation(question, rawInput) {
  const norm = normalizeEquationString(rawInput);
  if (!norm.includes('=')) {
    return { rarity: 'miss', feedback: 'Include an = sign to form an equation.' };
  }

  const parts = norm.split('=');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { rarity: 'miss', feedback: 'Write a valid equation with one = sign.' };
  }

  const [lhs, rhs] = parts;
  if (!norm.includes('x')) {
    return { rarity: 'miss', feedback: 'Your equation must contain the variable x.' };
  }

  const target = question.targetValue ?? 5;
  const lhsTarget = evaluateExpr(lhs, target);
  const rhsTarget = evaluateExpr(rhs, target);

  if (!Number.isFinite(lhsTarget) || !Number.isFinite(rhsTarget)) {
    return { rarity: 'miss', feedback: 'Could not evaluate that equation — check brackets and operators.' };
  }
  if (Math.abs(lhsTarget - rhsTarget) > 1e-6) {
    return { rarity: 'miss', feedback: `That equation is not true when x = ${target}.` };
  }

  const testPoints = [-3.7, -1.3, 0.5, 2.3, 7.1, 11.4].filter((v) => v !== target);
  let validPts = 0;
  let equalPts = 0;
  for (const pt of testPoints) {
    const lv = evaluateExpr(lhs, pt);
    const rv = evaluateExpr(rhs, pt);
    if (Number.isFinite(lv) && Number.isFinite(rv)) {
      validPts++;
      if (Math.abs(lv - rv) < 1e-6) equalPts++;
    }
  }
  if (validPts >= 3 && equalPts === validPts) {
    return { rarity: 'miss', feedback: 'Identities (true for every x) are not allowed.' };
  }

  const simplifiedNorm = norm.replace(/\(([^()]+)\)/g, '$1');
  const patterns = (question.mathillionPatterns || []).map(normalizeEquationString);
  if (patterns.includes(norm) || patterns.includes(simplifiedNorm)) {
    return { rarity: 'mathillion', feedback: 'Exact 3–4–5 Pythagorean triple — One in a Math-illion!' };
  }

  const hasTrigOrLog = /(?:sin|cos|tan|log|ln)/.test(norm);
  const hasFactorial = norm.includes('!');
  const hasExpX = /\^(?:\([^)]*x[^)]*\)|[+-]?x)/.test(norm);
  if (hasTrigOrLog || hasFactorial || hasExpX) {
    return { rarity: 'epic', feedback: 'Advanced scientific, trig, log, or factorial equation.' };
  }

  const lhsUsesX = sideDependsOnX(lhs);
  const rhsUsesX = sideDependsOnX(rhs);
  const hasBracketsWithX = /\([^()]*x[^()]*\)/.test(norm);
  const hasDiv = norm.includes('/');
  const diffFn = (x) => evaluateExpr(lhs, x) - evaluateExpr(rhs, x);

  if (isLinearFunction(diffFn)) {
    if (lhsUsesX && rhsUsesX && hasBracketsWithX && hasDiv) {
      return { rarity: 'epic', feedback: 'Multi-feature linear equation.' };
    }
    if ((lhsUsesX && rhsUsesX) || hasBracketsWithX) {
      return { rarity: 'rare', feedback: 'Linear equation with brackets or unknowns on both sides.' };
    }
    const xSide = lhsUsesX ? lhs : rhs;
    const slope = evaluateExpr(xSide, 2) - evaluateExpr(xSide, 1);
    const offset = evaluateExpr(xSide, 0);
    if (Math.abs(Math.abs(slope) - 1) < 1e-6 || Math.abs(offset) < 1e-6) {
      return { rarity: 'common', feedback: 'Direct or one-step linear equation.' };
    }
    return { rarity: 'uncommon', feedback: 'Two-step linear equation.' };
  }

  const isFactorisedProduct = /\)\s*\(/.test(norm) && !/x\^/.test(norm);
  if (isFactorisedProduct) {
    return { rarity: 'rare', feedback: 'Factorised polynomial equation.' };
  }

  const xCount = (norm.match(/x/g) || []).length;
  const hasXInDenom = /\/(?:\([^)]*x[^)]*\)|[0-9.]*x)/.test(norm);

  if (hasXInDenom && xCount >= 2) {
    return { rarity: 'epic', feedback: 'Advanced algebraic fraction equation.' };
  }

  const rootMatch = norm.match(/(?:√|∛|sqrt|cbrt)\(([^)]+)\)/);
  if (rootMatch && rootMatch[1].includes('x')) {
    const inner = rootMatch[1];
    const innerFn = (x) => evaluateExpr(inner, x);
    if (!isLinearFunction(innerFn)) {
      return { rarity: 'epic', feedback: 'Multi-step radical equation.' };
    }
    const a = innerFn(2) - innerFn(1);
    const b = innerFn(0);
    if (Math.abs(Math.abs(a) - 1) > 1e-6 && Math.abs(b) > 1e-6) {
      return { rarity: 'epic', feedback: 'Multi-step radical equation.' };
    }
    return { rarity: 'rare', feedback: 'Multi-step root equation.' };
  }

  if (/x\^/.test(norm) && xCount >= 2) {
    return { rarity: 'epic', feedback: 'Expanded polynomial equation.' };
  }

  const xSide = lhsUsesX ? lhs : rhs;
  if (hasXInDenom && xCount === 1) {
    const p2 = evaluateExpr(xSide, 2) * 2;
    const p3 = evaluateExpr(xSide, 3) * 3;
    if (Math.abs(p2 - p3) < 1e-6) {
      return { rarity: 'uncommon', feedback: 'Single-step reciprocal equation.' };
    }
    return { rarity: 'rare', feedback: 'Multi-step reciprocal equation.' };
  }

  const simplePower = xSide.match(/^x\^\(?(\d+(?:\.\d+)?)\)?$/);
  if (simplePower) {
    const power = Number(simplePower[1]);
    return power <= 3
      ? { rarity: 'uncommon', feedback: 'Single-step square or cube equation.' }
      : { rarity: 'rare', feedback: 'Higher power equation.' };
  }

  if (/^(?:√x|∛x|sqrt\(x\)|cbrt\(x\))$/.test(xSide)) {
    return { rarity: 'uncommon', feedback: 'Single-step root equation.' };
  }

  return { rarity: 'rare', feedback: 'Multi-step power, root, or reciprocal equation.' };
}

/* =========================================
   4. Master Answer Scorer
   ========================================= */
function buildResult(
  rarity,
  rarityMeta,
  feedback = '',
  suggestion = null,
  mathillionNote = '',
  matchedDisplay = ''
) {
  const meta = rarityMeta[rarity] || rarityMeta.miss;
  return {
    rarity,
    points: meta.points,
    label: meta.label,
    css: meta.css,
    feedback,
    suggestion,
    mathillionNote: rarity === 'mathillion' ? mathillionNote : '',
    matchedDisplay
  };
}

export function scoreAnswer(question, rawInput, rarityMeta) {
  const defaultNote = question.mathillionNote || '';

  if (question.type === 'grid_hunt') {
    const tile = rawInput;
    const rarity = tile?.rarity || 'miss';
    const tileNote = tile?.mathillionNote || defaultNote;
    return buildResult(rarity, rarityMeta, '', null, tileNote, tile?.html || '');
  }

  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return buildResult('miss', rarityMeta, 'No answer submitted.');
  }

  if (question.type === 'dynamic_eval') {
    const evalResult = scoreEquation(question, trimmed);
    return buildResult(evalResult.rarity, rarityMeta, evalResult.feedback, null, defaultNote);
  }

  const norm = normalizeInput(trimmed, question.inputMode);

  for (const tierKey of TIER_ORDER) {
    const list = question.tiers?.[tierKey] || [];
    const matched = list.find((ans) => normalizeInput(ans, question.inputMode) === norm);
    if (matched !== undefined) {
      return buildResult(tierKey, rarityMeta, '', null, defaultNote, matched);
    }
  }

  if (question.aliases) {
    for (const [alias, tierKey] of Object.entries(question.aliases)) {
      if (normalizeInput(alias, question.inputMode) === norm) {
        return buildResult(tierKey, rarityMeta, '', null, defaultNote);
      }
    }
  }

  if (question.epicRule && checkEpicRule(question.epicRule, norm)) {
    return buildResult('epic', rarityMeta);
  }

  const suggestion = findSpellingSuggestion(question, norm);
  return buildResult(
    'miss',
    rarityMeta,
    'Not in the accepted answer bank.',
    suggestion
  );
}

/* =========================================
   5. Per-Day Stats, Streaks & Found Answers
   ========================================= */
export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generatePlayerId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyStats() {
  return {
    version: 2,
    playerId: generatePlayerId(),
    playerName: null,
    currentStreak: 0,
    bestStreak: 0,
    lastStreakDay: null,
    mathillionCount: 0,
    days: {},
    foundAnswers: {}
  };
}

function ensureDayRecord(stats, day, date) {
  const key = String(day);
  if (!stats.days[key]) {
    stats.days[key] = {
      day,
      date,
      attempts: 0,
      completedRuns: 0,
      completed: false,
      firstScore: null,
      bestScore: 0,
      bestScoreAttempt: null,
      hitMathillion: false,
      lastPlayedAt: null
    };
  }
  return stats.days[key];
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore quota/storage restrictions silently
  }
}

export function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STATS_KEY));
    if (saved && typeof saved === 'object' && saved.version === 2) {
      if (!saved.playerId) saved.playerId = generatePlayerId();
      if (!saved.days || typeof saved.days !== 'object') saved.days = {};
      if (!saved.foundAnswers || typeof saved.foundAnswers !== 'object') {
        saved.foundAnswers = {};
      }
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  const fresh = createEmptyStats();
  saveStats(fresh);
  return fresh;
}

export function getDayRecord(stats, day) {
  return stats.days?.[String(day)] || null;
}

export function getDisplayStreak(stats, latestDayNumber) {
  if (!stats.lastStreakDay || !latestDayNumber) return 0;
  if (
    stats.lastStreakDay === latestDayNumber ||
    stats.lastStreakDay === latestDayNumber - 1
  ) {
    return stats.currentStreak || 0;
  }
  return 0;
}

export function recordFoundAnswer({ questionId, rarity, answerDisplay }) {
  const stats = loadStats();
  if (!questionId || !TIER_ORDER.includes(rarity)) {
    return { stats, isNewDiscovery: false };
  }

  const cleaned = String(answerDisplay ?? '').trim();
  if (!cleaned) {
    return { stats, isNewDiscovery: false };
  }

  if (!stats.foundAnswers[questionId] || typeof stats.foundAnswers[questionId] !== 'object') {
    stats.foundAnswers[questionId] = {};
  }
  if (!Array.isArray(stats.foundAnswers[questionId][rarity])) {
    stats.foundAnswers[questionId][rarity] = [];
  }

  const list = stats.foundAnswers[questionId][rarity];
  const targetKey = normalizeFoundKey(cleaned);
  const alreadyFound = list.some((item) => normalizeFoundKey(item) === targetKey);

  if (!alreadyFound) {
    list.push(cleaned);
    saveStats(stats);
    return { stats, isNewDiscovery: true };
  }

  return { stats, isNewDiscovery: false };
}

export function recordRunStart({ day, date }) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);
  record.attempts += 1;
  record.lastPlayedAt = new Date().toISOString();
  saveStats(stats);
  return { stats, attemptNumber: record.attempts };
}

async function syncLeaderboardEntry(_payload) {
  // Future implementation:
  // await fetch('/api/leaderboard', { method: 'POST', body: JSON.stringify(_payload) });
}

export function recordRunComplete({
  day,
  date,
  score,
  mathillionsInRound = 0,
  attemptNumber,
  isToday = false
}) {
  const stats = loadStats();
  const record = ensureDayRecord(stats, day, date);

  const wasCompleted = record.completed;
  const prevBest = record.bestScore;
  const isNewBest = score > 0 && (!wasCompleted || score > prevBest);

  record.completed = true;
  record.completedRuns += 1;
  record.lastPlayedAt = new Date().toISOString();

  if (record.firstScore === null) {
    record.firstScore = score;
  }
  if (!wasCompleted || score > prevBest || record.bestScoreAttempt === null) {
    record.bestScore = Math.max(prevBest, score);
    record.bestScoreAttempt = attemptNumber ?? record.attempts;
  }
  if (mathillionsInRound > 0) {
    record.hitMathillion = true;
    stats.mathillionCount += mathillionsInRound;
  }

  if (isToday) {
    if (stats.lastStreakDay !== day) {
      stats.currentStreak =
        stats.lastStreakDay === day - 1 ? (stats.currentStreak || 0) + 1 : 1;
      stats.bestStreak = Math.max(stats.bestStreak || 0, stats.currentStreak);
      stats.lastStreakDay = day;
    }
  }

  saveStats(stats);

  syncLeaderboardEntry({
    playerId: stats.playerId,
    playerName: stats.playerName,
    day: record.day,
    date: record.date,
    bestScore: record.bestScore,
    firstScore: record.firstScore,
    bestScoreAttempt: record.bestScoreAttempt,
    attempts: record.attempts,
    hitMathillion: record.hitMathillion,
    updatedAt: record.lastPlayedAt
  });

  return { stats, dayRecord: record, isNewBest };
}
