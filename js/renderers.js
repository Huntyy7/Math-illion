/**
 * Obsurd View Renderers
 * Renders Daily Home, Previous Days Archive, Maths-formatted Questions,
 * 5s Lead-In Veil, Grid Hunt, Visual Grid Hunt, Letter Rack, Number Rack,
 * Scientific Calculator, Escalator Reveal, Summary & Stats Page.
 */

import { describeRule } from './challenge.js';
import { getTileSvg } from './tileSvgRenderer.js';
import { NOT_LISTED, SWEEP_SIZE, normalizeFoundKey, scoreAnswer } from './scoring.js';
import { getBestItems } from './stats.js';
import { HOME_TEST_NOTE } from './testing.js';
import { renderSweep } from './cleanSweep.js';
import { getChecklistIssue, getRules, getRulesMet, renderChecklist, renderChecklistPad, showChecklist } from './checklist.js';
import { explainAnswer } from './explain.js';
import { renderGaps, showGaps } from './fillGaps.js';

/** For a wrong answer to these, the message from scoring it says why. */
const SCORED_REASONS = ['fill_gaps', 'dynamic_eval', 'number_rack', 'letter_constraint', 'letter_rack'];
const REVIEW_TIERS = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

export const QUESTION_TYPE_LABELS = {
  category_recall: 'Category Recall',
  number_gen: 'Number Gen',
  letter_constraint: 'Letter Constraint',
  letter_rack: 'Letter Rack',
  number_rack: 'Number Rack',
  counterexample: 'Counterexample',
  grid_hunt: 'Grid Hunt',
  visual_grid_hunt: 'Visual Grid Hunt',
  clean_sweep: 'Clean Sweep',
  fill_gaps: 'Fill the Gaps',
  checklist: 'Checklist',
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

// Right tiles and misses dealt on each board. `misses` counts wrong tiles by how hard they look.
const VISUAL_DEAL_QUOTA = {
  common: 1,
  uncommon: 2,
  rare: 1,
  epic: 1,
  mathillion: 1,
  miss: 6
};
const VISUAL_MISS_QUOTA = { common: 1, uncommon: 1, rare: 1, epic: 1, mathillion: 2 };

const TEXT_GRID_DEAL_QUOTA = { common: 2, uncommon: 2, rare: 2, epic: 1, mathillion: 1 };
const TEXT_GRID_MISS_QUOTA = { common: 1, uncommon: 1, rare: 2, epic: 2, mathillion: 2 };

const ESCALATOR_RUNGS = [
  { key: 'mathillion', label: 'Absolutely Obsurd', points: 100 },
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
        out += `^{${exp.latex}}`;
        i = exp.nextIdx;
        continue;
      }
    }
    out += input[i];
    i += 1;
  }

  return out;
}

function extractLeftOperandStart(str, slashIdx) {
  let end = slashIdx;
  while (end > 0 && str[end - 1] === ' ') end -= 1;
  let pos = end;

  while (pos > 0) {
    if (pos >= 7 && str.slice(pos - 7, pos) === '\\right|') {
      const openBar = findMatchingLeftBar(str, pos - 7);
      if (openBar === -1) break;
      pos = openBar;
      continue;
    }
    const ch = str[pos - 1];
    if (ch === ')') {
      const openIdx = findMatchingOpen(str, pos - 1, '(', ')');
      if (openIdx === -1) break;
      pos = openIdx;
      continue;
    }
    if (ch === '}') {
      const openIdx = findMatchingOpen(str, pos - 1, '{', '}');
      if (openIdx === -1) break;
      pos = openIdx;
      continue;
    }
    if (ch === ']') {
      const openIdx = findMatchingOpen(str, pos - 1, '[', ']');
      if (openIdx === -1) break;
      pos = openIdx;
      continue;
    }
    if (/[0-9a-zA-Z.!π\\^]/.test(ch)) {
      pos -= 1;
      continue;
    }
    break;
  }

  return pos;
}

function extractRightOperandEnd(str, slashIdx) {
  let start = slashIdx + 1;
  while (start < str.length && str[start] === ' ') start += 1;
  let pos = start;

  if (pos < str.length && str[pos] === '-') {
    pos += 1;
  }

  while (pos < str.length) {
    if (str.startsWith('\\left|', pos)) {
      const closeBar = findMatchingRightBar(str, pos);
      if (closeBar === -1) break;
      pos = closeBar + 7;
      continue;
    }
    const ch = str[pos];
    if (ch === '(') {
      const closeIdx = findMatchingClose(str, pos, '(', ')');
      if (closeIdx === -1) break;
      pos = closeIdx + 1;
      continue;
    }
    if (ch === '{') {
      const closeIdx = findMatchingClose(str, pos, '{', '}');
      if (closeIdx === -1) break;
      pos = closeIdx + 1;
      continue;
    }
    if (ch === '[') {
      const closeIdx = findMatchingClose(str, pos, '[', ']');
      if (closeIdx === -1) break;
      pos = closeIdx + 1;
      continue;
    }
    if (/[0-9a-zA-Z.!π\\^]/.test(ch)) {
      pos += 1;
      continue;
    }
    break;
  }

  return pos;
}

function convertFractionsToLatex(input) {
  let str = input;
  let i = 0;

  while (i < str.length) {
    if (str[i] === '{') {
      const closeIdx = findMatchingClose(str, i, '{', '}');
      i = closeIdx !== -1 ? closeIdx + 1 : i + 1;
      continue;
    }

    if (str[i] === '/') {
      const leftStart = extractLeftOperandStart(str, i);
      const rightEnd = extractRightOperandEnd(str, i);
      const rawLeft = str.slice(leftStart, i).trim();
      const rawRight = str.slice(i + 1, rightEnd).trim();

      if (rawLeft && rawRight) {
        const num = convertFractionsToLatex(stripOuterParens(rawLeft));
        const den = convertFractionsToLatex(stripOuterParens(rawRight));
        const frac = `\\frac{${num}}{${den}}`;
        str = str.slice(0, leftStart) + frac + str.slice(rightEnd);
        i = leftStart + frac.length;
        continue;
      }
    }

    i += 1;
  }

  return str;
}

function convertPlainExprToLatex(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return '';

  // Normalize dashes, unicode fractions, and superscripts
  s = s
    .replace(/[−–—]/g, '-')
    .replace(/½/g, '\\frac{1}{2}')
    .replace(/⅓/g, '\\frac{1}{3}')
    .replace(/⅔/g, '\\frac{2}{3}')
    .replace(/¾/g, '\\frac{3}{4}')
    .replace(/²/g, '^{2}')
    .replace(/³/g, '^{3}')
    .replace(/⁴/g, '^{4}')
    .replace(/⁶/g, '^{6}');

  // Convert balanced roots and absolute value recursively
  s = replaceBalancedPrefix(s, 'sqrt(', (inner) => `\\sqrt{${inner}}`, true);
  s = replaceBalancedPrefix(s, 'cbrt(', (inner) => `\\sqrt[3]{${inner}}`, true);
  s = replaceBalancedPrefix(s, '√(', (inner) => `\\sqrt{${inner}}`);
  s = replaceBalancedPrefix(s, '∛(', (inner) => `\\sqrt[3]{${inner}}`);
  s = replaceBalancedPrefix(s, 'abs(', (inner) => `\\left|${inner}\\right|`, true);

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
    .replace(/&lt;(\/?(?:em|strong|nobr))&gt;/gi, '<$1>');

  out = out.replace(
    /(<[^>]+>)|(?<![\w.^])(\d*\.?\d+)\/(\d*\.?\d+)\b/g,
    (match, tag, num, den) =>
      tag
        ? tag
        : `<span class="math-frac"><span class="math-num">${num}</span><span class="math-den">${den}</span></span>`
  );

  out = out.replace(
    /(<[^>]+>)|\^\(([^()]+)\)/g,
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
  );

  out = out.replace(
    /(<[^>]+>)|\^([-−]?(?:\d*\.\d+|[0-9a-zA-Z]+))/g,
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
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

  return withCurlyX(out);
}

/** Sets x on its own in a curly maths font, so it can't be mistaken for ×. Takes text that's already safe as HTML. */
export function withCurlyX(html) {
  return html.replace(
    /(<[^>]+>)|((?<![a-zA-Z])x(?![a-zA-Z]))/g,
    (match, tag) => (tag ? tag : '<var class="math-var">x</var>')
  );
}

/* =========================================
   2. Home, Archive Page, Loading & Error Views
   ========================================= */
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

export function getPlayLabel(record, name) {
  if (record?.round) return `Continue ${name}`;
  return `${record?.completed ? 'Replay' : 'Play'} ${name}`;
}

function renderRoundNote(record) {
  const round = record?.round;
  if (!round) return '';
  return `
    <p class="muted" style="margin:0; font-size:0.85rem; text-align:center;">
      You’re on question ${round.items.length + 1} of ${round.questionIds.length}.${
        round.current ? ' Its timer keeps running while you’re away.' : ''
      }
    </p>
  `;
}

/** Five face-down cards, one per question. Each turns over to show how the best run went. */
function renderDayCards(dayEntry, record, isAnimated) {
  const best = record?.completed ? getBestItems(record) : null;
  const items = record?.round?.items || best || record?.firstRunBreakdown || [];
  // Some early saves have a score but not how each question went
  if (record?.completed && !items.length) return '';
  const cards = dayEntry.questions.map((id, i) => {
    const item = items.find(({ questionId }) => questionId === id);
    const tier = STATS_RARITY_META.find(({ key }) => key === item?.rarity);
    const label = item ? `Question ${i + 1}: ${tier.label}, ${item.points} points` : `Question ${i + 1}: not played yet`;
    return `
      <li class="today-tile ${item ? 'is-played' : ''}" style="--i:${i}" role="img" aria-label="${label}">
        <span class="today-tile-front">?</span>
        ${
          item
            ? `<span class="today-tile-back is-${tier.key}"><strong>${item.points}</strong>${tier.label}</span>`
            : ''
        }
      </li>`;
  });
  return `
    <ol class="today-tiles ${isAnimated ? 'is-animated' : ''}">${cards.join('')}</ol>
    ${record?.completed && !best ? '<p class="muted today-tiles-note">These cards show your first try</p>' : ''}`;
}

const renderDayScores = (record, bestLabel) => (record?.completed
  ? `<p class="today-scores">
      <span><strong>${record.firstScore}</strong> first score</span>
      <span><strong>${record.bestScore}</strong> ${bestLabel}</span>
    </p>`
  : '');

export function renderHome({ stats, todayDay, testCount = 0, isTotalsOn = true, isMergeOffered = false, note = '', username = '', isAnimated = true }) {
  const todayRec = stats.days?.[String(todayDay.day)] || null;

  return `
    ${HOME_TEST_NOTE}
    ${
      isMergeOffered
        ? `<section class="card home-notice">
            <p>This device has stats from playing without an account.</p>
            <button type="button" class="btn btn-secondary" data-action="offer-merge">Choose what to do with them</button>
          </section>`
        : ''
    }
    <section class="card today-card">
      <div class="today-header">
        <span class="q-type-tag" style="margin-bottom:0;">Day ${todayDay.day} · Today’s Game</span>
      </div>

      <p class="home-intro">
        <strong class="is-crimson">5 GCSE maths puzzles</strong> a day. Any right answer scores, but
        <strong class="is-epic">obscure ones</strong> score more. Can you find the
        <strong class="is-mathillion no-break">Absolutely Obsurd</strong> answer for <strong class="is-mathillion no-break">100 pts</strong>?
      </p>

      ${renderDayCards(todayDay, todayRec, isAnimated)}
      ${renderDayScores(todayRec, 'today’s best')}

      <button class="btn btn-primary home-play-btn" type="button" data-action="play-day" data-day="${todayDay.day}">
        ${getPlayLabel(todayRec, 'Today’s Game')}
      </button>
      ${renderRoundNote(todayRec)}
      ${username ? `<p class="muted home-play-note home-login">Logged in as <strong>${escapeHtml(username)}</strong></p>` : ''}
      ${note ? `<p class="muted home-play-note">${escapeHtml(note)}</p>` : ''}
      <button type="button" class="home-how-link" data-open="how-to-play">New here? How to Play</button>
    </section>
    ${
      testCount
        ? `<button class="btn btn-secondary home-test-btn" type="button" data-action="show-lookup">
      Questions and Test Mode (${testCount})
    </button>
    <button class="btn btn-secondary home-test-btn" type="button" data-action="show-totals">Player Totals</button>`
        : ''
    }
    <p class="home-totals">
      ${
        isTotalsOn
          ? 'Your results are added to anonymous totals, to help improve the questions.'
          : 'Your results aren’t added to the anonymous totals.'
      }
      <button type="button" class="home-footer-link" data-action="switch-totals" data-on="${!isTotalsOn}">Turn ${isTotalsOn ? 'off' : 'on'}</button>
    </p>
    <p class="home-footer">
      <a href="privacy.html" class="home-footer-link">Privacy</a>
      <button type="button" class="home-footer-link" data-open="report">Report a bug</button>
    </p>
    <p class="home-copyright">© 2026 Obsurd. All rights reserved.</p>
  `;
}

export const renderPageHeader = (title) => `
  <header class="stats-header">
    <button type="button" class="stats-back-btn" data-action="go-home">← Back</button>
    <h2 class="stats-title">${title}</h2>
    <span class="stats-header-spacer" aria-hidden="true"></span>
  </header>`;

/** Switches between the player's own collection and the leaderboard. */
export const renderDiscoveryTabs = (current) => `
  <div class="leaderboard-toggle" role="group" aria-label="Show">
    <button type="button" data-action="show-collection" aria-pressed="${current === 'collection'}">My collection</button>
    <button type="button" data-action="show-discovery-board" aria-pressed="${current === 'board'}">Leaderboard</button>
  </div>`;

// A function because STATS_DISCOVERY_META is set further down this file
const DISCOVERY_TIERS = () => [...STATS_DISCOVERY_META].reverse();
const DISCOVERY_PAGE_SIZE = 15;
const DISCOVERY_SORTS = {
  newest: { label: 'Newest first', compare: (a, b) => b.day - a.day },
  fewest: { label: 'Fewest found', compare: (a, b) => a.total - b.total || b.day - a.day },
  most: { label: 'Most found', compare: (a, b) => b.total - a.total || b.day - a.day }
};

export const DEFAULT_DISCOVERY_FILTERS = { type: '', strand: '', rarity: '', sort: 'newest', limit: DISCOVERY_PAGE_SIZE };

const countOf = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The questions a player has met, with how many answers they have found at each rarity. */
function getDiscoveryRows({ stats, days, questionMap }) {
  const lastPlayed = new Map();
  for (const { day, questions } of days) {
    if (stats.days[day]?.completed) questions.forEach((id) => lastPlayed.set(id, day));
  }
  return [...new Set([...lastPlayed.keys(), ...Object.keys(stats.foundAnswers)])]
    .map((id) => {
      const question = questionMap.get(id);
      const counts = {};
      for (const { key } of STATS_DISCOVERY_META) counts[key] = stats.foundAnswers[id]?.[key]?.length || 0;
      const reached = {};
      let isBeaten = false;
      for (const { key } of STATS_DISCOVERY_META) {
        reached[key] = counts[key] > 0 || isBeaten;
        // Clean Sweep only keeps the best rarity, so reaching one also ticks off those below it
        isBeaten ||= question?.type === 'clean_sweep' && reached[key];
      }
      return {
        question,
        type: question && (QUESTION_TYPE_LABELS[question.type] || question.typeLabel),
        counts,
        reached,
        total: Object.values(counts).reduce((a, b) => a + b, 0),
        day: lastPlayed.get(id) ?? 0
      };
    })
    .filter(({ question, total, day }) => question && (total || day));
}

/**
 * Lists the questions a player has met, with filters. It never shows the answers found,
 * because questions come round again.
 */
export function renderDiscoveries({ stats, days, questionMap, filters = DEFAULT_DISCOVERY_FILTERS }) {
  const rows = getDiscoveryRows({ stats, days, questionMap });
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const option = (value, label, selected) =>
    `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  // Keeps the chosen value listed, so a filter never works without being shown
  const listOptions = (key, get, allLabel) =>
    option('', allLabel, filters[key]) +
    [...new Set([...rows.map(get), filters[key]])].filter(Boolean).sort()
      .map((value) => option(value, value, filters[key])).join('');
  const rarityOptions = (group, prefix, word) =>
    `<optgroup label="${group}">${DISCOVERY_TIERS()
      .map(({ key, label }) => option(`${prefix}:${key}`, `${word} ${label}`, filters.rarity)).join('')}</optgroup>`;
  const select = (key, label, options) =>
    `<label>${label}<select data-discovery-filter="${key}">${options}</select></label>`;

  return `
    <div class="stats-page discoveries-page">
      ${renderPageHeader('Discoveries')}
      ${renderDiscoveryTabs('collection')}
      <section class="stats-card discoveries-intro">
        ${
          rows.length
            ? `<p><strong>${countOf(total, 'answer')} found</strong> across ${countOf(rows.length, 'question')}.</p>
               <p class="discovery-place"></p>
               <p class="muted">A “?” means you haven’t found an answer at that rarity yet.</p>
               <div class="discovery-filters">
                 ${select('type', 'Question type', listOptions('type', ({ type }) => type, 'All types'))}
                 ${select('strand', 'Topic', listOptions('strand', ({ question }) => question.strand, 'All topics'))}
                 ${select('rarity', 'Rarity', option('', 'Any', filters.rarity) + rarityOptions('Still missing', 'missing', 'No') + rarityOptions('Already found', 'found', 'Has'))}
                 ${select('sort', 'Order', Object.entries(DISCOVERY_SORTS).map(([key, { label }]) => option(key, label, filters.sort)).join(''))}
               </div>`
            : '<p>Play a game to start your collection.</p>'
        }
      </section>
      <div id="discovery-results" class="discovery-results">
        ${rows.length ? renderDiscoveryResults({ stats, days, questionMap, filters }) : ''}
      </div>
    </div>`;
}

export function renderDiscoveryResults({ stats, days, questionMap, filters }) {
  const [state, tier] = filters.rarity.split(':');
  const matches = getDiscoveryRows({ stats, days, questionMap })
    .filter(({ type, question, reached }) =>
      (!filters.type || type === filters.type) &&
      (!filters.strand || question.strand === filters.strand) &&
      (!tier || (state === 'found') === reached[tier]))
    .sort(DISCOVERY_SORTS[filters.sort].compare);
  const isFiltered = Boolean(filters.type || filters.strand || filters.rarity);

  return `
    <div class="discovery-count">
      <span role="status">${matches.length ? `Showing ${Math.min(filters.limit, matches.length)} of ${countOf(matches.length, 'question')}` : 'No questions match these filters.'}</span>
      ${isFiltered ? '<button type="button" class="stats-link-btn" data-action="clear-discovery-filters">Clear filters</button>' : ''}
    </div>
    ${matches
      .slice(0, filters.limit)
      .map(
        ({ question, type, counts, reached }) => `
          <section class="stats-card discovery-card">
            <p class="discovery-type">${escapeHtml(type)}</p>
            <h3>${renderQuestionPrompt(question)}</h3>
            <ul class="discovery-tiers">
              ${DISCOVERY_TIERS()
                .map(
                  ({ key, label }) =>
                    `<li class="is-${key} ${reached[key] ? '' : 'is-missing'}"><strong>${!reached[key] ? '?' : question.type === 'clean_sweep' ? '✓' : counts[key]}</strong>${label}</li>`
                )
                .join('')}
            </ul>
          </section>`
      )
      .join('')}
    ${matches.length > filters.limit ? '<button type="button" class="btn btn-secondary" data-action="more-discoveries">Show more</button>' : ''}`;
}

/** Adds what a prompt leaves to the rest of the question, such as the rack letters or Venn labels. */
/** The prompt, with the letters, circles or numbers that go with it. */
export function renderQuestionPrompt(question) {
  if (question.type === 'number_rack') {
    return `Make ${escapeHtml(question.targetDisplay)} using ${question.numbers.map(escapeHtml).join(', ')}`;
  }
  const prompt = formatMathHtml(question.prompt);
  const extra = question.type === 'letter_rack' ? question.rack.map(escapeHtml).join(' ')
    : question.type === 'venn' ? [question.leftLabel, question.rightLabel, question.thirdLabel].filter(Boolean).map(formatMathHtml).join(question.exactlyTwo ? ' <em>·</em> ' : ' <em>and</em> ')
    : question.outline ? formatMathHtml(question.outline)
    : '';
  return extra ? `${prompt}<small>${extra}</small>` : prompt;
}

const formatDate = (date, options) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00Z`));
const getMonth = (entry) => entry.date.slice(0, 7);

/** The newest day in the month that is `step` months of games away from this day, or null. */
export function getMonthJump(previousDays, day, step) {
  const months = [...new Set(previousDays.map(getMonth))].sort();
  const current = getMonth(previousDays.find((entry) => entry.day === day));
  const target = months[months.indexOf(current) + step];
  const inMonth = previousDays.filter((entry) => getMonth(entry) === target);
  return inMonth.length ? Math.max(...inMonth.map((entry) => entry.day)) : null;
}

/** One month of days, starting on a Monday. Days with a game can be tapped. */
function renderCalendar({ stats, previousDays, selected, today, maxRoundScore }) {
  const month = getMonth(selected);
  const byDate = new Map(previousDays.map((entry) => [entry.date, entry]));
  const first = new Date(`${month}-01T00:00:00Z`);
  const blanks = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const inMonth = previousDays.filter((entry) => getMonth(entry) === month);
  const played = inMonth.filter((entry) => stats.days?.[entry.day]?.completed).length;

  // Weeks that haven't started yet are left off, so the Play button stays near the top
  const lastDate = [today, ...inMonth.map((entry) => entry.date)].filter((date) => date.startsWith(month)).sort().at(-1);
  const isFinished = today.slice(0, 7) > month;
  const weeks = Math.ceil((blanks + Number(lastDate.slice(8))) / 7);
  const shown = isFinished ? length : Math.min(length, weeks * 7 - blanks);

  const cells = Array.from({ length: shown }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    const entry = byDate.get(date);
    if (!entry) {
      const isToday = date === today;
      return `<span class="cal-day is-empty ${isToday ? 'is-today' : ''}"><b>${i + 1}</b>${isToday ? '<small>Today</small>' : ''}</span>`;
    }
    const rec = stats.days?.[entry.day];
    const [state, mark, label] = rec?.completed
      ? ['is-played', rec.bestScore, `best score ${rec.bestScore} out of ${maxRoundScore}`]
      : rec ? ['is-started', '…', 'started'] : ['', '–', 'not played'];
    return `<button
      type="button"
      class="cal-day ${state}"
      data-action="archive-day"
      data-day="${entry.day}"
      aria-pressed="${entry === selected}"
      aria-label="${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, Day ${entry.day}, ${label}"
    ><b>${i + 1}</b><small>${mark}</small></button>`;
  }).join('');

  const renderArrow = (step, arrow, label) =>
    `<button type="button" class="cal-arrow" data-action="archive-month" data-step="${step}" aria-label="${label}" ${
      getMonthJump(previousDays, selected.day, step) === null ? 'disabled' : ''
    }>${arrow}</button>`;

  return `
    <div class="cal-head">
      ${renderArrow(-1, '◀&#xFE0E;', 'Earlier month')}
      <div aria-live="polite">
        <strong>${formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</strong>
        <span>${played} of ${inMonth.length} played</span>
      </div>
      ${renderArrow(1, '▶&#xFE0E;', 'Later month')}
    </div>
    <div class="cal-grid">
      ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name) => `<span class="cal-name" aria-hidden="true">${name}</span>`).join('')}
      ${'<span></span>'.repeat(blanks)}
      ${cells}
    </div>`;
}

/** The chosen day's cards and scores, like the homepage, with its Play button. */
function renderArchiveDay({ stats, entry, note, canAddGuest }) {
  const rec = stats.days?.[entry.day] || null;
  return `
    <div class="cal-detail">
      <h3>Day ${entry.day}<span>${formatDate(entry.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></h3>
      ${renderDayCards(entry, rec, true)}
      ${renderDayScores(rec, 'best score')}
      <button class="btn btn-primary" type="button" data-action="play-day" data-day="${entry.day}">
        ${getPlayLabel(rec, `Day ${entry.day}`)}
      </button>
      ${renderRoundNote(rec)}
      ${note ? `<p class="muted home-play-note">${escapeHtml(note)}</p>` : ''}
      ${canAddGuest ? '<button class="btn btn-secondary" type="button" data-action="offer-merge">Add the guest score to my account</button>' : ''}
    </div>`;
}

/** Previous Days: a month at a time, opening on `selectedDay` or the newest one. */
export function renderArchive({ stats, previousDays, selectedDay = null, today = '', maxRoundScore, getNote = () => '', canAddGuestDay = () => false }) {
  const newest = previousDays.reduce((best, entry) => (!best || entry.day > best.day ? entry : best), null);
  const selected = previousDays.find((entry) => entry.day === selectedDay) ?? newest;

  return `
    <section class="card">
      <div class="archive-page-header">
        <span class="q-type-tag" style="margin-bottom:0.4rem;">Archive</span>
        <h2 style="margin:0 0 0.25rem;">Previous Days</h2>
        <p class="muted" style="margin:0; font-size:0.9rem;">
          Tap a day to play it. Green days show your best score.
        </p>
      </div>
      ${selected
        ? renderCalendar({ stats, previousDays, selected, today, maxRoundScore }) +
          renderArchiveDay({ stats, entry: selected, note: getNote(selected), canAddGuest: canAddGuestDay(selected) })
        : '<p class="muted" style="margin:1rem 0;">No previous days available yet.</p>'}
      <button class="btn btn-secondary" type="button" data-action="go-home">
        Return Home
      </button>
    </section>
  `;
}

/* =========================================
   3. Question Mechanics, Lead-In Veil & Venn Diagram
   ========================================= */
/** How long the countdown before a question lasts. Questions with a lot to read have longer. */
export const getLeadInSeconds = (question) => question?.leadIn ?? 5;

function renderLeadInStage(innerHtml, { compact = false, seconds = 5 } = {}) {
  const radius = 34;
  const circumference = (2 * Math.PI * radius).toFixed(2);

  return `
    <div class="leadin-stage is-veiled${compact ? ' leadin-stage--compact' : ''}" id="leadin-stage">
      <div class="leadin-content" id="leadin-content" aria-hidden="true">
        ${innerHtml}
      </div>
      <div
        class="leadin-veil"
        id="leadin-veil"
        data-action="skip-leadin"
        role="button"
        tabindex="0"
        aria-label="${seconds} second countdown. Tap to start immediately."
      >
        <div class="leadin-ring-wrap" aria-hidden="true">
          <svg class="leadin-ring-svg" viewBox="0 0 80 80">
            <circle class="leadin-ring-track" cx="40" cy="40" r="${radius}" />
            <circle
              class="leadin-ring-progress"
              id="leadin-ring-progress"
              cx="40"
              cy="40"
              r="${radius}"
              stroke-dasharray="${circumference}"
              stroke-dashoffset="0"
            />
          </svg>
          <span class="leadin-count" id="leadin-count">${seconds}</span>
        </div>
        <span class="leadin-skip-pill">Tap to start</span>
      </div>
    </div>
  `;
}

/** Three circles, with either the middle shaded or the three parts where exactly two overlap. */
function renderTripleVenn(isExactlyTwo) {
  const parts = isExactlyTwo
    ? [
        ['M160 26.09A62 62 0 0 1 179.02 82.69A62 62 0 0 0 140.98 82.69A62 62 0 0 1 160 26.09Z', 160, 64],
        ['M140.98 82.69A62 62 0 0 0 160 117.31A62 62 0 0 1 98.98 130.71A62 62 0 0 1 140.98 82.69Z', 122, 116],
        ['M179.02 82.69A62 62 0 0 1 160 117.31A62 62 0 0 0 221.02 130.71A62 62 0 0 0 179.02 82.69Z', 198, 116]
      ]
    : [['M140.98 82.69A62 62 0 0 1 179.02 82.69A62 62 0 0 1 160 117.31A62 62 0 0 1 140.98 82.69Z', 160, 100]];
  return `
      <svg class="venn-svg is-triple" viewBox="52 6 216 200" role="img" aria-label="Three overlapping circles, with ${isExactlyTwo ? 'the parts inside exactly two of them' : 'the middle part, inside all three,'} shaded">
        <circle class="venn-circle" cx="118" cy="71.7" r="62" />
        <circle class="venn-circle" cx="202" cy="71.7" r="62" />
        <circle class="venn-circle" cx="160" cy="141.7" r="62" />
        ${parts.map(([d]) => `<path class="venn-lens" d="${d}" />`).join('')}
        ${parts.map(([, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" fill="#ffffff" font-size="17" font-weight="800">?</text>`).join('')}
      </svg>`;
}

function renderVennDiagram({ leftLabel, rightLabel, thirdLabel, exactlyTwo }) {
  return `
    <div class="venn-headers">
      <div class="venn-header-col">${formatMathHtml(leftLabel)}</div>
      <div class="venn-header-col">${formatMathHtml(rightLabel)}</div>
    </div>
    <div class="venn-wrap">
      ${thirdLabel ? renderTripleVenn(exactlyTwo) : `<svg class="venn-svg" viewBox="0 0 320 148" role="img" aria-label="Venn diagram intersection">
        <circle class="venn-circle" cx="116" cy="74" r="64" />
        <circle class="venn-circle" cx="204" cy="74" r="64" />
        <path class="venn-lens" d="M 160 27.52 A 64 64 0 0 1 160 120.48 A 64 64 0 0 1 160 27.52 Z" />
        <text x="160" y="80" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="800">?</text>
      </svg>`}
    </div>
    ${thirdLabel ? `<div class="venn-header-col venn-third">${formatMathHtml(thirdLabel)}</div>` : ''}
  `;
}

function formatGridTileHtml(rawHtml) {
  const str = String(rawHtml ?? '').trim();
  if (/<svg[\s>]/i.test(str) || /<img[\s>]/i.test(str)) {
    return str;
  }
  if (!str.includes('$') && !/[a-zA-Z]{2,}/.test(str)) {
    const katexReady = str.replace(/(^|[^\\])%/g, '$1\\%');
    return formatMathHtml(`$${katexReady}$`);
  }
  const html = formatMathHtml(str);
  // Two lines need a wrapper, or the break between two pieces of maths is ignored
  return html.includes('<br>') ? `<span>${html}</span>` : html;
}

function renderGridHunt(tiles) {
  const buttons = tiles
    .map(
      (tile, idx) => `
        <button
          type="button"
          class="grid-tile"
          data-action="select-tile"
          data-index="${idx}"
        ><span class="grid-tile-inner">${formatGridTileHtml(tile.html)}</span></button>
      `
    )
    .join('');

  return `
    <div class="grid-hunt" id="grid-hunt">${buttons}</div>
    <button
      class="btn btn-primary"
      type="button"
      id="submit-btn"
      data-action="submit-answer"
      disabled
      style="margin-top:0.85rem;"
    >
      Lock in answer
    </button>
  `;
}

/* =========================================
   3b. Visual Grid Hunt: SVG Tile Generators & Dealer (3x4 = 12 Tiles)
   ========================================= */
function roundCoord(n) {
  return Number(n.toFixed(2));
}

/**
 * 1. Polygon SVG Tile Generator
 * Supports regular/irregular polygons, concave indentations, rotation, and equal-side tick marks.
 */
export function generatePolygonTileSvg(spec = {}) {
  const sides = Math.max(3, Math.min(12, Number(spec.sides) || 4));
  const regular = spec.regular !== false;
  const concave = Boolean(spec.concave);
  const rotationDeg = Number(spec.rotation) || 0;
  const showTicks = Boolean(spec.showTicks);
  const cx = 60;
  const cy = 60;
  const baseR = 40;

  const pts = [];
  const tickMarks = [];

  for (let i = 0; i < sides; i++) {
    const baseAngle = -Math.PI / 2 + (2 * Math.PI * i) / sides + (rotationDeg * Math.PI) / 180;
    const angleJitter = regular ? 0 : Math.sin(i * 2.3 + sides) * 0.16;
    const radiusScale = concave && i === 0
      ? 0.42
      : regular
        ? 1
        : 0.72 + 0.28 * Math.abs(Math.cos(i * 1.9 + 0.7));

    const r = baseR * radiusScale;
    const theta = baseAngle + angleJitter;
    pts.push([roundCoord(cx + r * Math.cos(theta)), roundCoord(cy + r * Math.sin(theta))]);
  }

  if (showTicks && regular && !concave) {
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 4;
      const ny = (dx / len) * 4;
      tickMarks.push(
        `<line x1="${roundCoord(mx - nx)}" y1="${roundCoord(my - ny)}" x2="${roundCoord(mx + nx)}" y2="${roundCoord(my + ny)}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />`
      );
    }
  }

  const pointsAttr = pts.map(([x, y]) => `${x},${y}`).join(' ');

  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      <polygon
        points="${pointsAttr}"
        fill="rgba(99, 102, 241, 0.16)"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      ${tickMarks.join('')}
    </svg>
  `;
}

/**
 * 2. Angle & Parallel-Lines SVG Tile Generator
 * Supports basic angles (acute, right, obtuse, reflex), straight-line angles, and parallel-line transversals.
 */
export function generateAngleTileSvg(spec = {}) {
  const variant = spec.variant || 'ray';
  const degrees = Math.max(10, Math.min(350, Number(spec.degrees) || 60));
  const showLabel = spec.showLabel !== false;

  if (variant === 'parallel') {
    const relation = spec.relation || 'alternate';
    const secondArc =
      relation === 'corresponding'
        ? '<path d="M 65 40 A 14 14 0 0 0 58 28" fill="none" stroke="#f59e0b" stroke-width="2.4" />'
        : relation === 'cointerior'
          ? '<path d="M 65 40 A 14 14 0 0 1 56 52" fill="none" stroke="#f59e0b" stroke-width="2.4" />'
          : '<path d="M 41 40 A 14 14 0 0 1 48 52" fill="none" stroke="#f59e0b" stroke-width="2.4" />';

    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="14" y1="40" x2="106" y2="40" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" />
        <line x1="14" y1="82" x2="106" y2="82" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" />
        <polyline points="26,36 33,40 26,44" fill="none" stroke="currentColor" stroke-width="2" />
        <polyline points="26,78 33,82 26,86" fill="none" stroke="currentColor" stroke-width="2" />
        <line x1="34" y1="104" x2="84" y2="18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        <path d="M 61 82 A 14 14 0 0 0 54 70" fill="none" stroke="#6366f1" stroke-width="2.4" />
        ${secondArc}
      </svg>
    `;
  }

  if (variant === 'straight') {
    const rad = (degrees * Math.PI) / 180;
    const vx = 60;
    const vy = 78;
    const rayX = roundCoord(vx + 44 * Math.cos(rad));
    const rayY = roundCoord(vy - 44 * Math.sin(rad));
    const arcX = roundCoord(vx + 16 * Math.cos(rad));
    const arcY = roundCoord(vy - 16 * Math.sin(rad));

    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="14" y1="${vy}" x2="106" y2="${vy}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        <line x1="${vx}" y1="${vy}" x2="${rayX}" y2="${rayY}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        <path d="M ${vx + 16} ${vy} A 16 16 0 0 0 ${arcX} ${arcY}" fill="none" stroke="#6366f1" stroke-width="2.2" />
        ${showLabel ? `<text x="60" y="34" text-anchor="middle" fill="currentColor" font-size="13" font-weight="700">${degrees}°</text>` : ''}
      </svg>
    `;
  }

  // Default: two rays from vertex
  const vx = 34;
  const vy = 84;
  const armLen = 58;
  const rad = (degrees * Math.PI) / 180;
  const x2 = roundCoord(vx + armLen * Math.cos(rad));
  const y2 = roundCoord(vy - armLen * Math.sin(rad));

  let markerHtml = '';
  if (Math.abs(degrees - 90) < 0.5) {
    markerHtml = `<polyline points="${vx + 13},${vy} ${vx + 13},${vy - 13} ${vx},${vy - 13}" fill="none" stroke="#6366f1" stroke-width="2.2" />`;
  } else {
    const r = 17;
    const ax = roundCoord(vx + r * Math.cos(rad));
    const ay = roundCoord(vy - r * Math.sin(rad));
    const largeArc = degrees > 180 ? 1 : 0;
    const sweep = degrees > 180 ? 1 : 0;
    markerHtml = `<path d="M ${vx + r} ${vy} A ${r} ${r} 0 ${largeArc} ${sweep} ${ax} ${ay}" fill="none" stroke="#6366f1" stroke-width="2.3" />`;
  }

  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      <line x1="${vx}" y1="${vy}" x2="${vx + armLen}" y2="${vy}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
      <line x1="${vx}" y1="${vy}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
      ${markerHtml}
      ${showLabel ? `<text x="68" y="30" text-anchor="middle" fill="currentColor" font-size="13" font-weight="700">${degrees}°</text>` : ''}
    </svg>
  `;
}

/**
 * 3. Fraction / Shaded Model SVG Tile Generator
 * Supports circle sector models and rows x cols rectangular grid models.
 */
export function generateFractionTileSvg(spec = {}) {
  const model = spec.model || 'circle';
  const denominator = Math.max(1, Math.min(24, Number(spec.denominator) || 4));
  const numerator = Math.max(0, Math.min(denominator, Number(spec.numerator) ?? 1));
  const shadedSet = new Set(
    Array.isArray(spec.shadedIndices)
      ? spec.shadedIndices
      : Array.from({ length: numerator }, (_, idx) => idx)
  );

  if (model === 'grid') {
    const cols = Math.max(1, Number(spec.cols) || Math.min(5, denominator));
    const rows = Math.max(1, Number(spec.rows) || Math.ceil(denominator / cols));
    const totalCells = rows * cols;
    const padX = 16;
    const padY = 24;
    const gridW = 88;
    const gridH = 72;
    const cellW = gridW / cols;
    const cellH = gridH / rows;
    const rects = [];

    for (let idx = 0; idx < totalCells; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const isShaded = shadedSet.has(idx);
      rects.push(`
        <rect
          x="${roundCoord(padX + c * cellW)}"
          y="${roundCoord(padY + r * cellH)}"
          width="${roundCoord(cellW)}"
          height="${roundCoord(cellH)}"
          fill="${isShaded ? 'rgba(99, 102, 241, 0.55)' : 'transparent'}"
          stroke="currentColor"
          stroke-width="2"
        />
      `);
    }

    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        ${rects.join('')}
      </svg>
    `;
  }

  // Default: circle sector model
  const cx = 60;
  const cy = 60;
  const r = 42;

  if (denominator === 1) {
    const isShaded = shadedSet.has(0);
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle
          cx="${cx}"
          cy="${cy}"
          r="${r}"
          fill="${isShaded ? 'rgba(99, 102, 241, 0.55)' : 'transparent'}"
          stroke="currentColor"
          stroke-width="2.4"
        />
      </svg>
    `;
  }

  const slices = [];
  for (let i = 0; i < denominator; i++) {
    const a1 = -Math.PI / 2 + (2 * Math.PI * i) / denominator;
    const a2 = -Math.PI / 2 + (2 * Math.PI * (i + 1)) / denominator;
    const x1 = roundCoord(cx + r * Math.cos(a1));
    const y1 = roundCoord(cy + r * Math.sin(a1));
    const x2 = roundCoord(cx + r * Math.cos(a2));
    const y2 = roundCoord(cy + r * Math.sin(a2));
    const largeArc = 2 * Math.PI / denominator > Math.PI ? 1 : 0;
    const isShaded = shadedSet.has(i);

    slices.push(`
      <path
        d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z"
        fill="${isShaded ? 'rgba(99, 102, 241, 0.55)' : 'transparent'}"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
      />
    `);
  }

  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      ${slices.join('')}
    </svg>
  `;
}

/**
 * 4. Coordinate Graph SVG Tile Generator
 * Plots linear, quadratic, cubic, reciprocal, exponential, and circle equations on 4-quadrant axes.
 */
export function generateGraphTileSvg(spec = {}) {
  const fn = (spec.fn || 'linear').toLowerCase();
  const showGrid = Boolean(spec.showGrid);
  const cx = 60;
  const cy = 60;
  const scale = 9; // 1 math unit = 9px (-5 to +5 range across 15..105)

  const gridLines = showGrid
    ? [-4, -2, 2, 4]
        .map((u) => {
          const pos = cx + u * scale;
          return `
            <line x1="${pos}" y1="15" x2="${pos}" y2="105" stroke="currentColor" stroke-opacity="0.14" stroke-width="1" />
            <line x1="15" y1="${pos}" x2="105" y2="${pos}" stroke="currentColor" stroke-opacity="0.14" stroke-width="1" />
          `;
        })
        .join('')
    : '';

  const buildPath = (xMin, xMax, step, evalFn) => {
    const pts = [];
    for (let x = xMin; x <= xMax + 1e-6; x += step) {
      const y = evalFn(x);
      if (!Number.isFinite(y) || Math.abs(y) > 5.2) continue;
      const px = roundCoord(cx + x * scale);
      const py = roundCoord(cy - y * scale);
      pts.push(`${pts.length === 0 ? 'M' : 'L'} ${px} ${py}`);
    }
    return pts.join(' ');
  };

  let curveHtml = '';

  if (fn === 'circle') {
    const rPx = Math.min(44, Math.max(8, (Number(spec.r) || 3) * scale));
    curveHtml = `<circle cx="${cx}" cy="${cy}" r="${roundCoord(rPx)}" fill="none" stroke="#6366f1" stroke-width="2.6" />`;
  } else if (fn === 'reciprocal') {
    const k = Number(spec.k ?? 2.5);
    const negBranch = buildPath(-5, -0.35, 0.15, (x) => k / x);
    const posBranch = buildPath(0.35, 5, 0.15, (x) => k / x);
    curveHtml = `
      <path d="${negBranch}" fill="none" stroke="#6366f1" stroke-width="2.6" stroke-linecap="round" />
      <path d="${posBranch}" fill="none" stroke="#6366f1" stroke-width="2.6" stroke-linecap="round" />
    `;
  } else {
    const d = buildPath(-5, 5, 0.2, (x) => {
      if (fn === 'quadratic') {
        const a = Number(spec.a ?? 0.45);
        const b = Number(spec.b ?? 0);
        const c = Number(spec.c ?? -1);
        return a * x * x + b * x + c;
      }
      if (fn === 'cubic') {
        const a = Number(spec.a ?? 0.18);
        const c = Number(spec.c ?? 0);
        return a * x * x * x + c;
      }
      if (fn === 'exponential') {
        const a = Number(spec.a ?? 1);
        const b = Number(spec.b ?? 1.6);
        return a * Math.pow(b, x);
      }
      // Default: linear y = mx + c
      const m = Number(spec.m ?? 1);
      const c = Number(spec.c ?? 0);
      return m * x + c;
    });
    curveHtml = `<path d="${d}" fill="none" stroke="#6366f1" stroke-width="2.6" stroke-linecap="round" />`;
  }

  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      ${gridLines}
      <line x1="14" y1="${cy}" x2="106" y2="${cy}" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.65" />
      <line x1="${cx}" y1="14" x2="${cx}" y2="106" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.65" />
      ${curveHtml}
    </svg>
  `;
}

/**
 * 5. Transformations & Symmetry SVG Tile Generator
 * Renders reflection, rotation, translation, and enlargement diagrams.
 */
export function generateSymmetryTileSvg(spec = {}) {
  const mode = (spec.mode || 'reflection').toLowerCase();

  if (mode === 'rotation') {
    const angle = Number(spec.angle) || 90;
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="16" y1="60" x2="104" y2="60" stroke="currentColor" stroke-opacity="0.25" stroke-width="1.3" />
        <line x1="60" y1="16" x2="60" y2="104" stroke="currentColor" stroke-opacity="0.25" stroke-width="1.3" />
        <polygon points="68,24 92,24 68,48" fill="rgba(99, 102, 241, 0.25)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <g transform="rotate(${angle} 60 60)">
          <polygon points="68,24 92,24 68,48" fill="rgba(245, 158, 11, 0.3)" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="3 2" stroke-linejoin="round" />
        </g>
        <circle cx="60" cy="60" r="3.5" fill="currentColor" />
      </svg>
    `;
  }

  if (mode === 'translation') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <polygon points="22,68 46,68 22,92" fill="rgba(99, 102, 241, 0.25)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polygon points="66,28 90,28 66,52" fill="rgba(245, 158, 11, 0.3)" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="3 2" stroke-linejoin="round" />
        <line x1="36" y1="74" x2="72" y2="42" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 3" />
        <polyline points="65,42 73,41 71,49" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    `;
  }

  if (mode === 'enlargement') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="20" y1="96" x2="96" y2="24" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="3 3" />
        <line x1="20" y1="96" x2="96" y2="68" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="3 3" />
        <line x1="20" y1="96" x2="64" y2="24" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.4" stroke-dasharray="3 3" />
        <polygon points="42,60 58,60 58,76" fill="rgba(99, 102, 241, 0.28)" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
        <polygon points="64,24 96,24 96,56" fill="rgba(245, 158, 11, 0.28)" stroke="#f59e0b" stroke-width="2.2" stroke-linejoin="round" />
        <circle cx="20" cy="96" r="3.5" fill="currentColor" />
      </svg>
    `;
  }

  // Default: reflection across vertical or diagonal mirror line
  const axis = (spec.axis || 'y').toLowerCase();
  if (axis === 'diag') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="20" y1="100" x2="100" y2="20" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 3" />
        <polygon points="28,32 54,32 28,58" fill="rgba(99, 102, 241, 0.25)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polygon points="88,92 88,66 62,92" fill="rgba(245, 158, 11, 0.3)" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="3 2" stroke-linejoin="round" />
      </svg>
    `;
  }

  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      <line x1="60" y1="16" x2="60" y2="104" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 3" />
      <polygon points="24,38 48,50 48,82 24,72" fill="rgba(99, 102, 241, 0.25)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
      <polygon points="96,38 72,50 72,82 96,72" fill="rgba(245, 158, 11, 0.3)" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="3 2" stroke-linejoin="round" />
    </svg>
  `;
}

/**
 * 6. 3D Solids SVG Tile Generator
 * Renders cube, cuboid, triangular prism, cylinder, cone, square-based pyramid, and sphere.
 */
export function generateSolidTileSvg(spec = {}) {
  const solid = (spec.solid || 'cube').toLowerCase();

  if (solid === 'cylinder') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <ellipse cx="60" cy="30" rx="28" ry="10" fill="rgba(99, 102, 241, 0.22)" stroke="currentColor" stroke-width="2.2" />
        <line x1="32" y1="30" x2="32" y2="88" stroke="currentColor" stroke-width="2.2" />
        <line x1="88" y1="30" x2="88" y2="88" stroke="currentColor" stroke-width="2.2" />
        <path d="M 32 88 A 28 10 0 0 0 88 88" fill="none" stroke="currentColor" stroke-width="2.2" />
        <path d="M 32 88 A 28 10 0 0 1 88 88" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
      </svg>
    `;
  }

  if (solid === 'cone') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <line x1="60" y1="22" x2="30" y2="88" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        <line x1="60" y1="22" x2="90" y2="88" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        <path d="M 30 88 A 30 10 0 0 0 90 88" fill="rgba(99, 102, 241, 0.16)" stroke="currentColor" stroke-width="2.2" />
        <path d="M 30 88 A 30 10 0 0 1 90 88" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
      </svg>
    `;
  }

  if (solid === 'pyramid') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <polygon points="60,22 26,84 68,96" fill="rgba(99, 102, 241, 0.2)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polygon points="60,22 68,96 94,76" fill="rgba(99, 102, 241, 0.1)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <line x1="26" y1="84" x2="54" y2="68" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
        <line x1="54" y1="68" x2="94" y2="76" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
        <line x1="60" y1="22" x2="54" y2="68" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
      </svg>
    `;
  }

  if (solid === 'prism') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <polygon points="24,86 44,44 64,86" fill="rgba(99, 102, 241, 0.22)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polyline points="44,44 82,30 100,72 64,86" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <line x1="24" y1="86" x2="62" y2="72" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
        <line x1="82" y1="30" x2="62" y2="72" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
        <line x1="62" y1="72" x2="100" y2="72" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" stroke-opacity="0.6" />
      </svg>
    `;
  }

  if (solid === 'sphere') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="38" fill="rgba(99, 102, 241, 0.16)" stroke="currentColor" stroke-width="2.3" />
        <path d="M 22 60 A 38 12 0 0 0 98 60" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M 22 60 A 38 12 0 0 1 98 60" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 3" stroke-opacity="0.55" />
      </svg>
    `;
  }

  if (solid === 'cuboid') {
    return `
      <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
        <rect x="20" y="48" width="60" height="44" fill="rgba(99, 102, 241, 0.2)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polygon points="20,48 42,30 102,30 80,48" fill="rgba(99, 102, 241, 0.12)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
        <polygon points="80,48 102,30 102,74 80,92" fill="rgba(99, 102, 241, 0.08)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
      </svg>
    `;
  }

  // Default: cube
  return `
    <svg class="visual-tile-svg" viewBox="0 0 120 120" aria-hidden="true">
      <rect x="26" y="44" width="48" height="48" fill="rgba(99, 102, 241, 0.2)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
      <polygon points="26,44 46,26 94,26 74,44" fill="rgba(99, 102, 241, 0.12)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
      <polygon points="74,44 94,26 94,74 74,92" fill="rgba(99, 102, 241, 0.08)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
    </svg>
  `;
}

function renderVisualTileSvg(tile = {}, version = undefined) {
  if (typeof tile.svg === 'string' && /<svg[\s>]/i.test(tile.svg)) {
    return tile.svg.trim();
  }
  if (typeof tile.html === 'string' && /<svg[\s>]/i.test(tile.html)) {
    return tile.html.trim();
  }
  if (typeof tile.archetype === 'string' && tile.archetype.trim().length > 0) {
    const resolvedVersion = version !== undefined ? version : (tile.archetypeVersion ?? 0);
    const generated = getTileSvg(tile, resolvedVersion);
    if (typeof generated === 'string' && generated.trim()) {
      return generated.trim();
    }
  }

  const spec = tile.visual || tile.params || tile;
  const kind = String(spec.type || spec.svgType || spec.generator || tile.svgType || '').toLowerCase();

  switch (kind) {
    case 'polygon':
    case 'shape':
      return generatePolygonTileSvg(spec);
    case 'angle':
    case 'angles':
      return generateAngleTileSvg(spec);
    case 'fraction':
    case 'shaded':
      return generateFractionTileSvg(spec);
    case 'graph':
    case 'function':
      return generateGraphTileSvg(spec);
    case 'symmetry':
    case 'transform':
    case 'transformation':
      return generateSymmetryTileSvg(spec);
    case 'solid':
    case '3d':
      return generateSolidTileSvg(spec);
    default:
      return generatePolygonTileSvg(spec);
  }
}

export function renderVisualTileSummary(tile = {}, version = undefined) {
  if (
    version !== undefined &&
    tile &&
    typeof tile.archetype === 'string' &&
    tile.archetype.trim().length > 0
  ) {
    const generated = getTileSvg(tile, version);
    if (typeof generated === 'string' && generated.trim()) {
      return generated.trim();
    }
  }
  return renderVisualTileSvg(tile, version).trim();
}

function getTileStratum(tile) {
  return (
    tile?.missGroup ||
    tile?.stratum ||
    tile?.missType ||
    tile?.group ||
    tile?.category ||
    tile?.family ||
    tile?.archetype ||
    ''
  );
}

function pickStratified(tiles, count) {
  if (!Array.isArray(tiles) || count <= 0) return [];
  if (tiles.length <= count) return shuffle(tiles);

  const buckets = new Map();
  let ungroupedIdx = 0;

  for (const tile of shuffle(tiles)) {
    const rawKey = String(getTileStratum(tile)).trim();
    const key = rawKey || `__ungrouped_${ungroupedIdx++}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(tile);
  }

  const picked = [];
  const bucketLists = shuffle([...buckets.values()]);

  // Round-robin across strata so distinct archetypes / miss groups are spread evenly
  let progressed = true;
  while (picked.length < count && progressed) {
    progressed = false;
    for (const bucket of bucketLists) {
      if (picked.length >= count) break;
      if (bucket.length > 0) {
        picked.push(bucket.pop());
        progressed = true;
      }
    }
  }

  return picked;
}

/** Deals misses by how hard they look, whatever the right tiles on the board look like. */
function pickMissesByLevel(misses, quota) {
  return REVIEW_TIERS.flatMap((level) =>
    shuffle(misses.filter((t) => t.camoRarity === level)).slice(0, quota[level])
  );
}

/** Deals the 16 tiles for a text Grid Hunt board. */
export function dealTextGrid(question) {
  const tiles = question.tiles || [];
  const hits = REVIEW_TIERS.flatMap((level) =>
    shuffle(tiles.filter((t) => t.rarity === level)).slice(0, TEXT_GRID_DEAL_QUOTA[level])
  );
  const misses = tiles.filter((t) => t.rarity === 'miss');
  return shuffle([...hits, ...pickMissesByLevel(misses, TEXT_GRID_MISS_QUOTA)]);
}

function hydrateVisualTile(question, tile) {
  if (!tile || typeof tile !== 'object') return tile;
  const versioned = { archetypeVersion: question.archetypeVersion ?? 0, ...tile };
  const svg = renderVisualTileSvg(versioned);
  return svg ? { ...versioned, svg } : versioned;
}

export const getTileKey = (tile) => String(tile?.id ?? tile?.html ?? tile?.label ?? '');

/** Rebuilds the exact grid dealt before a refresh, or returns null if a tile has gone. */
export function restoreGridTiles(question, keys) {
  if (!keys?.length || !Array.isArray(question?.tiles)) return null;
  const byKey = new Map(question.tiles.map((tile) => [getTileKey(tile), tile]));
  if (!keys.every((key) => byKey.has(key))) return null;
  const tiles = keys.map((key) => byKey.get(key));
  return question.type === 'visual_grid_hunt'
    ? tiles.map((tile) => hydrateVisualTile(question, tile))
    : tiles;
}

export function dealVisualGrid(question, gridSize = 12) {
  if (!question) return [];
  const cols = Number(question.gridCols) || 3;
  const rows = Number(question.gridRows) || 4;
  const targetSize = Number(question.gridSize) || cols * rows || gridSize || 12;
  const quota = question.dealQuota || VISUAL_DEAL_QUOTA;
  const hydrateTile = (tile) => hydrateVisualTile(question, tile);

  if (Array.isArray(question.tiles) && question.tiles.length > 0) {
    if (question.tiles.length <= targetSize) {
      return shuffle(question.tiles).map(hydrateTile);
    }

    const byRarity = {
      common: [],
      uncommon: [],
      rare: [],
      epic: [],
      mathillion: [],
      miss: []
    };

    for (const tile of question.tiles) {
      if (byRarity[tile.rarity]) {
        byRarity[tile.rarity].push(tile);
      }
    }

    const picked = [];
    const used = new Set();

    for (const [rarity, count] of Object.entries(quota)) {
      const chosen =
        rarity === 'miss' && !question.dealQuota && byRarity.miss.some((t) => t.camoRarity)
          ? pickMissesByLevel(byRarity.miss, VISUAL_MISS_QUOTA)
          : pickStratified(byRarity[rarity], count);
      for (const tile of chosen) {
        picked.push(tile);
        used.add(tile);
      }
    }

    if (picked.length < targetSize) {
      const remaining = pickStratified(
        question.tiles.filter((t) => !used.has(t)),
        targetSize - picked.length
      );
      picked.push(...remaining);
    }

    return shuffle(picked.slice(0, targetSize)).map(hydrateTile);
  }

  const pool = question.pool || question.tiers || question.answers;
  if (pool && typeof pool === 'object') {
    const picked = [];
    const leftovers = [];

    for (const tierKey of [...REVIEW_TIERS, 'miss']) {
      const entries = Array.isArray(pool[tierKey]) ? pool[tierKey] : [];
      const normalized = entries.map((item, idx) =>
        typeof item === 'object' && item !== null
          ? { id: `${tierKey}-${idx}`, rarity: tierKey, ...item }
          : { id: `${tierKey}-${idx}`, label: String(item), rarity: tierKey }
      );
      const take = Math.min(quota[tierKey] ?? 0, normalized.length);
      const chosen = pickStratified(normalized, take);
      const chosenSet = new Set(chosen);
      picked.push(...chosen);
      leftovers.push(...normalized.filter((t) => !chosenSet.has(t)));
    }

    if (picked.length < targetSize && leftovers.length > 0) {
      picked.push(...pickStratified(leftovers, targetSize - picked.length));
    }

    return shuffle(picked.slice(0, targetSize)).map(hydrateTile);
  }

  return [];
}

export function renderVisualGridHunt(tiles, question = {}) {
  const cols = Number(question.gridCols) || 3;
  const rows = Number(question.gridRows) || 4;

  const buttons = tiles
    .map((tile, idx) => {
      const svgHtml = renderVisualTileSvg(tile);
      const ariaText = tile.ariaLabel || tile.label || `Visual tile ${idx + 1}`;

      return `
        <button
          type="button"
          class="grid-tile visual-grid-tile"
          data-action="select-tile"
          data-index="${idx}"
          aria-label="${escapeHtml(ariaText)}"
        ><span class="grid-tile-inner visual-tile-inner"><span class="visual-tile-graphic" aria-hidden="true">${svgHtml}</span></span></button>
      `;
    })
    .join('');

  return `
    <div
      class="grid-hunt visual-grid-hunt"
      id="grid-hunt"
      data-cols="${cols}"
      data-rows="${rows}"
      style="grid-template-columns:repeat(${cols}, minmax(0, 1fr));"
    >${buttons}</div>
    <button
      class="btn btn-primary"
      type="button"
      id="submit-btn"
      data-action="submit-answer"
      disabled
      style="margin-top:0.85rem;"
    >
      Lock in answer
    </button>
  `;
}

function getKeypadEmptyPrompt(question) {
  if (question.placeholder) {
    return String(question.placeholder)
      .replace(/(?<![a-zA-Z])sqrt\(/g, '√(')
      .replace(/(?<![a-zA-Z])cbrt\(/g, '∛(');
  }

  if (question.type === 'dynamic_eval') {
    const isExpressionMode = question.inputMode === 'expression';
    const variable = question.targetVariable;
    if (isExpressionMode) {
      return variable
        ? `Build an expression with ${variable}…`
        : 'Build an expression…';
    }
    return `Build an equation with ${variable || 'x'}…`;
  }

  return 'Enter your answer…';
}

function renderMathKeypad(question) {
  const isFullSci =
    question.type === 'dynamic_eval' ||
    ['math', 'expression', 'equation'].includes(question.inputMode);
  const keySet = isFullSci ? SCI_KEYS : FRACTION_MATH_KEYS;
  const emptyPrompt = getKeypadEmptyPrompt(question);
  const submitLabel = question.type === 'dynamic_eval'
    ? 'Lock in answer'
    : 'Submit Answer';

  const banned = Array.isArray(question.bannedOps) ? question.bannedOps : [];
  const isBanned = (key) => banned.includes(key === '×' ? '*' : key);

  const buttons = keySet.map(
    (item) => `
      <button
        type="button"
        ${isBanned(item.key) ? 'disabled data-banned aria-label="Not allowed in this question"' : ''}
        class="key-btn ${item.cls}"
        data-action="key-press"
        data-key="${escapeHtml(item.key)}"
      >${withCurlyX(escapeHtml(item.label))}</button>
    `
  ).join('');

  return `
    <div id="spellcheck-slot" aria-live="polite"></div>
    <div id="math-display" class="math-display is-empty" data-empty-label="${escapeHtml(emptyPrompt)}" aria-live="polite">
      ${withCurlyX(escapeHtml(emptyPrompt))}
    </div>
    <div class="sci-keypad">${buttons}</div>
    <button class="btn btn-primary" type="button" id="submit-btn" data-action="submit-answer">
      ${submitLabel}
    </button>
  `;
}

function renderStandardInput(question) {
  const inputModeAttr = question.inputMode === 'numeric' ? 'numeric' : 'text';

  return `
    <form id="answer-form" autocomplete="off">
      <div id="spellcheck-slot" aria-live="polite"></div>
      <input
        id="answer-input"
        class="text-input"
        type="text"
        inputmode="${inputModeAttr}"
        autocapitalize="off"
        spellcheck="false"
        aria-label="Your answer"
      />
      <button class="btn btn-primary" type="submit" id="submit-btn">
        Submit Answer
      </button>
    </form>
  `;
}

function renderLetterRack(question) {
  const rack = Array.isArray(question.rack) ? question.rack : [];
  const req = question.requiredLetter
    ? String(question.requiredLetter).toUpperCase()
    : null;
  const allowReuse = question.allowReuse !== false;

  const tilesHtml = rack
    .map((letter) => {
      const upper = String(letter).toUpperCase();
      const isGold = req && upper === req;
      return `
        <button
          type="button"
          class="rack-tile${isGold ? ' is-gold' : ''}"
          data-action="rack-letter"
          data-letter="${escapeHtml(upper)}"
          aria-label="Letter ${escapeHtml(upper)}${isGold ? ' (required gold letter)' : ''}"
        >${escapeHtml(upper)}</button>
      `;
    })
    .join('');

  const reqBadgeHtml = req
    ? `<div class="rack-rule-badge is-gold" id="rack-required-badge" data-letter="${escapeHtml(req)}">★ Must include <strong>${escapeHtml(req)}</strong></div>`
    : '';

  const reuseBadgeHtml = allowReuse
    ? `<div class="rack-rule-badge is-reuse">↻ Reuse letters</div>`
    : `<div class="rack-rule-badge is-reuse">Use each tile once</div>`;

  return `
    <div class="letter-rack-wrap" data-allow-reuse="${allowReuse ? 'true' : 'false'}">
      <div class="rack-rules">
        ${reqBadgeHtml}
        ${reuseBadgeHtml}
      </div>
      <div class="letter-rack-grid" id="letter-rack-grid" role="group" aria-label="Available letters">
        ${tilesHtml}
      </div>
      <div class="rack-actions">
        <button type="button" class="rack-action-btn" data-action="rack-backspace">⌫ Delete</button>
        <button type="button" class="rack-action-btn" data-action="rack-shuffle">⇄ Shuffle</button>
        <button type="button" class="rack-action-btn" data-action="rack-clear">Clear</button>
      </div>
      <div class="rack-status" id="rack-status" aria-live="polite"></div>
    </div>
    ${renderStandardInput(question)}
  `;
}

/* =========================================
   3c. Number Rack Board Renderer
   ========================================= */
function renderNumberRack(question) {
  const numbers = Array.isArray(question.numbers) ? question.numbers : [];
  const operators =
    Array.isArray(question.operators) && question.operators.length
      ? question.operators
      : NUMBER_RACK_DEFAULT_OPS;
  const allowReuse = Boolean(question.allowReuse);
  const hasRequired =
    question.requiredNumber !== undefined && question.requiredNumber !== null;
  const reqNum = hasRequired ? Number(question.requiredNumber) : null;
  const hasTarget =
    question.targetValue !== undefined && question.targetValue !== null;

  const cols =
    numbers.length <= 4 ? Math.max(1, numbers.length) : Math.ceil(numbers.length / 2);

  const checklistOps = NUMBER_RACK_BINARY_OPS.filter((op) => operators.includes(op));
  const checklistChipsHtml = checklistOps
    .map((op) => {
      const isPower = op === '^';
      const labelHtml = isPower ? `<span>${withCurlyX('x<sup>y</sup>')}</span>` : escapeHtml(op);
      return `<span class="nr-op-chip" data-op="${escapeHtml(op)}" title="${escapeHtml(NUMBER_RACK_OP_ARIA[op] || op)}">${labelHtml}</span>`;
    })
    .join('');

  const targetBannerHtml = hasTarget
    ? `
      <div class="nr-target-banner">
        <span class="nr-target-label">Target</span>
        <span class="nr-target-value">${formatMathHtml(question.targetDisplay ?? question.targetValue)}</span>
      </div>
    `
    : '';

  const reqBadgeHtml = hasRequired
    ? `<div class="rack-rule-badge is-gold" id="nr-required-badge">★ Must include <strong>${escapeHtml(reqNum)}</strong></div>`
    : '';

  const numbersBadgeHtml = allowReuse
    ? '<div class="rack-rule-badge is-reuse">↻ Numbers: unlimited</div>'
    : '<div class="rack-rule-badge is-reuse">Numbers: max once</div>';

  const opsBadgeHtml =
    '<div class="rack-rule-badge is-reuse">Ops: unlimited</div>';

  const numTilesHtml = numbers
    .map((val, idx) => {
      const isGold = hasRequired && Number(val) === reqNum;
      return `
        <button
          type="button"
          class="nr-tile nr-num-tile${isGold ? ' is-gold' : ''}"
          data-action="nr-num"
          data-tile-id="${idx}"
          data-value="${escapeHtml(val)}"
          aria-label="Number ${escapeHtml(val)}${isGold ? ' (required gold number)' : ''}"
        >${escapeHtml(val)}</button>
      `;
    })
    .join('');

  const opTilesHtml = operators
    .map((op) => {
      const isPower = op === '^';
      const labelHtml = isPower ? `<span>${withCurlyX('x<sup>y</sup>')}</span>` : escapeHtml(op);
      const ariaLabel = NUMBER_RACK_OP_ARIA[op] || op;
      return `
        <button
          type="button"
          class="nr-tile nr-op-tile"
          data-action="nr-op"
          data-op="${escapeHtml(op)}"
          aria-label="${escapeHtml(ariaLabel)}"
        >${labelHtml}</button>
      `;
    })
    .join('');

  const emptyLabel = question.placeholder || 'Tap tiles to build an expression…';

  return `
    <div class="number-rack-wrap" data-allow-reuse="${allowReuse ? 'true' : 'false'}">
      ${targetBannerHtml}

      <div class="rack-rules">
        ${reqBadgeHtml}
        ${numbersBadgeHtml}
        ${opsBadgeHtml}
      </div>

      ${
        checklistOps.length
          ? `
            <div class="nr-op-checklist" id="nr-op-checklist" aria-label="Operations used">
              <span class="nr-op-checklist-label">Ops:</span>
              ${checklistChipsHtml}
            </div>
          `
          : ''
      }

      <div class="nr-expression-bar" id="nr-expression-bar">
        <div
          class="nr-expression-display is-empty"
          id="nr-expression-display"
          data-empty-label="${escapeHtml(emptyLabel)}"
          aria-live="polite"
        >${escapeHtml(emptyLabel)}</div>
        <div class="nr-preview-pill is-empty" id="nr-preview-pill" aria-live="polite"></div>
      </div>

      <div
        class="nr-number-grid"
        id="nr-number-grid"
        style="--nr-cols: ${cols};"
        role="group"
        aria-label="Available numbers"
      >
        ${numTilesHtml}
      </div>

      <div
        class="nr-op-grid"
        id="nr-op-grid"
        style="--nr-op-cols: ${operators.length};"
        role="group"
        aria-label="Operators"
      >
        ${opTilesHtml}
      </div>

      <div class="nr-actions">
        <button type="button" class="nr-action-btn" data-action="nr-left" aria-label="Move cursor left">◀</button>
        <button type="button" class="nr-action-btn" data-action="nr-right" aria-label="Move cursor right">▶</button>
        <button type="button" class="nr-action-btn" data-action="nr-backspace">⌫ Delete</button>
        <button type="button" class="nr-action-btn" data-action="nr-shuffle">⇄ Shuffle</button>
        <button type="button" class="nr-action-btn" data-action="nr-clear">Clear</button>
      </div>

      <div class="nr-status" id="nr-status" aria-live="polite"></div>

      <button
        class="btn btn-primary"
        type="button"
        id="submit-btn"
        data-action="submit-answer"
        disabled
      >
        Lock in answer
      </button>
    </div>
  `;
}

export function isMathKeypadQuestion(question) {
  if (!question) return false;
  if (
    ['grid_hunt', 'visual_grid_hunt', 'clean_sweep', 'letter_rack', 'number_rack'].includes(question.type)
  ) {
    return false;
  }
  return (
    question.type === 'dynamic_eval' ||
    ['fraction', 'math', 'exponent', 'expression', 'equation'].includes(question.inputMode)
  );
}

/** Hidden until it's tapped, so nobody feels they have to try it. */
function renderChallenge(challenge) {
  const { text, digits } = challenge;
  const joined = digits ? `${digits[0]}${digits.at(-1)}` : '';
  const tip = digits ? `<span>${digits.length > 1 ? `Use ${digits.length > 2 ? `all ${digits.length}` : 'both'} digits. ` : ''}You can join them, like ${joined}.</span>` : '';
  const reminder = digits == null ? '' : `<span>${describeRule(challenge)}</span>`;
  return `
    <div class="challenge">
      <button type="button" class="challenge-btn" data-action="toggle-challenge" aria-expanded="false" aria-controls="challenge-text">Try the Obsurd Challenge</button>
      <p id="challenge-text" hidden>${formatMathHtml(text)}${tip}${reminder}</p>
    </div>`;
}

export function renderQuestion({
  dayNumber,
  question,
  index,
  total,
  tiles = [],
  isTestMode = false,
  bestTier = null,
  rarityMeta
}) {
  let mechanicHtml = '';

  if (question.type === 'grid_hunt') {
    const rule = question.rule ? `<p class="gap-rule">${formatMathHtml(question.rule)}</p>` : '';
    mechanicHtml = rule + renderLeadInStage(renderGridHunt(tiles));
  } else if (question.type === 'visual_grid_hunt') {
    const dealtTiles = tiles.length ? tiles : dealVisualGrid(question);
    mechanicHtml = renderLeadInStage(renderVisualGridHunt(dealtTiles, question));
  } else if (question.type === 'clean_sweep') {
    mechanicHtml =
      `<p class="sweep-hint">${SWEEP_SIZE} of these 12 are correct<small>One wrong tile and you score 0</small></p>` +
      renderLeadInStage(renderSweep(tiles, rarityMeta));
  } else if (question.type === 'fill_gaps') {
    mechanicHtml =
      `<p class="gap-rule">${formatMathHtml(question.rule)}</p>` + renderLeadInStage(renderGaps(question));
  } else if (question.type === 'checklist') {
    mechanicHtml =
      `<p class="gap-rule">${formatMathHtml(question.rule)}</p>` +
      renderChecklist(question, formatMathHtml) +
      renderLeadInStage(renderChecklistPad(question), { seconds: getLeadInSeconds(question) });
  } else if (question.type === 'letter_rack') {
    mechanicHtml = renderLeadInStage(renderLetterRack(question));
  } else if (question.type === 'number_rack') {
    mechanicHtml = renderLeadInStage(renderNumberRack(question));
  } else {
    const vennHtml =
      question.type === 'venn'
        ? renderVennDiagram(question)
        : '';
    const usesMathPad = isMathKeypadQuestion(question);
    const inputHtml = usesMathPad
      ? renderMathKeypad(question)
      : renderStandardInput(question);
    mechanicHtml = vennHtml + renderLeadInStage(inputHtml, { compact: !usesMathPad });
  }

  const isGridType =
    question.type === 'grid_hunt' || question.type === 'visual_grid_hunt';
  const rematchPillHtml =
    bestTier && !isGridType
      ? bestTier.rarity === 'mathillion'
        ? '<span class="q-rematch-pill is-gold">★ Rematch · Obsurd</span>'
        : `<span class="q-rematch-pill">↺ Rematch · Best: ${escapeHtml(bestTier.label)}</span>`
      : '';

  return `
    <div class="floating-timer-pill" id="floating-timer-pill" aria-hidden="true">⏱ ${question.timeLimit}s</div>
    <section class="card">
      <div class="hud-row">
        <span class="q-counter">${isTestMode ? 'Test Mode' : `Day ${dayNumber}`} · Q${index + 1} / ${total}</span>
        <span class="timer-pill is-primed" id="timer-pill">⏱ ${question.timeLimit}s</span>
      </div>
      <div class="timer-track">
        <div class="timer-fill is-primed" id="timer-fill"></div>
      </div>

      <div class="q-type-wrap">
        <span class="q-type-tag">${escapeHtml(getQuestionTypeLabel(question))}</span>
        ${rematchPillHtml}
      </div>
      <h2 class="q-prompt">${question.exactlyTwo
        ? formatMathHtml(question.prompt).replace('exactly two', '<u>exactly two</u>')
        : formatMathHtml(question.prompt)}</h2>
      ${question.challenge ? renderChallenge(question.challenge) : ''}

      ${mechanicHtml}
      <div id="feedback-slot"></div>
      <div class="skip-row" id="skip-row">
        <button
          type="button"
          class="btn-skip"
          id="skip-question-btn"
          data-action="skip-question"
        >
          Skip Question
        </button>
      </div>
    </section>
  `;
}

/* =========================================
   4. Spell-Check, Ambiguity Prompt, Retry Prompt, Duplicate Prompt & Rarity Escalator Reveal
   ========================================= */
export function renderSpellcheckSuggestion(suggestion) {
  if (!suggestion) return '';
  return `
    <button
      type="button"
      class="btn btn-spellcheck"
      data-action="apply-suggestion"
      data-suggestion="${escapeHtml(suggestion)}"
      style="margin-bottom:0.65rem; padding:0.6rem 0.9rem; font-size:0.95rem;"
    >
      <span>Did you mean <strong>${escapeHtml(suggestion)}</strong>?</span>
    </button>
  `;
}

export function renderAmbiguousPrompt(message = 'Be more specific') {
  return `
    <button
      type="button"
      class="btn btn-spellcheck"
      data-action="dismiss-hint"
      style="margin-bottom:0.65rem; padding:0.6rem 0.9rem; font-size:0.95rem;"
    >
      <span><strong>${escapeHtml(message)}</strong></span>
    </button>
  `;
}

/** `isOver` keeps the message on screen once time has run out. */
export function renderRetryPrompt({ submittedText, result, question = null, isOver = false }) {
  const hint =
    result.feedback && result.feedback !== NOT_LISTED
      ? result.feedback
      : isOver ? 'Not quite.' : 'Not quite — try again before time runs out!';
  const previewHtml = submittedText
    ? `<span class="muted" style="font-size:0.85rem;">“${
        question
          ? formatSummaryAnswer(submittedText, question)
          : /<svg[\s>]/i.test(String(submittedText))
            ? escapeHtml(submittedText)
            : formatMathHtml(submittedText)
      }”</span>`
    : '';

  return `
    <div class="feedback-box${isOver ? ' last-try' : ''}" role="status" aria-live="polite">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
        <span class="rarity-badge badge-miss">${isOver ? 'Your Last Try' : 'Try Again'}</span>
        ${previewHtml}
      </div>
      <p style="margin:0.45rem 0 0; font-size:0.9rem;">${formatMathHtml(hint)}</p>
    </div>
  `;
}

export function renderDuplicatePrompt({ submittedText, question }) {
  const previewHtml = submittedText
    ? `<span class="muted" style="font-size:0.85rem;">“${formatSummaryAnswer(submittedText, question)}”</span>`
    : '';

  return `
    <div class="feedback-box duplicate-box" role="status" aria-live="polite">
      <div class="duplicate-header">
        <span class="rarity-badge badge-duplicate">Already Found</span>
        ${previewHtml}
      </div>
      <p class="duplicate-message">
        You’ve already given this answer, why not try and think of a different one?
      </p>
      <p class="duplicate-subhint muted">
        Change your answer to try something new, or tap <strong>Submit Anyway</strong> to lock it in.
      </p>
    </div>
  `;
}

export const renderNextButton = (isLast) =>
  `<button class="btn btn-primary" type="button" data-action="next-question" style="margin-top:0.85rem;">${
    isLast ? 'View Summary →' : 'Next Question →'
  }</button>`;

/** `lastTry` is the message still showing when time ran out, so the player can finish reading it. */
export function renderFeedback({ question, result, isLast, timedOut, autoSubmitted = false, lastTry = null }) {
  const isScored = result.points > 0 && result.rarity !== 'miss';
  const initialHeadline = isScored
    ? '+0 pts'
    : timedOut
      ? 'Time’s up! · 0 pts'
      : '0 pts';

  const noteText =
    result.mathillionNote || (result.rarity === 'mathillion' ? question.mathillionNote : '');
  let noteHtml = '';

  const isPlainEval = question.type === 'dynamic_eval' && result.rarity !== 'mathillion';
  if (lastTry) {
    noteHtml = '';
  } else if (isPlainEval && result.scoreNote) {
    noteHtml = `<p class="reveal-note muted">${formatMathHtml(result.scoreNote)}</p>`;
  } else if (!isPlainEval && !(question.type === 'number_rack' && isScored)) {
    if (result.rarity === 'mathillion' && noteText) {
      noteHtml = `<p class="reveal-note">${formatMathHtml(noteText)}</p>`;
    } else if (timedOut && result.suggestion) {
      noteHtml = `<p class="reveal-note muted">Did you mean <strong>${escapeHtml(result.suggestion)}</strong>?</p>`;
    } else if (result.feedback) {
      noteHtml = `<p class="reveal-note muted">${formatMathHtml(result.feedback)}</p>`;
    } else if (!isScored && !timedOut) {
      noteHtml = `<p class="reveal-note muted">Not a match on this board.</p>`;
    }
  }

  const escalatorHtml = isScored
    ? `
      <div
        class="escalator-wrap"
        id="escalator-wrap"
        data-action="skip-reveal"
        role="button"
        tabindex="0"
        aria-label="Rarity reveal ladder. Tap to skip animation."
      >
        <div class="reveal-sparkles" id="reveal-sparkles" aria-hidden="true"></div>
        ${ESCALATOR_RUNGS.map(
          (rung) => `
            <div class="escalator-rung rung-${rung.key}" data-rung="${rung.key}">
              <span class="rung-indicator" aria-hidden="true"></span>
              <span class="rung-label">${escapeHtml(rung.label)}</span>
              <span class="rung-pts">+${rung.points}</span>
            </div>
          `
        ).join('')}
        <div class="escalator-hint" id="escalator-hint">Tap to skip</div>
      </div>
    `
    : '';

  return `
    ${lastTry ? renderRetryPrompt({ ...lastTry, isOver: true }) : ''}
    <div class="feedback-box reveal-box ${isScored ? 'is-climbing' : 'landed-miss'}" id="reveal-box">
      <div class="reveal-pts-header">
        <strong class="reveal-pts-value" id="reveal-pts">${initialHeadline}</strong>
        ${autoSubmitted ? '<span class="reveal-buzzer-note" id="reveal-buzzer" style="display:none;">at the buzzer!</span>' : ''}
      </div>

      ${escalatorHtml}

      <div class="reveal-footer ${isScored ? 'is-pending' : ''}" id="reveal-footer">
        ${noteHtml}
        ${renderNextButton(isLast)}
      </div>
    </div>
  `;
}

/* =========================================
   5. Post-Round Summary with Personal Discovery Tracker
   ========================================= */
function findVisualTileById(question, tileId) {
  if (!question || !tileId) return null;
  const target = String(tileId).trim();

  if (Array.isArray(question.tiles)) {
    const match = question.tiles.find((t) => t && String(t.id ?? '').trim() === target);
    if (match) return match;
  }

  const pool = question.pool || question.tiers || question.answers;
  if (pool && typeof pool === 'object') {
    for (const tierKey of [...REVIEW_TIERS, 'miss']) {
      const entries = Array.isArray(pool[tierKey]) ? pool[tierKey] : [];
      for (let idx = 0; idx < entries.length; idx++) {
        const item = entries[idx];
        const normalized =
          typeof item === 'object' && item !== null
            ? { id: `${tierKey}-${idx}`, rarity: tierKey, ...item }
            : { id: `${tierKey}-${idx}`, label: String(item), rarity: tierKey };
        if (String(normalized.id).trim() === target) {
          return normalized;
        }
      }
    }
  }

  return null;
}

export function formatSummaryAnswer(value, question) {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (question?.type === 'fill_gaps') return formatMathHtml(showGaps(question, str));
  if (question?.type === 'checklist') return formatMathHtml(showChecklist(question, str));

  const isGrid =
    question?.type === 'grid_hunt' || question?.type === 'visual_grid_hunt';
  if (isGrid && (/<svg[\s>]/i.test(str) || /<img[\s>]/i.test(str))) {
    return str;
  }
  if (!isGrid && /<svg[\s>]/i.test(str)) {
    return escapeHtml(str);
  }

  if (question?.type === 'visual_grid_hunt') {
    const matchedTile = findVisualTileById(question, str);
    if (matchedTile) {
      return renderVisualTileSummary({
        archetypeVersion: question.archetypeVersion ?? 0,
        ...matchedTile
      });
    }
  }

  if (str.includes('$')) {
    return formatMathHtml(str);
  }

  if (isGrid) {
    return formatGridTileHtml(str);
  }

  if (question && (question.type === 'number_rack' || isMathKeypadQuestion(question))) {
    const isPlainWords = /^[a-zA-Z]{2,}(?:[\s'-][a-zA-Z]+)*$/.test(str);
    if (!isPlainWords) {
      return formatMathHtml(`$${convertPlainExprToLatex(str)}$`);
    }
  }

  // A capital letter would change some units
  if (question?.answerFormat === 'unit') return formatMathHtml(str);
  return formatMathHtml(str.charAt(0).toUpperCase() + str.slice(1));
}

/**
 * Why the player's own answer works or doesn't: `checks` has a [isMet, reason] for each part of the
 * question, and `reason` covers the whole answer. Either can be missing.
 */
function getAnswerReasons({ question, answer, result }, rarityMeta) {
  if (!answer) return {};
  if (question.type === 'checklist') {
    return {
      checks: getRulesMet(question, answer)?.map((isMet) => [isMet]),
      reason: getChecklistIssue(question, answer)
    };
  }
  if (question.type === 'grid_hunt') {
    // A few Obsurd notes are facts about the answer, so those tiles have a `why` as well
    const tile = question.tiles.find((item) => getTileKey(item) === answer);
    return { reason: tile?.why || tile?.mathillionNote };
  }
  if (question.type === 'visual_grid_hunt') {
    const tile = findVisualTileById(question, answer);
    return { reason: tile?.mathillionNote || tile?.calc };
  }
  if (SCORED_REASONS.includes(question.type)) {
    if (result.rarity !== 'miss') return {};
    const { rarity, feedback, suggestion } = scoreAnswer(question, answer, rarityMeta);
    // A word that just isn't on the list might still be a good answer, so nothing is said about it
    return rarity !== 'miss' || suggestion || feedback === NOT_LISTED ? {} : { reason: feedback };
  }
  return explainAnswer(question, answer, result.rarity !== 'miss') ?? {};
}

/** A reason can use y and xy in its working, so they're set in the same font as x. */
const formatReason = (text) =>
  formatMathHtml(text).replace(
    /(<[^>]+>)|(?<![a-zA-Z])(x?y)(?![a-zA-Z])/g,
    (match, tag) => (tag ? tag : `<var class="math-var">${match}</var>`)
  );

/** What the prompt leaves to the rest of the question, because only the prompt is shown in the summary. */
function renderReviewDetails(entry, rarityMeta) {
  const { question, answer, result, timedOut, skipped } = entry;
  // With no answer locked in, it's their last wrong try that gets explained
  const isTry = timedOut || skipped;
  const { checks, reason } = getAnswerReasons({ question, result, answer: isTry ? entry.triedAnswer : answer }, rarityMeta);
  const list = (tag, name, label, items, gold) =>
    `<${tag} class="${name}" aria-label="${label}">${items.map((item) => `<li${item === gold ? ' class="is-gold"' : ''}>${formatMathHtml(item)}</li>`).join('')}</${tag}>`;
  /** The same, with a tick or cross on each part once there's an answer to check. */
  const checkedList = (tag, name, label, items) => {
    if (!checks) return list(tag, name, label, items);
    const itemsHtml = items.map((item, i) => {
      const [isMet, why] = checks[i];
      return `<li class="${isMet ? 'is-met' : 'is-missed'}">${formatMathHtml(item)} <span class="review-mark" aria-hidden="true">${isMet ? '✓' : '✗'}</span><span class="visually-hidden">${isMet ? 'Matched' : 'Not matched'}</span>${why ? `<span class="review-reason">${formatMathHtml(why)}</span>` : ''}</li>`;
    }).join('');
    return `<${tag} class="${name}" aria-label="${label}">${itemsHtml}</${tag}>`;
  };
  const why = reason
    ? `<p class="review-why"><strong>${result.rarity === 'miss' ? 'Why it doesn’t work' : 'Why it works'}</strong> ${formatReason(reason)}</p>`
    : '';
  const lastTry = isTry && (checks || reason)
    ? `<p class="review-try review-preview">Your last try: ${formatSummaryAnswer(entry.triedDisplay || entry.triedAnswer, question)}</p>`
    : '';
  return lastTry + renderReviewParts({ question, answer, list, checkedList }) + why;
}

function renderReviewParts({ question, answer, list, checkedList }) {
  const rule = `${question.outline ? `<p class="review-target">${formatMathHtml(question.outline)}</p>` : ''}
    <p class="review-rule">${formatMathHtml(question.rule ?? '')}</p>`;
  switch (question.type) {
    case 'venn':
      return checkedList('ul', 'review-circles', 'What each circle says',
        [question.leftLabel, question.rightLabel, question.thirdLabel].filter(Boolean));
    case 'checklist':
      return rule + checkedList('ol', 'review-rules', 'The rules', getRules(question));
    case 'number_rack':
      return `<p class="review-target">Target: <strong>${formatMathHtml(question.targetDisplay)}</strong></p>
        ${list('ul', 'review-tiles', 'The number tiles', question.numbers.map(String))}`;
    case 'letter_rack':
      return list('ul', 'review-tiles', 'The letters', question.rack, question.requiredLetter);
    case 'fill_gaps':
    case 'grid_hunt':
      return question.rule ? rule : '';
    case 'clean_sweep':
      // Only the number of wrong tiles is ever shown, so replays are still a challenge
      return answer
        ? `<p class="review-rule">Tiles you tapped</p>${list('ul', 'review-tiles', 'Tiles you tapped', JSON.parse(answer))}`
        : '';
    default:
      return '';
  }
}

function renderFoundSoFar({
  question,
  foundByRarity,
  currentAnswer,
  currentRarity,
  isNewDiscovery,
  rarityMeta
}) {
  if (question.type === 'clean_sweep') {
    const best = REVIEW_TIERS.find((tier) => foundByRarity?.[tier]?.length);
    return `
      <div class="found-section">
        <div class="found-header">
          <span class="found-title">Your best so far</span>
          ${
            best
              ? `<span class="rarity-badge badge-${rarityMeta[best].css}">${escapeHtml(rarityMeta[best].label)}</span>`
              : '<span class="muted" style="font-size:0.78rem;">Nothing yet</span>'
          }
        </div>
      </div>`;
  }

  const currentKey = currentAnswer ? normalizeFoundKey(currentAnswer) : '';

  const tierGroupsHtml = REVIEW_TIERS.map((tierKey) => {
    const items = Array.isArray(foundByRarity?.[tierKey]) ? foundByRarity[tierKey] : [];
    if (!items.length) return '';

    const meta = rarityMeta[tierKey];
    const chipsHtml = items
      .map((ans) => {
        const isCurrent =
          tierKey === currentRarity &&
          currentKey &&
          normalizeFoundKey(ans) === currentKey;
        const showNew = isCurrent && isNewDiscovery;
        return `
          <span class="found-chip ${isCurrent ? 'is-current' : ''}">
            ${formatSummaryAnswer(ans, question)}${showNew ? '<span class="found-new-pill">New</span>' : ''}
          </span>
        `;
      })
      .join('');

    return `
      <div class="found-tier-row">
        <span class="rarity-badge badge-${meta.css}">${escapeHtml(meta.label)}</span>
        <div class="found-chips">${chipsHtml}</div>
      </div>
    `;
  })
    .filter(Boolean)
    .join('');

  const totalFound = REVIEW_TIERS.reduce(
    (sum, tierKey) => sum + (Array.isArray(foundByRarity?.[tierKey]) ? foundByRarity[tierKey].length : 0),
    0
  );

  if (!totalFound) {
    return `
      <div class="found-section">
        <div class="found-header">
          <span class="found-title">What you’ve found so far</span>
          <span class="muted" style="font-size:0.78rem;">0 found</span>
        </div>
        <p class="muted" style="margin:0.35rem 0 0; font-size:0.86rem;">
          No answers discovered yet — replay to start building your list.
        </p>
      </div>
    `;
  }

  return `
    <div class="found-section">
      <div class="found-header">
        <span class="found-title">What you’ve found so far</span>
        <span class="muted" style="font-size:0.78rem;">${totalFound} found</span>
      </div>
      <div class="found-tier-list">${tierGroupsHtml}</div>
    </div>
  `;
}

export function renderSummary({
  dayEntry,
  isToday,
  isTestMode = false,
  history,
  totalScore,
  dayRecord,
  isNewBest,
  foundAnswers = {},
  rarityMeta
}) {
  const maxScore = history.length * (rarityMeta.mathillion?.points || 100);
  const replayLabel = isTestMode
    ? 'Replay these questions'
    : isToday
      ? 'Replay Today’s Game'
      : `Replay Day ${dayEntry.day}`;

  const personalBestHtml = isTestMode
    ? `<p class="muted" style="margin:0.35rem 0 0; font-size:0.9rem;">Temporary test run — daily stats &amp; streaks not affected.</p>`
    : isNewBest
      ? `<div style="margin-top:0.4rem;"><span class="rarity-badge badge-mathillion">★ New Personal Best</span></div>`
      : `<p class="muted" style="margin:0.35rem 0 0; font-size:0.9rem;">Personal Best for ${isToday ? 'Today' : `Day ${dayEntry.day}`}: <strong>${dayRecord.bestScore} / ${maxScore}</strong></p>`;

  const reviewItemsHtml = history
    .map((entry, idx) => {
      const { question, answerDisplay, result, timedOut, skipped, isNewDiscovery } = entry;
      const shownAnswerHtml = skipped
        ? 'Skipped'
        : timedOut
          ? 'Timed out'
          : answerDisplay
            ? formatSummaryAnswer(answerDisplay, question)
            : 'No answer';

      const foundByRarity = foundAnswers[question.id] || {};

      return `
        <details class="review-item">
          <summary class="review-summary">
            <div class="review-meta">
              <div class="review-meta-top">
                <span class="rarity-badge badge-${result.css}">${escapeHtml(result.label)}</span>
                <strong style="font-size:0.85rem;">+${result.points} pts</strong>
                ${isNewDiscovery ? '<span class="found-new-pill">New</span>' : ''}
              </div>
              <span class="review-preview">Q${idx + 1}: ${shownAnswerHtml}</span>
            </div>
            <span class="review-chevron" aria-hidden="true">▼</span>
          </summary>

          <div class="review-body">
            <p class="review-prompt">${formatMathHtml(question.prompt)}</p>
            ${renderReviewDetails(entry, rarityMeta)}
            ${renderFoundSoFar({
              question,
              foundByRarity,
              currentAnswer: timedOut || skipped ? '' : answerDisplay,
              currentRarity: result.rarity,
              isNewDiscovery,
              rarityMeta
            })}
          </div>
        </details>
      `;
    })
    .join('');

  return `
    <section class="card">
      <div class="score-hero">
        <span class="q-type-tag">${isTestMode ? 'Test Mode' : `Day ${dayEntry.day} · ${isToday ? 'Today’s Game' : 'Archive Complete'}`}</span>
        <div class="score-big">${totalScore} <span class="muted" style="font-size:1rem; font-weight:700;">/ ${maxScore}</span></div>
        ${personalBestHtml}
        ${isTestMode ? '' : '<p id="place-slot" class="place-slot" role="status"></p>'}
      </div>

      <div class="review-list">${reviewItemsHtml}</div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button
          class="btn btn-primary"
          type="button"
          data-action="${isTestMode ? 'replay-test' : 'play-day'}"
          ${isTestMode ? '' : `data-day="${dayEntry.day}"`}
        >
          ${replayLabel}
        </button>
        ${
          isTestMode
            ? '<button class="btn btn-secondary" type="button" data-action="show-lookup">Back to questions</button>'
            : `<button class="btn btn-secondary" type="button" data-action="share-result">Share result</button>
               <div id="share-slot" class="share-slot" role="status"></div>
               <button class="btn btn-secondary" type="button" data-action="open-leaderboard" data-day="${dayEntry.day}">Leaderboard</button>`
        }
        <button class="btn btn-secondary" type="button" data-action="go-home">
          Return Home
        </button>
      </div>
    </section>
  `;
}

/* =========================================
   6. Stats Page Renderer (uses getStatsSummary() from stats.js)
   ========================================= */
const STATS_RARITY_META = [
  { key: 'mathillion', label: 'Obsurd' },
  { key: 'epic', label: 'Epic' },
  { key: 'rare', label: 'Rare' },
  { key: 'uncommon', label: 'Uncommon' },
  { key: 'common', label: 'Common' },
  { key: 'miss', label: 'Miss' }
];

const STATS_DISCOVERY_META = STATS_RARITY_META.slice(0, 5);

const STATS_RECENT_DAYS_LIMIT = 10;

function fmtStatNum(value, suffix = '') {
  return value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
    ? '—'
    : `${value}${suffix}`;
}

function fmtStatTime(sec) {
  if (sec === null || sec === undefined || sec === '' || !Number.isFinite(Number(sec))) return '—';
  const n = Number(sec);
  if (n < 60) return `${n.toFixed(1)}s`;
  const mins = Math.floor(n / 60);
  const rem = Math.round(n % 60);
  return `${mins}m ${rem}s`;
}

function fmtShortDate(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) {
    return escapeHtml(dateStr);
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function renderStackedRarityBar(bucket, { compact = false } = {}) {
  const played = Number(bucket?.played) || 0;
  if (played <= 0) {
    return `<div class="stats-rbar ${compact ? 'is-compact' : ''} is-empty" aria-hidden="true"></div>`;
  }

  const segments = STATS_RARITY_META
    .map(({ key, label }) => {
      const count = Number(bucket.rarities?.[key]) || 0;
      if (count <= 0) return '';
      const exactPct = (count / played) * 100;
      const title = `${label}: ${count} (${bucket.rarityPct?.[key] ?? Math.round(exactPct)}%)`;
      return `<span class="stats-rbar-seg is-${key}" style="width:${exactPct.toFixed(2)}%" title="${escapeHtml(title)}"></span>`;
    })
    .join('');

  return `<div class="stats-rbar ${compact ? 'is-compact' : ''}" role="img" aria-label="Rarity breakdown across ${played} questions">${segments}</div>`;
}

function renderBreakdownRows(rows, scope) {
  const filtered = (Array.isArray(rows) ? rows : [])
    .filter((row) => (row?.[scope]?.played || 0) > 0)
    .sort(
      (a, b) =>
        (b[scope].played - a[scope].played) ||
        (b[scope].avgPoints - a[scope].avgPoints)
    );

  if (!filtered.length) {
    return `<p class="stats-empty-inline">No ${scope === 'first' ? 'first-run' : 'attempt'} data recorded for this view yet.</p>`;
  }

  return `
    <div class="stats-breakdown-list">
      ${filtered
        .map((row) => {
          const b = row[scope];
          return `
            <div class="stats-breakdown-row">
              <div class="stats-breakdown-main">
                <div class="stats-breakdown-title">
                  <span class="stats-breakdown-label">${escapeHtml(row.label)}</span>
                  <span class="stats-breakdown-count">${b.played} ${b.played === 1 ? 'Q' : 'Qs'}</span>
                </div>
                ${renderStackedRarityBar(b, { compact: true })}
              </div>
              <div class="stats-breakdown-metrics">
                <div class="stats-metric">
                  <span class="stats-metric-val">${b.avgPoints}</span>
                  <span class="stats-metric-lbl">Avg</span>
                </div>
                <div class="stats-metric">
                  <span class="stats-metric-val">${b.accuracyPct}%</span>
                  <span class="stats-metric-lbl">Hit</span>
                </div>
                <div class="stats-metric">
                  <span class="stats-metric-val">${fmtStatTime(b.avgTimeSec)}</span>
                  <span class="stats-metric-lbl">Time</span>
                </div>
                <div class="stats-metric is-mathillion">
                  <span class="stats-metric-val">${b.mathillionCount}</span>
                  <span class="stats-metric-lbl">★</span>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function describeBackup(info) {
  const days = `${info.days} ${info.days === 1 ? 'day' : 'days'} completed`;
  return `<strong>${escapeHtml(info.name)}</strong> · ${days} · best streak ${info.bestStreak}`;
}

function renderBackupCard(backup) {
  const { mode, draft = '', code = '', error = '', message = '', pending, current } = backup;
  let body;

  if (mode === 'confirm') {
    body = `
      <p class="stats-backup-text">Restoring will replace the stats and username on this device. This can’t be undone.</p>
      <p class="stats-backup-text">Backup: ${describeBackup(pending)}${
        pending.savedAt ? ` · saved ${fmtShortDate(getLocalDate(pending.savedAt))}` : ''
      }</p>
      <p class="stats-backup-text">This device: ${describeBackup(current)}</p>
      <div class="stats-backup-actions">
        <button type="button" class="stats-btn is-danger is-sm" data-action="backup-confirm">Replace my stats</button>
        <button type="button" class="stats-btn is-ghost is-sm" data-action="backup-cancel">Cancel</button>
      </div>
    `;
  } else if (mode === 'import') {
    body = `
      <label class="stats-backup-text" for="backup-input">Choose your backup file, or paste a backup code.</label>
      <textarea id="backup-input" class="stats-backup-input" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="MTH2-…">${escapeHtml(draft)}</textarea>
      <div class="stats-backup-actions">
        <button type="button" class="stats-btn is-primary is-sm" data-action="backup-check">Check code</button>
        <label class="stats-btn is-sm stats-file-btn">
          Choose file
          <input type="file" id="backup-file" accept=".txt,text/plain">
        </label>
        <button type="button" class="stats-btn is-ghost is-sm" data-action="backup-cancel">Cancel</button>
      </div>
    `;
  } else {
    body = `
      <p class="stats-backup-text">Your stats are only saved in this browser. Clearing its data, or not visiting for a while on some devices, can delete them. Keep a backup so you don’t lose your streak.</p>
      ${
        code
          ? `<label class="stats-backup-text" for="backup-code">Copy all of this code and keep it somewhere safe:</label>
             <textarea id="backup-code" class="stats-backup-input" rows="4" readonly>${escapeHtml(code)}</textarea>`
          : ''
      }
      <div class="stats-backup-actions">
        <button type="button" class="stats-btn is-primary is-sm" data-action="backup-download">Download backup</button>
        <button type="button" class="stats-btn is-sm" data-action="backup-copy">Copy as code</button>
        <button type="button" class="stats-btn is-sm" data-action="backup-import">Restore a backup</button>
      </div>
      <p class="stats-backup-text">Keep your backup private. Anyone who has it can copy your stats and username.</p>
    `;
  }

  return `
    <section class="stats-card" id="stats-backup">
      <div class="stats-card-head"><h3>Back Up Your Stats</h3></div>
      ${body}
      <p class="stats-backup-status ${error ? 'is-error' : ''}" role="status">${escapeHtml(error || message)}</p>
    </section>
  `;
}

function getLocalDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function renderStats(container, summary, uiState = {}, handlers = {}) {
  if (!container || !summary) return;

  const {
    scope = 'first',         // 'first' | 'all'
    groupBy = 'type',        // 'type' | 'strand' | 'tier'
    showAllDays = false,
    confirmReset = false,
    backup = {}
  } = uiState;

  const {
    onBack,
    onPlayToday,
    onChangeScope,
    onChangeGroupBy,
    onToggleShowAllDays,
    onRerollName,
    onRequestReset,
    onCancelReset,
    onConfirmReset,
    onBackup
  } = handlers;

  const { identity, overview, questions, discoveries, scoreBands, recentDays } = summary;
  const activeQ = scope === 'all' ? questions.all : questions.first;

  const groupRows =
    groupBy === 'strand'
      ? summary.byStrand
      : groupBy === 'tier'
        ? summary.byTier
        : summary.byType;

  const hasDays = overview.daysCompleted > 0;
  const hasQuestionData = (questions.all?.played || 0) > 0;
  const visibleDays = showAllDays
    ? recentDays
    : recentDays.slice(0, STATS_RECENT_DAYS_LIMIT);
  const hasHiddenDays = recentDays.length > STATS_RECENT_DAYS_LIMIT;

  const badgeText = identity.isLoggedIn ? 'Account' : 'Guest';
  const badgeClass = identity.isLoggedIn ? 'is-account' : 'is-guest';

  container.innerHTML = `
    <div class="stats-page">
      <header class="stats-header">
        <button type="button" class="stats-back-btn" data-action="back" aria-label="Back to game">
          ← Back
        </button>
        <h2 class="stats-title">Your Stats</h2>
        <span class="stats-header-spacer" aria-hidden="true"></span>
      </header>

      <section class="stats-card stats-identity-card">
        <div class="stats-identity-main">
          <div class="stats-name-row">
            <span class="stats-player-name">${escapeHtml(identity.playerName)}</span>
            ${
              identity.isLoggedIn
                ? ''
                : '<button type="button" class="stats-link-btn" data-action="reroll-name">🎲 Reroll name</button>'
            }
          </div>
          <div class="stats-identity-meta">
            <span class="stats-badge ${badgeClass}">${badgeText}</span>
            ${
              identity.isLoggedIn
                ? `<span class="stats-sync-note">${
                    identity.lastSyncedAt
                      ? `Saved ${fmtShortDate(getLocalDate(identity.lastSyncedAt))}`
                      : 'Not saved yet'
                  }</span>`
                : `<span class="stats-sync-note">Only saved on this device</span>`
            }
            <button type="button" class="stats-link-btn" data-action="open-account">${
              identity.isLoggedIn ? 'Manage account' : 'Account'
            }</button>
          </div>
        </div>
      </section>

      <section class="stats-kpi-grid" aria-label="Overview stats">
        <div class="stats-kpi">
          <span class="stats-kpi-val">${overview.currentStreak}</span>
          <span class="stats-kpi-lbl">Streak</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi-val">${overview.bestStreak}</span>
          <span class="stats-kpi-lbl">Best Streak</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi-val">${overview.daysCompleted}</span>
          <span class="stats-kpi-lbl">Days Done</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi-val">${fmtStatNum(overview.avgFirstScore)}</span>
          <span class="stats-kpi-lbl">Avg 1st Score</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi-val">${fmtStatNum(overview.bestDayScore)}</span>
          <span class="stats-kpi-lbl">${overview.bestDayNumber !== null && overview.bestDayNumber !== undefined ? `Best (Day ${overview.bestDayNumber})` : 'Best Day'}</span>
        </div>
        <div class="stats-kpi is-mathillion">
          <span class="stats-kpi-val">${overview.totalMathillions}</span>
          <span class="stats-kpi-lbl">Obsurd answers</span>
        </div>
      </section>

      ${
        !hasDays
          ? `
            <section class="stats-card stats-empty-card">
              <h3>No completed rounds yet</h3>
              <p>Finish your first daily set of 5 questions to unlock score distribution, rarity breakdowns, and timing trends.</p>
              ${
                onPlayToday
                  ? `<button type="button" class="stats-btn is-primary" data-action="play-today">Play today’s round</button>`
                  : ''
              }
            </section>
          `
          : `
            <section class="stats-card">
              <div class="stats-card-head">
                <h3>First-Run Score Distribution</h3>
                <span class="stats-card-sub">Out of ${overview.maxRoundScore}</span>
              </div>
              <div class="stats-dist-list">
                ${scoreBands
                  .map(
                    (band) => `
                      <div class="stats-dist-row">
                        <span class="stats-dist-label">${escapeHtml(band.label)}</span>
                        <div class="stats-dist-track">
                          <span
                            class="stats-dist-fill ${band.count > 0 ? 'has-data' : ''}"
                            style="width:${band.count > 0 ? Math.max(4, band.pct) : 0}%"
                          ></span>
                        </div>
                        <span class="stats-dist-count">${band.count}</span>
                      </div>
                    `
                  )
                  .join('')}
              </div>
              <div class="stats-card-foot">
                <span>Total runs: <strong>${overview.totalCompletedRuns}</strong></span>
                <span>Avg best: <strong>${fmtStatNum(overview.avgBestScore)}</strong></span>
                <span>Days w/ ★: <strong>${overview.daysWithMathillion}</strong></span>
              </div>
            </section>

            <section class="stats-card">
              <div class="stats-card-head is-wrap">
                <h3>Question Performance</h3>
                <div class="stats-segmented" role="tablist" aria-label="Question data scope">
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${scope === 'first'}"
                    class="stats-seg-btn ${scope === 'first' ? 'is-active' : ''}"
                    data-scope="first"
                  >First Runs</button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${scope === 'all'}"
                    class="stats-seg-btn ${scope === 'all' ? 'is-active' : ''}"
                    data-scope="all"
                  >All Attempts</button>
                </div>
              </div>

              ${
                !hasQuestionData
                  ? `<p class="stats-empty-inline">Detailed question breakdowns start recording for rounds completed after this update.</p>`
                  : `
                    <div class="stats-mini-kpis">
                      <div class="stats-mini-kpi">
                        <span class="stats-mini-val">${activeQ.accuracyPct}%</span>
                        <span class="stats-mini-lbl">Hit Rate</span>
                      </div>
                      <div class="stats-mini-kpi">
                        <span class="stats-mini-val">${activeQ.avgPoints}</span>
                        <span class="stats-mini-lbl">Avg Pts / Q</span>
                      </div>
                      <div class="stats-mini-kpi">
                        <span class="stats-mini-val">${fmtStatTime(activeQ.avgTimeSec)}</span>
                        <span class="stats-mini-lbl">Avg Time</span>
                      </div>
                      <div class="stats-mini-kpi">
                        <span class="stats-mini-val">${activeQ.mathillionRatePct}%</span>
                        <span class="stats-mini-lbl">★ Rate</span>
                      </div>
                    </div>

                    ${renderStackedRarityBar(activeQ)}

                    <div class="stats-rarity-legend">
                      ${STATS_RARITY_META.map(
                        ({ key, label }) => `
                          <div class="stats-legend-item">
                            <span class="stats-dot is-${key}" aria-hidden="true"></span>
                            <span class="stats-legend-name">${label}</span>
                            <span class="stats-legend-val">${activeQ.rarities[key] || 0}</span>
                            <span class="stats-legend-pct">${activeQ.rarityPct[key] || 0}%</span>
                          </div>
                        `
                      ).join('')}
                    </div>

                    <div class="stats-breakdown-head">
                      <div class="stats-segmented is-three" role="tablist" aria-label="Group breakdown by">
                        <button
                          type="button"
                          role="tab"
                          aria-selected="${groupBy === 'type'}"
                          class="stats-seg-btn ${groupBy === 'type' ? 'is-active' : ''}"
                          data-group="type"
                        >Type</button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected="${groupBy === 'strand'}"
                          class="stats-seg-btn ${groupBy === 'strand' ? 'is-active' : ''}"
                          data-group="strand"
                        >Strand</button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected="${groupBy === 'tier'}"
                          class="stats-seg-btn ${groupBy === 'tier' ? 'is-active' : ''}"
                          data-group="tier"
                        >Tier</button>
                      </div>
                    </div>

                    ${renderBreakdownRows(groupRows, scope)}

                    ${
                      activeQ.skipped > 0 || activeQ.timedOut > 0
                        ? `<div class="stats-card-foot">
                             <span>Answered: <strong>${activeQ.answered}</strong></span>
                             <span>Skipped: <strong>${activeQ.skipped}</strong></span>
                             <span>Timed out: <strong>${activeQ.timedOut}</strong></span>
                           </div>`
                        : ''
                    }
                  `
              }
            </section>
          `
      }

      ${
        discoveries.totalFound > 0 || hasDays
          ? `
            <section class="stats-card">
              <div class="stats-card-head">
                <h3>Discoveries</h3>
                <span class="stats-card-sub">
                  ${discoveries.questionsTouched}${discoveries.totalQuestions ? ` / ${discoveries.totalQuestions}` : ''} questions touched
                </span>
              </div>
              <div class="stats-disc-total">
                <strong>${discoveries.totalFound}</strong>
                <span>unique accepted answers found</span>
              </div>
              <div class="stats-disc-pills">
                ${STATS_DISCOVERY_META.map(
                  ({ key, label }) => `
                    <span class="stats-disc-pill is-${key}">
                      <span class="stats-dot is-${key}" aria-hidden="true"></span>
                      ${label}: <strong>${discoveries.byRarity[key] || 0}</strong>
                    </span>
                  `
                ).join('')}
              </div>
            </section>
          `
          : ''
      }

      ${
        hasDays
          ? `
            <section class="stats-card">
              <div class="stats-card-head">
                <h3>Recent Days</h3>
                <span class="stats-card-sub">${recentDays.length} completed</span>
              </div>
              <div class="stats-days-list">
                <div class="stats-day-row is-head">
                  <span>Day</span>
                  <span>1st</span>
                  <span>Best</span>
                  <span>Tries</span>
                  <span>Time</span>
                </div>
                ${visibleDays
                  .map(
                    (rec) => `
                      <div class="stats-day-row">
                        <span class="stats-day-id">
                          <strong>#${escapeHtml(rec.day)}</strong>
                          <small>${fmtShortDate(rec.date)}</small>
                          ${rec.hitMathillion ? '<span class="stats-star" title="Hit an Absolutely Obsurd answer">★</span>' : ''}
                        </span>
                        <span>${rec.firstScore !== null && rec.firstScore !== undefined ? rec.firstScore : '—'}</span>
                        <span class="stats-day-best">
                          ${rec.bestScore !== null && rec.bestScore !== undefined ? rec.bestScore : '—'}
                          ${
                            rec.bestScoreAttempt && rec.bestScoreAttempt > 1
                              ? `<small>try #${rec.bestScoreAttempt}</small>`
                              : ''
                          }
                        </span>
                        <span>${rec.attempts || rec.completedRuns || 1}</span>
                        <span>${fmtStatTime(rec.firstRunTimeSec)}</span>
                      </div>
                    `
                  )
                  .join('')}
              </div>
              ${
                hasHiddenDays
                  ? `<button type="button" class="stats-expand-btn" data-action="toggle-days">
                       ${showAllDays ? 'Show fewer' : `Show all ${recentDays.length} days`}
                     </button>`
                  : ''
              }
            </section>
          `
          : ''
      }

      ${identity.isLoggedIn ? '' : renderBackupCard(backup)}

      ${
        identity.isLoggedIn
          ? ''
          : `<footer class="stats-danger-row">
        ${
          confirmReset
            ? `
              <span class="stats-reset-warn">This deletes all stats, streaks and discoveries on this device and gives you a new username. This can’t be undone.</span>
              <div class="stats-reset-actions">
                <button type="button" class="stats-btn is-danger is-sm" data-action="confirm-reset">Yes, reset</button>
                <button type="button" class="stats-btn is-ghost is-sm" data-action="cancel-reset">Cancel</button>
              </div>
            `
            : `<button type="button" class="stats-link-btn is-danger" data-action="request-reset">Reset local stats</button>`
        }
      </footer>`
      }

      <p class="stats-privacy">Obsurd doesn’t ask for your name or email, and doesn’t use tracking cookies. ${
        identity.isLoggedIn
          ? 'Your stats are saved to your account.'
          : 'Your stats stay in this browser unless you copy or download a backup. Only the anonymous totals described on the homepage are sent.'
      } <a href="privacy.html">Read the privacy notice</a>.</p>
    </div>
  `;

  // Wire child listeners (safe on re-render because innerHTML replaces children)
  container.querySelector('[data-action="back"]')?.addEventListener('click', () => onBack?.());
  container.querySelector('[data-action="play-today"]')?.addEventListener('click', () => onPlayToday?.());
  container.querySelector('[data-action="reroll-name"]')?.addEventListener('click', () => onRerollName?.());
  container.querySelector('[data-action="toggle-days"]')?.addEventListener('click', () => onToggleShowAllDays?.());
  container.querySelector('[data-action="request-reset"]')?.addEventListener('click', () => onRequestReset?.());
  container.querySelector('[data-action="cancel-reset"]')?.addEventListener('click', () => onCancelReset?.());
  container.querySelector('[data-action="confirm-reset"]')?.addEventListener('click', () => onConfirmReset?.());

  for (const btn of container.querySelectorAll('[data-action^="backup-"]')) {
    btn.addEventListener('click', () => onBackup?.(btn.dataset.action.slice('backup-'.length)));
  }
  container.querySelector('#backup-file')?.addEventListener('change', (event) => {
    onBackup?.('file', event.target.files?.[0]);
  });

  container.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeScope?.(btn.dataset.scope));
  });

  container.querySelectorAll('[data-group]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeGroupBy?.(btn.dataset.group));
  });
}