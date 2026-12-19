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
  let prefix = '';

  while (idx < str.length && str[idx] === '-') {
    prefix += '-';
    idx += 1;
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

  const hasChainedPower = idx < str.length && str[idx] === '^';
  if (usedParens && (prefix || hasChainedPower)) {
    atomLatex = `(${atomLatex})`;
  }

  if (hasChainedPower) {
    const nested = parseLatexExponent(str, idx + 1);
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
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
  );

  out = out.replace(
    /(<[^>]+>)|\^(-?[0-9a-zA-Z]+)/g,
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
          <div class="stat-val">${todayMathillions}</div>
          <div class="stat-lbl">Mathillions</div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button
          class="btn btn-primary"
          type="button"
          data-action="play-day"
          data-day="${todayDay.day}"
        >
          ${todayRec?.attempts ? 'Replay Today’s Game' : 'Play Today’s Game'}
        </button>
        ${archiveBtnHtml}
        <button
          class="btn btn-secondary"
          type="button"
          data-action="play-all-test"
          style="border-style:dashed;"
        >
          Test Mode: All Questions (${totalQuestionsCount})
        </button>
      </div>
    </section>
  `;
}

export function renderArchive({ stats, previousDays, maxRoundScore }) {
  const rowsHtml = previousDays.length
    ? previousDays
        .map((entry) => {
          const rec = stats.days?.[String(entry.day)] || null;
          const hasCompleted = Boolean(rec?.completed);
          const firstScoreDisplay =
            rec && rec.firstScore !== null && rec.firstScore !== undefined
              ? `${rec.firstScore}`
              : '—';
          const bestScoreDisplay = hasCompleted ? `${rec.bestScore}` : '—';
          const mathillionsDisplay = countDayMathillions(stats, entry);

          const headerScorePill = hasCompleted
            ? `<span class="status-pill status-done">Best: ${rec.bestScore} / ${maxRoundScore}</span>`
            : `<span class="status-pill">Best: —</span>`;

          return `
            <details class="day-accordion">
              <summary class="day-accordion-summary">
                <span class="day-accordion-title">Day ${entry.day}</span>
                <div class="day-accordion-right">
                  ${headerScorePill}
                  <span class="day-accordion-chevron" aria-hidden="true">▼</span>
                </div>
              </summary>

              <div class="day-accordion-body">
                <div class="stats-strip" style="margin-bottom:0.85rem;">
                  <div class="stat-box">
                    <div class="stat-val">${firstScoreDisplay}</div>
                    <div class="stat-lbl">First Score</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-val">${bestScoreDisplay}</div>
                    <div class="stat-lbl">Best Score</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-val">${mathillionsDisplay}</div>
                    <div class="stat-lbl">Mathillions</div>
                  </div>
                </div>

                <button
                  class="btn btn-primary"
                  type="button"
                  data-action="play-day"
                  data-day="${entry.day}"
                >
                  Play Day ${entry.day}
                </button>
              </div>
            </details>
          `;
        })
        .join('')
    : `<p class="muted" style="margin:0 0 1rem;">No previous days available yet.</p>`;

  return `
    <section class="card">
      <div class="archive-page-header">
        <span class="q-type-tag" style="margin-bottom:0.4rem;">Archive</span>
        <h2 style="margin:0 0 0.25rem;">Previous Days</h2>
        <p class="muted" style="margin:0; font-size:0.9rem;">
          Tap any day to view your scores and play.
        </p>
      </div>

      <div class="archive-list" style="margin:1rem 0 1.15rem;">
        ${rowsHtml}
      </div>

      <button class="btn btn-secondary" type="button" data-action="go-home">
        Return Home
      </button>
    </section>
  `;
}

/* =========================================
   3. Question Mechanics, Lead-In Veil & Venn Diagram
   ========================================= */
function renderLeadInStage(innerHtml, { compact = false } = {}) {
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
        aria-label="5 second countdown. Tap to start immediately."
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
          <span class="leadin-count" id="leadin-count">5</span>
        </div>
        <span class="leadin-skip-pill">Tap to start</span>
      </div>
    </div>
  `;
}

function renderVennDiagram(leftLabel, rightLabel) {
  return `
    <div class="venn-headers">
      <div class="venn-header-col">${formatMathHtml(leftLabel)}</div>
      <div class="venn-header-col">${formatMathHtml(rightLabel)}</div>
    </div>
    <div class="venn-wrap">
      <svg class="venn-svg" viewBox="0 0 320 148" role="img" aria-label="Venn diagram intersection">
        <circle class="venn-circle" cx="116" cy="74" r="64" />
        <circle class="venn-circle" cx="204" cy="74" r="64" />
        <path class="venn-lens" d="M 160 27.52 A 64 64 0 0 1 160 120.48 A 64 64 0 0 1 160 27.52 Z" />
        <text x="160" y="80" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="800">?</text>
      </svg>
    </div>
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
  return formatMathHtml(str);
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

function renderVisualTileSvg(tile = {}) {
  if (typeof tile.svg === 'string' && /<svg[\s>]/i.test(tile.svg)) {
    return tile.svg.trim();
  }
  if (typeof tile.html === 'string' && /<svg[\s>]/i.test(tile.html)) {
    return tile.html.trim();
  }
  if (typeof tile.archetype === 'string' && tile.archetype.trim().length > 0) {
    const generated = getTileSvg(tile, tile.archetypeVersion ?? 0);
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

export function renderVisualTileSummary(tile = {}) {
  return renderVisualTileSvg(tile).trim();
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

export function dealVisualGrid(question, gridSize = 12) {
  if (!question) return [];
  const cols = Number(question.gridCols) || 3;
  const rows = Number(question.gridRows) || 4;
  const targetSize = Number(question.gridSize) || cols * rows || gridSize || 12;
  const quota = question.dealQuota || VISUAL_DEAL_QUOTA;
  const version = question.archetypeVersion ?? 0;

  const hydrateTile = (tile) => {
    if (!tile || typeof tile !== 'object') return tile;
    const versioned = { archetypeVersion: version, ...tile };
    const svg = renderVisualTileSvg(versioned);
    return svg ? { ...versioned, svg } : versioned;
  };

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
      const chosen = pickStratified(byRarity[rarity], count);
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
          ? { rarity: tierKey, ...item }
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
  const isFullSci = question.type === 'dynamic_eval' || question.inputMode === 'math';
  const keySet = isFullSci ? SCI_KEYS : FRACTION_MATH_KEYS;
  const emptyPrompt = getKeypadEmptyPrompt(question);
  const submitLabel = question.type === 'dynamic_eval'
    ? 'Lock in answer'
    : 'Submit Answer';

  const buttons = keySet.map(
    (item) => `
      <button
        type="button"
        class="key-btn ${item.cls}"
        data-action="key-press"
        data-key="${escapeHtml(item.key)}"
      >${escapeHtml(item.label)}</button>
    `
  ).join('');

  return `
    <div id="spellcheck-slot" aria-live="polite"></div>
    <div id="math-display" class="math-display is-empty" data-empty-label="${escapeHtml(emptyPrompt)}" aria-live="polite">
      ${escapeHtml(emptyPrompt)}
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
   3c. Number Rack Board & Superscript Expression Renderer
   ========================================= */
function findMatchingCloseToken(tokens, openIdx, endIdx) {
  let depth = 0;
  for (let i = openIdx; i < endIdx; i++) {
    const tok = tokens[i];
    if (tok.type === 'op' && tok.value === '(') depth += 1;
    else if (tok.type === 'op' && tok.value === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function renderNumberRackTokensHtml(
  tokens,
  { isStatic = false, requiredNumber = null } = {}
) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return isStatic
      ? ''
      : '<span class="nr-expr-placeholder">Tap tiles below to build an expression…</span>';
  }

  const slotHtml = isStatic
    ? ''
    : '<span class="nr-expr-slot" aria-label="exponent slot">□</span>';

  const isMinus = (tok) =>
    tok?.type === 'op' && (tok.value === '−' || tok.value === '-');

  const consumeExponent = (startIdx, endIdx) => {
    let idx = startIdx;
    let negPrefix = '';

    while (idx < endIdx && isMinus(tokens[idx])) {
      negPrefix += '−';
      idx += 1;
    }

    if (idx >= endIdx) {
      return {
        html: `${negPrefix}${slotHtml}`,
        nextIdx: idx
      };
    }

    const tok = tokens[idx];
    let atomHtml = '';

    if (tok.type === 'num') {
      atomHtml = `<span class="nr-sup-num">${escapeHtml(tok.value)}</span>`;
      idx += 1;
    } else if (tok.type === 'op' && tok.value === '(') {
      const closeIdx = findMatchingCloseToken(tokens, idx, endIdx);
      if (closeIdx !== -1) {
        atomHtml = `(${renderSlice(idx + 1, closeIdx, true)})`;
        idx = closeIdx + 1;
      } else {
        return {
          html: `${negPrefix}(${renderSlice(idx + 1, endIdx, true)}${slotHtml}`,
          nextIdx: endIdx
        };
      }
    } else {
      return {
        html: `${negPrefix}${slotHtml}`,
        nextIdx: idx
      };
    }

    // Right-associative chained power: a^b^c renders as a^(b^c)
    if (idx < endIdx && tokens[idx]?.type === 'op' && tokens[idx].value === '^') {
      const nested = consumeExponent(idx + 1, endIdx);
      atomHtml += `<sup class="nr-expr-sup">${nested.html}</sup>`;
      idx = nested.nextIdx;
    }

    return {
      html: `${negPrefix}${atomHtml}`,
      nextIdx: idx
    };
  };

  const renderSlice = (start, end, insideSup = false) => {
    let html = '';

    for (let i = start; i < end; i++) {
      const tok = tokens[i];

      if (tok.type === 'num') {
        if (insideSup) {
          html += `<span class="nr-sup-num">${escapeHtml(tok.value)}</span>`;
        } else {
          const isGold =
            requiredNumber !== null &&
            requiredNumber !== undefined &&
            Number(tok.value) === Number(requiredNumber);
          html += `<span class="nr-tok-num${isGold ? ' is-gold' : ''}">${escapeHtml(tok.value)}</span>`;
        }
        continue;
      }

      if (tok.type === 'op' && tok.value === '^') {
        const exp = consumeExponent(i + 1, end);
        html += `<sup class="nr-expr-sup">${exp.html}</sup>`;
        i = exp.nextIdx - 1;
        continue;
      }

      const opVal = escapeHtml(tok.value);
      if (insideSup) {
        const isBracket = tok.value === '(' || tok.value === ')';
        html += `<span class="nr-sup-op${isBracket ? ' is-bracket' : ''}">${opVal}</span>`;
      } else {
        html += `<span class="nr-tok-op">${opVal}</span>`;
      }
    }

    return html;
  };

  return renderSlice(0, tokens.length, false);
}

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

  const cols =
    numbers.length <= 4 ? Math.max(1, numbers.length) : Math.ceil(numbers.length / 2);

  const checklistOps = NUMBER_RACK_BINARY_OPS.filter((op) => operators.includes(op));
  const checklistPillsHtml = checklistOps
    .map((op) => {
      const labelHtml = op === '^' ? 'x<sup>y</sup>' : escapeHtml(op);
      return `<span class="nr-op-pill${op === '^' ? ' is-power' : ''}" data-op="${escapeHtml(op)}">${labelHtml}</span>`;
    })
    .join('');

  const reqBadgeHtml = hasRequired
    ? `<div class="rack-rule-badge is-gold" id="nr-required-badge">★ Must include <strong>${escapeHtml(reqNum)}</strong></div>`
    : '';

  const reuseBadgeHtml = allowReuse
    ? '<div class="rack-rule-badge is-reuse">↻ Reuse numbers</div>'
    : '<div class="rack-rule-badge is-reuse">Use each number once</div>';

  const numTilesHtml = numbers
    .map((val, idx) => {
      const isGold = hasRequired && Number(val) === reqNum;
      return `
        <button
          type="button"
          class="rack-tile${isGold ? ' is-gold' : ''}"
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
      const labelHtml = isPower ? 'x<sup>y</sup>' : escapeHtml(op);
      const ariaLabel = NUMBER_RACK_OP_ARIA[op] || op;
      return `
        <button
          type="button"
          class="rack-tile is-op${isPower ? ' is-power' : ''}"
          data-action="nr-op"
          data-op="${escapeHtml(op)}"
          aria-label="${escapeHtml(ariaLabel)}"
        >${labelHtml}</button>
      `;
    })
    .join('');

  return `
    <div class="number-rack-wrap" data-allow-reuse="${allowReuse ? 'true' : 'false'}">
      <div class="rack-rules">
        ${reqBadgeHtml}
        ${reuseBadgeHtml}
      </div>

      ${
        checklistOps.length
          ? `
            <div class="nr-op-checklist" id="nr-op-checklist" aria-label="Operations used">
              ${checklistPillsHtml}
              <span class="nr-op-count" id="nr-op-count">0/${checklistOps.length} ops</span>
            </div>
          `
          : ''
      }

      <div class="nr-expr-bar" id="nr-expr-bar">
        <div class="nr-expr-tokens" id="nr-expr-tokens" aria-live="polite">
          ${renderNumberRackTokensHtml([])}
        </div>
        <div class="nr-expr-eval" id="nr-expr-eval" style="display:none;" aria-live="polite"></div>
      </div>

      <div class="nr-rack-tray">
        <div
          class="number-rack-grid"
          id="number-rack-grid"
          style="--rack-cols: ${cols};"
          role="group"
          aria-label="Available numbers"
        >
          ${numTilesHtml}
        </div>
        <div class="op-rack-grid" id="op-rack-grid" role="group" aria-label="Operators">
          ${opTilesHtml}
        </div>
      </div>

      <div class="rack-actions">
        <button type="button" class="rack-action-btn" data-action="nr-backspace">⌫ Delete</button>
        <button type="button" class="rack-action-btn" data-action="nr-shuffle">⇄ Shuffle</button>
        <button type="button" class="rack-action-btn" data-action="nr-clear">Clear</button>
      </div>

      <div class="rack-status" id="nr-status" aria-live="polite"></div>

      <button class="btn btn-primary" type="button" id="submit-btn" data-action="submit-answer">
        Submit Answer
      </button>
    </div>
  `;
}

export function isMathKeypadQuestion(question) {
  return (
    question.type === 'dynamic_eval' ||
    ['fraction', 'math', 'exponent', 'expression', 'equation'].includes(question.inputMode)
  );
}

export function renderQuestion({ dayNumber, question, index, total, tiles = [], isTestMode = false }) {
  let mechanicHtml = '';

  if (question.type === 'grid_hunt') {
    mechanicHtml = renderLeadInStage(renderGridHunt(tiles));
  } else if (question.type === 'visual_grid_hunt') {
    const dealtTiles = tiles.length ? tiles : dealVisualGrid(question);
    mechanicHtml = renderLeadInStage(renderVisualGridHunt(dealtTiles, question));
  } else if (question.type === 'letter_rack') {
    mechanicHtml = renderLeadInStage(renderLetterRack(question));
  } else if (question.type === 'number_rack') {
    mechanicHtml = renderLeadInStage(renderNumberRack(question));
  } else {
    const vennHtml =
      question.type === 'venn'
        ? renderVennDiagram(question.leftLabel, question.rightLabel)
        : '';
    const usesMathPad = isMathKeypadQuestion(question);
    const inputHtml = usesMathPad
      ? renderMathKeypad(question)
      : renderStandardInput(question);
    mechanicHtml = vennHtml + renderLeadInStage(inputHtml, { compact: !usesMathPad });
  }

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
      </div>
      <h2 class="q-prompt">${formatMathHtml(question.prompt)}</h2>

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
   4. Spell-Check, Ambiguity Prompt, Retry Prompt & Rarity Escalator Reveal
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

export function renderRetryPrompt({ submittedText, result }) {
  const hint =
    result.feedback && result.feedback !== 'Not in the accepted answer bank.'
      ? result.feedback
      : 'Not quite — try again before time runs out!';

  return `
    <div class="feedback-box" role="status" aria-live="polite">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
        <span class="rarity-badge badge-miss">Try Again</span>
        <span class="muted" style="font-size:0.85rem;">“${formatMathHtml(submittedText)}”</span>
      </div>
      <p style="margin:0.45rem 0 0; font-size:0.9rem;">${escapeHtml(hint)}</p>
    </div>
  `;
}

export function renderFeedback({ question, result, isLast, timedOut, autoSubmitted = false }) {
  const isScored = result.points > 0 && result.rarity !== 'miss';
  const initialHeadline = isScored
    ? '+0 pts'
    : timedOut
      ? 'Time’s up! · 0 pts'
      : '0 pts';

  const noteText =
    result.mathillionNote || (result.rarity === 'mathillion' ? question.mathillionNote : '');
  let noteHtml = '';

  if (question.type !== 'dynamic_eval') {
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
    <div class="feedback-box reveal-box ${isScored ? 'is-climbing' : 'landed-miss'}" id="reveal-box">
      <div class="reveal-pts-header">
        <strong class="reveal-pts-value" id="reveal-pts">${initialHeadline}</strong>
        ${autoSubmitted ? '<span class="reveal-buzzer-note" id="reveal-buzzer" style="display:none;">at the buzzer!</span>' : ''}
      </div>

      ${escalatorHtml}

      <div class="reveal-footer ${isScored ? 'is-pending' : ''}" id="reveal-footer">
        ${noteHtml}
        <button
          class="btn btn-primary"
          type="button"
          data-action="next-question"
          style="margin-top:0.85rem;"
        >
          ${isLast ? 'View Summary →' : 'Next Question →'}
        </button>
      </div>
    </div>
  `;
}

/* =========================================
   5. Post-Round Summary with Personal Discovery Tracker
   ========================================= */
function normalizeCompareKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, '')
    .trim();
}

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

function formatSummaryAnswer(value, question) {
  const str = String(value ?? '').trim();
  if (!str) return '';

  if (/<svg[\s>]/i.test(str) || /<img[\s>]/i.test(str)) {
    return str;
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

  if (question?.type === 'grid_hunt' || question?.type === 'visual_grid_hunt') {
    return formatGridTileHtml(str);
  }

  if (question && (question.type === 'number_rack' || isMathKeypadQuestion(question))) {
    const isPlainWords = /^[a-zA-Z]{2,}(?:[\s'-][a-zA-Z]+)*$/.test(str);
    if (!isPlainWords) {
      return formatMathHtml(`$${convertPlainExprToLatex(str)}$`);
    }
  }

  return formatMathHtml(str.charAt(0).toUpperCase() + str.slice(1));
}

function renderFoundSoFar({
  question,
  foundByRarity,
  currentAnswer,
  currentRarity,
  isNewDiscovery,
  rarityMeta
}) {
  const currentKey = currentAnswer ? normalizeCompareKey(currentAnswer) : '';

  const tierGroupsHtml = REVIEW_TIERS.map((tierKey) => {
    const items = Array.isArray(foundByRarity?.[tierKey]) ? foundByRarity[tierKey] : [];
    if (!items.length) return '';

    const meta = rarityMeta[tierKey];
    const chipsHtml = items
      .map((ans) => {
        const isCurrent =
          tierKey === currentRarity &&
          currentKey &&
          normalizeCompareKey(ans) === currentKey;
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
    ? 'Replay All Questions'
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
        <span class="q-type-tag">${isTestMode ? 'Test Mode · All Questions' : `Day ${dayEntry.day} · ${isToday ? 'Today’s Game' : 'Archive Complete'}`}</span>
        <div class="score-big">${totalScore} <span class="muted" style="font-size:1rem; font-weight:700;">/ ${maxScore}</span></div>
        ${personalBestHtml}
      </div>

      <div class="review-list">${reviewItemsHtml}</div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button
          class="btn btn-primary"
          type="button"
          data-action="${isTestMode ? 'play-all-test' : 'play-day'}"
          ${isTestMode ? '' : `data-day="${dayEntry.day}"`}
        >
          ${replayLabel}
        </button>
        <button class="btn btn-secondary" type="button" data-action="go-home">
          Return Home
        </button>
      </div>
    </section>
  `;
}