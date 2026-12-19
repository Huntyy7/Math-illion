/**
 * Math-illion View Renderers
 * Renders Daily Home, Previous Days Archive, Maths-formatted Questions,
 * 5s Lead-In Veil, Grid Hunt, Visual Grid Hunt, Letter Rack, Number Rack,
 * Scientific Calculator, Escalator Reveal & Summary.
 */

import { getTileSvg } from './tileSvgRenderer.js';

const REVIEW_TIERS = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

const QUESTION_TYPE_LABELS = {
  category_recall: 'Category Recall',
  number_gen: 'Number Gen',
  letter_constraint: 'Letter Constraint',
  letter_rack: 'Letter Rack',
  number_rack: 'Number Rack',
  counterexample: 'Counterexample',
  grid_hunt: 'Grid Hunt',
  visual_grid_hunt: 'Visual Grid Hunt',
  venn: 'Venn Diagram',
  dynamic_eval: 'Dynamic Eval'
};

const NUMBER_RACK_DEFAULT_OPS = ['+', '−', '×', '÷', '^', '(', ')'];
const NUMBER_RACK_BINARY_OPS = ['+', '−', '×', '÷', '^'];
const NUMBER_RACK_OP_ARIA = {
  '+': 'Plus',
  '−': 'Minus',
  '×': 'Multiply',
  '÷': 'Divide',
  '^': 'Power',
  '(': 'Open bracket',
  ')': 'Close bracket'
};

const VISUAL_DEAL_QUOTA = {
  common: 1,
  uncommon: 2,
  rare: 2,
  epic: 1,
  mathillion: 1,
  miss: 5
};

const ESCALATOR_RUNGS = [
  { key: 'mathillion', label: 'One in a Math-illion', points: 100 },
  { key: 'epic',       label: 'Epic',                 points: 85 },
  { key: 'rare',       label: 'Rare',                 points: 60 },
  { key: 'uncommon',   label: 'Uncommon',             points: 30 },
  { key: 'common',     label: 'Common',               points: 10 }
];

const SCI_KEYS = [
  { key: 'frac',  label: 'a/b',  cls: 'key-fn' },
  { key: 'sqrt',  label: '√',    cls: 'key-fn' },
  { key: 'cbrt',  label: '∛',    cls: 'key-fn' },
  { key: 'sq',    label: 'x²',   cls: 'key-fn' },
  { key: 'pow',   label: 'xʸ',   cls: 'key-fn' },

  { key: 'sin',   label: 'sin',  cls: 'key-fn' },
  { key: 'cos',   label: 'cos',  cls: 'key-fn' },
  { key: 'tan',   label: 'tan',  cls: 'key-fn' },
  { key: 'log',   label: 'log',  cls: 'key-fn' },
  { key: 'ln',    label: 'ln',   cls: 'key-fn' },

  { key: '(',     label: '(',    cls: 'key-op' },
  { key: ')',     label: ')',    cls: 'key-op' },
  { key: 'π',     label: 'π',    cls: 'key-fn' },
  { key: '!',     label: 'x!',   cls: 'key-fn' },
  { key: '.',     label: '.',    cls: 'key-op' },

  { key: 'x',     label: 'x',    cls: 'key-accent' },
  { key: '=',     label: '=',    cls: 'key-accent' },
  { key: 'left',  label: '◀',    cls: 'key-op' },
  { key: 'right', label: '▶',    cls: 'key-op' },
  { key: '⌫',     label: '⌫',    cls: 'key-clear' },

  { key: '9',     label: '9',    cls: '' },
  { key: '8',     label: '8',    cls: '' },
  { key: '7',     label: '7',    cls: '' },
  { key: '+',     label: '+',    cls: 'key-op' },
  { key: '−',     label: '−',    cls: 'key-op' },

  { key: '6',     label: '6',    cls: '' },
  { key: '5',     label: '5',    cls: '' },
  { key: '4',     label: '4',    cls: '' },
  { key: '×',     label: '×',    cls: 'key-op' },
  { key: '÷',     label: '÷',    cls: 'key-op' },

  { key: '3',     label: '3',    cls: '' },
  { key: '2',     label: '2',    cls: '' },
  { key: '1',     label: '1',    cls: '' },
  { key: '0',     label: '0',    cls: '' },
  { key: 'C',     label: 'C',    cls: 'key-clear' }
];

const FRACTION_MATH_KEYS = [
  { key: 'frac',  label: 'a/b',  cls: 'key-fn' },
  { key: 'sq',    label: 'x²',   cls: 'key-fn' },
  { key: 'pow',   label: 'xʸ',   cls: 'key-fn' },
  { key: 'sqrt',  label: '√',    cls: 'key-fn' },
  { key: '⌫',     label: '⌫',    cls: 'key-clear' },

  { key: '9',     label: '9',    cls: '' },
  { key: '8',     label: '8',    cls: '' },
  { key: '7',     label: '7',    cls: '' },
  { key: 'left',  label: '◀',    cls: 'key-op' },
  { key: 'right', label: '▶',    cls: 'key-op' },

  { key: '6',     label: '6',    cls: '' },
  { key: '5',     label: '5',    cls: '' },
  { key: '4',     label: '4',    cls: '' },
  { key: '−',     label: '−',    cls: 'key-op' },
  { key: '.',     label: '.',    cls: 'key-op' },

  { key: '3',     label: '3',    cls: '' },
  { key: '2',     label: '2',    cls: '' },
  { key: '1',     label: '1',    cls: '' },
  { key: '0',     label: '0',    cls: '' },
  { key: 'C',     label: 'C',    cls: 'key-clear' }
];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getQuestionTypeLabel(question) {
  if (question?.typeLabel) return question.typeLabel;
  const rawType = String(question?.type || '').trim();
  if (!rawType) return 'Challenge';
  if (QUESTION_TYPE_LABELS[rawType]) return QUESTION_TYPE_LABELS[rawType];
  return rawType
    .split('_')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

/* =========================================
   1. Mathematical Typesetting Formatter (KaTeX + Plain-Text Fallback)
   ========================================= */
function findMatchingClose(str, openIdx, openCh, closeCh) {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === openCh) depth += 1;
    else if (str[i] === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingOpen(str, closeIdx, openCh, closeCh) {
  let depth = 0;
  for (let i = closeIdx; i >= 0; i--) {
    if (str[i] === closeCh) depth += 1;
    else if (str[i] === openCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingRightBar(str, leftBarIdx) {
  let depth = 0;
  let i = leftBarIdx;
  while (i < str.length) {
    if (str.startsWith('\\left|', i)) {
      depth += 1;
      i += 6;
    } else if (str.startsWith('\\right|', i)) {
      depth -= 1;
      if (depth === 0) return i;
      i += 7;
    } else {
      i += 1;
    }
  }
  return -1;
}

function findMatchingLeftBar(str, rightBarIdx) {
  let depth = 0;
  let i = rightBarIdx;
  while (i >= 0) {
    if (str.startsWith('\\right|', i)) {
      depth += 1;
      i -= 1;
    } else if (str.startsWith('\\left|', i)) {
      depth -= 1;
      if (depth === 0) return i;
      i -= 1;
    } else {
      i -= 1;
    }
  }
  return -1;
}

function stripOuterParens(expr) {
  let s = expr.trim();
  while (
    s.startsWith('(') &&
    s.endsWith(')') &&
    findMatchingClose(s, 0, '(', ')') === s.length - 1
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function replaceBalancedPrefix(str, prefix, buildLatex, requireWordStart = false) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const boundaryOk = !requireWordStart || i === 0 || !/[a-zA-Z]/.test(str[i - 1]);
    if (boundaryOk && str.startsWith(prefix, i)) {
      const openIdx = i + prefix.length - 1;
      const closeIdx = findMatchingClose(str, openIdx, '(', ')');
      if (closeIdx !== -1) {
        const inner = convertPlainExprToLatex(str.slice(openIdx + 1, closeIdx));
        out += buildLatex(inner);
        i = closeIdx + 1;
        continue;
      }
    }
    out += str[i];
    i += 1;
  }
  return out;
}

function parseLatexExponent(str, startIdx) {
  let idx = startIdx;
  while (idx < str.length && str[idx] === ' ') idx += 1;

  let prefix = '';
  while (idx < str.length && str[idx] === '-') {
    prefix += '-';
    idx += 1;
    while (idx < str.length && str[idx] === ' ') idx += 1;
  }

  if (idx >= str.length) return null;

  let atomLatex = '';
  let usedParens = false;

  if (str[idx] === '(') {
    const closeIdx = findMatchingClose(str, idx, '(', ')');
    if (closeIdx === -1) return null;
    atomLatex = convertPlainExprToLatex(str.slice(idx + 1, closeIdx));
    idx = closeIdx + 1;
    usedParens = true;
  } else if (str[idx] === '{') {
    const closeIdx = findMatchingClose(str, idx, '{', '}');
    if (closeIdx === -1) return null;
    atomLatex = convertPlainExprToLatex(str.slice(idx + 1, closeIdx));
    idx = closeIdx + 1;
  } else if (str.startsWith('\\sqrt', idx)) {
    let end = idx + 5;
    if (str[end] === '[') {
      const closeBracket = findMatchingClose(str, end, '[', ']');
      if (closeBracket === -1) return null;
      end = closeBracket + 1;
    }
    if (str[end] !== '{') return null;
    const closeBrace = findMatchingClose(str, end, '{', '}');
    if (closeBrace === -1) return null;
    atomLatex = str.slice(idx, closeBrace + 1);
    idx = closeBrace + 1;
  } else {
    const match = str.slice(idx).match(/^[0-9a-zA-Z.π]+/);
    if (!match) return null;
    atomLatex = match[0];
    idx += atomLatex.length;
  }

  let afterAtom = idx;
  while (afterAtom < str.length && str[afterAtom] === ' ') afterAtom += 1;

  const hasChainedPower = afterAtom < str.length && str[afterAtom] === '^';
  if (usedParens && (prefix || hasChainedPower)) {
    atomLatex = `(${atomLatex})`;
  }

  if (hasChainedPower) {
    const nested = parseLatexExponent(str, afterAtom + 1);
    if (nested) {
      atomLatex = `${atomLatex}^{${nested.latex}}`;
      idx = nested.nextIdx;
    }
  }

  return {
    latex: `${prefix}${atomLatex}`,
    nextIdx: idx
  };
}

function convertPowersToLatex(input) {
  let out = '';
  let i = 0;

  while (i < input.length) {
    if (input[i] === '^') {
      const exp = parseLatexExponent(input, i + 1);
      if (exp) {
        out += `^{${exp.latex}}`; i = exp.nextIdx; continue; } } out += input[i]; i += 1; }  return out; }  function extractLeftOperandStart(str, slashIdx) { let end = slashIdx; while (end > 0 && str[end - 1] === ' ') end -= 1; let pos = end;  while (pos > 0) { if (pos >= 7 && str.slice(pos - 7, pos) === '\\right\vert{}') { const openBar = findMatchingLeftBar(str, pos - 7); if (openBar === -1) break; pos = openBar; continue; } const ch = str[pos - 1]; if (ch === ')') { const openIdx = findMatchingOpen(str, pos - 1, '(', ')'); if (openIdx === -1) break; pos = openIdx; continue; } if (ch === '}') { const openIdx = findMatchingOpen(str, pos - 1, '{', '}'); if (openIdx === -1) break; pos = openIdx; continue; } if (ch === ']') { const openIdx = findMatchingOpen(str, pos - 1, '[', ']'); if (openIdx === -1) break; pos = openIdx; continue; } if (/[0-9a-zA-Z.!π\\^]/.test(ch)) { pos -= 1; continue; } break; }  return pos; }  function extractRightOperandEnd(str, slashIdx) { let start = slashIdx + 1; while (start < str.length && str[start] === ' ') start += 1; let pos = start;  if (pos < str.length && str[pos] === '-') { pos += 1; }  while (pos < str.length) { if (str.startsWith('\\left\vert{}', pos)) { const closeBar = findMatchingRightBar(str, pos); if (closeBar === -1) break; pos = closeBar + 7; continue; } const ch = str[pos]; if (ch === '(') { const closeIdx = findMatchingClose(str, pos, '(', ')'); if (closeIdx === -1) break; pos = closeIdx + 1; continue; } if (ch === '{') { const closeIdx = findMatchingClose(str, pos, '{', '}'); if (closeIdx === -1) break; pos = closeIdx + 1; continue; } if (ch === '[') { const closeIdx = findMatchingClose(str, pos, '[', ']'); if (closeIdx === -1) break; pos = closeIdx + 1; continue; } if (/[0-9a-zA-Z.!π\\^]/.test(ch)) { pos += 1; continue; } break; }  return pos; }  function convertFractionsToLatex(input) { let str = input; let i = 0;  while (i < str.length) { if (str[i] === '{') { const closeIdx = findMatchingClose(str, i, '{', '}'); i = closeIdx !== -1 ? closeIdx + 1 : i + 1; continue; }  if (str[i] === '/') { const leftStart = extractLeftOperandStart(str, i); const rightEnd = extractRightOperandEnd(str, i); const rawLeft = str.slice(leftStart, i).trim(); const rawRight = str.slice(i + 1, rightEnd).trim();  if (rawLeft && rawRight) { const num = convertFractionsToLatex(stripOuterParens(rawLeft)); const den = convertFractionsToLatex(stripOuterParens(rawRight)); const frac = `\\frac{${num}}{${den}}`; str = str.slice(0, leftStart) + frac + str.slice(rightEnd); i = leftStart + frac.length; continue; } }  i += 1; }  return str; }  function convertPlainExprToLatex(raw) { let s = String(raw ?? '').trim(); if (!s) return '';  // Normalize dashes, unicode fractions, and superscripts s = s .replace(/[−–—]/g, '-') .replace(/½/g, '\\frac{1}{2}') .replace(/⅓/g, '\\frac{1}{3}') .replace(/⅔/g, '\\frac{2}{3}') .replace(/¾/g, '\\frac{3}{4}') .replace(/²/g, '^{2}') .replace(/³/g, '^{3}') .replace(/⁴/g, '^{4}') .replace(/⁶/g, '^{6}');  // Convert balanced roots and absolute value recursively s = replaceBalancedPrefix(s, 'sqrt(', (inner) => `\\sqrt{${inner}}`, true);
  s = replaceBalancedPrefix(s, 'cbrt(', (inner) => `\\sqrt[3]{${inner}}`, true); s = replaceBalancedPrefix(s, '√(', (inner) => `\\sqrt{${inner}}`);
  s = replaceBalancedPrefix(s, '∛(', (inner) => `\\sqrt[3]{${inner}}`); s = replaceBalancedPrefix(s, 'abs(', (inner) => `\\left\vert{}${inner}\\right|`, true);

  // Convert unparenthesised roots, then right-associative (including chained) powers
  s = s
    .replace(/√([0-9a-zA-Z.π]+)/g, '\\sqrt{$1}')
    .replace(/∛([0-9a-zA-Z.π]+)/g, '\\sqrt[3]{$1}');
  s = convertPowersToLatex(s);

  // Convert inline division slashes into proper LaTeX fractions
  s = convertFractionsToLatex(s);

  // Convert operators, functions, constants, and percentages
  s = s
    .replace(/(^|[^\\a-zA-Z])(sin|cos|tan|log|ln)\b/g, '$1\\$2')
    .replace(/×|\*/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/<=|≤/g, ' \\le ')
    .replace(/>=|≥/g, ' \\ge ')
    .replace(/≠/g, ' \\ne ')
    .replace(/π/g, '\\pi ')
    .replace(/(^|[^\\])%/g, '$1\\%');

  return s;
}

export function formatMathHtml(text) {
  const raw = String(text ?? '');

  if (/<svg[\s>]/i.test(raw)) {
    return raw
      .split(/(<svg[\s\S]*?<\/svg>)/gi)
      .map((chunk) => (/^<svg[\s>]/i.test(chunk) ? chunk : formatMathHtml(chunk)))
      .join('');
  }

  if (raw.includes('$')) {
    return raw
      .split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g)
      .map((part) => {
        if (
          (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) ||
          (part.startsWith('$') && part.endsWith('$') && part.length > 2)
        ) {
          const normalizedLatex = part
            .replace(/(^|[^\\a-zA-Z])sqrt\(([^()]+)\)/g, '$1\\sqrt{$2}')
            .replace(/(^|[^\\a-zA-Z])cbrt\(([^()]+)\)/g, '$1\\sqrt[3]{$2}');
          return escapeHtml(normalizedLatex);
        }
        return formatPlainMathTokens(escapeHtml(part));
      })
      .join('');
  }

  return formatPlainMathTokens(escapeHtml(raw));
}

function formatPlainMathTokens(escaped) {
  let out = escaped
    .replace(/&lt;br\s*\/?&gt;|\n/gi, '<br>')
    .replace(/&lt;(\/?em)&gt;/gi, '<$1>');

  out = out.replace(
    /(<[^>]+>)|\b(\d+)\/(\d+)\b/g,
    (match, tag, num, den) =>
      tag
        ? tag
        : `<span class="math-frac"><span class="math-num">${num}</span><span class="math-den">${den}</span></span>`
  );

  out = out.replace(
    /(<[^>]+>)|\^\(([^()]+)\)/g,
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`) );  out = out.replace( /(<[^>]+>)\vert{}\^([-−]?[0-9a-zA-Z]+)/g, (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
  );

  out = out.replace(
    /(<[^>]+>)|(?:\\cbrt\{([^{}]+)\}|(?<![a-zA-Z])cbrt\(([^()]+)\)|∛\(([^()]+)\)|∛([0-9a-zA-Z.π]+))/g,
    (match, tag, braceInner, fnInner, parenInner, bareInner) => {
      if (tag) return tag;
      const body = braceInner ?? fnInner ?? parenInner ?? bareInner ?? '';
      return `<span class="math-sqrt"><span class="math-root-idx">3</span><span class="math-rad-sign">√</span><span class="math-radicand">${body}</span></span>`;
    }
  );

  out = out.replace(
    /(<[^>]+>)|(?:\\sqrt\{([^{}]+)\}|(?<![a-zA-Z])sqrt\(([^()]+)\)|√\(([^()]+)\)|√([0-9a-zA-Z.π]+))/g,
    (match, tag, braceInner, fnInner, parenInner, bareInner) => {
      if (tag) return tag;
      const body = braceInner ?? fnInner ?? parenInner ?? bareInner ?? '';
      return `<span class="math-sqrt"><span class="math-rad-sign">√</span><span class="math-radicand">${body}</span></span>`;
    }
  );

  out = out
    .replace(/½/g, '<span class="math-frac"><span class="math-num">1</span><span class="math-den">2</span></span>')
    .replace(/¾/g, '<span class="math-frac"><span class="math-num">3</span><span class="math-den">4</span></span>')
    .replace(/⅓/g, '<span class="math-frac"><span class="math-num">1</span><span class="math-den">3</span></span>')
    .replace(/⅔/g, '<span class="math-frac"><span class="math-num">2</span><span class="math-den">3</span></span>');

  out = out
    .replace(/²/g, '<sup>2</sup>')
    .replace(/³/g, '<sup>3</sup>')
    .replace(/⁴/g, '<sup>4</sup>')
    .replace(/⁶/g, '<sup>6</sup>');

  out = out.replace(
    /(<[^>]+>)|((?<![a-zA-Z])x(?![a-zA-Z]))/g,
    (match, tag) => (tag ? tag : '<var class="math-var">x</var>')
  );

  return out;
}

/* =========================================
   2. Home, Archive Page, Loading & Error Views
   ========================================= */
function countDayMathillions(stats, dayEntry) {
  const questionIds = Array.isArray(dayEntry?.questions)
    ? [...new Set(dayEntry.questions)]
    : [];
  const foundAnswers = stats?.foundAnswers || {};

  return questionIds.reduce((total, qId) => {
    const found = foundAnswers[qId]?.mathillion;
    return total + (Array.isArray(found) ? found.length : 0);
  }, 0);
}

export function renderLoading() {
  return `
    <section class="card" style="text-align:center;">
      <p class="muted" style="margin:0.5rem 0;">Loading daily challenges…</p>
    </section>
  `;
}

export function renderError(message) {
  return `
    <section class="card">
      <h2 style="margin-top:0;">Unable to Load</h2>
      <p class="muted">${escapeHtml(message)}</p>
      <button class="btn btn-primary" type="button" data-action="reload">Try Again</button>
    </section>
  `;
}

export function renderHome({ stats, streak, todayDay, previousDaysCount, totalQuestionsCount = 0 }) {
  const todayRec = stats.days?.[String(todayDay.day)] || null;
  const todayBestDisplay = todayRec?.completed ? todayRec.bestScore : '—';
  const todayMathillions = countDayMathillions(stats, todayDay);

  const archiveBtnHtml = previousDaysCount > 0
    ? `
      <button
        class="btn btn-secondary"
        type="button"
        data-action="open-archive"
      >
        Previous Days (${previousDaysCount})
      </button>
    `
    : '';

  return `
    <section class="card today-card">
      <div class="today-header">
        <span class="q-type-tag" style="margin-bottom:0;">Day ${todayDay.day} · Today’s Game</span>
        ${todayRec?.hitMathillion ? '<span class="rarity-badge badge-mathillion">★ Mathillion</span>' : ''}
      </div>

      <h2 style="margin:0.65rem 0 0.4rem;">Think Beyond the Obvious</h2>
      <p class="muted" style="margin:0 0 1rem; font-size:0.93rem;">
        5 rapid-fire GCSE maths prompts. Obscure answers score higher—hunt down the
        <strong>One in a Math-illion</strong> for 100 pts.
      </p>

      <div class="stats-strip">
        <div class="stat-box">
          <div class="stat-val">${streak}</div>
          <div class="stat-lbl">Streak</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${todayBestDisplay}</div>
          <div class="stat-lbl">Today’s Best</div>
        </div>
        <div class="stat-box">