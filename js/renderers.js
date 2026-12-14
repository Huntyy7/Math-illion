/**
 * Math-illion View Renderers
 * Renders Daily Home, Previous Days Archive, Maths-formatted Questions,
 * 5s Lead-In Veil, Grid Hunt, Scientific Calculator, Escalator Reveal & Summary.
 */

const REVIEW_TIERS = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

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

  // Convert balanced roots, absolute value, and parenthesised exponents recursively
  s = replaceBalancedPrefix(s, '√(', (inner) => `\\sqrt{${inner}}`);
  s = replaceBalancedPrefix(s, '∛(', (inner) => `\\sqrt[3]{${inner}}`);
  s = replaceBalancedPrefix(s, 'abs(', (inner) => `\\left|${inner}\\right|`, true);
  s = replaceBalancedPrefix(s, '^(', (inner) => `^{${inner}}`);

  // Convert unparenthesised roots and simple exponents
  s = s
    .replace(/√([0-9a-zA-Z.π]+)/g, '\\sqrt{$1}')
    .replace(/∛([0-9a-zA-Z.π]+)/g, '\\sqrt[3]{$1}')
    .replace(/\^(-?[0-9a-zA-Z.π]+)/g, '^{$1}');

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

  if (raw.includes('$')) {
    return raw
      .split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g)
      .map((part) => {
        if (
          (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) ||
          (part.startsWith('$') && part.endsWith('$') && part.length > 2)
        ) {
          return escapeHtml(part);
        }
        return formatPlainMathTokens(escapeHtml(part));
      })
      .join('');
  }

  return formatPlainMathTokens(escapeHtml(raw));
}

function formatPlainMathTokens(escaped) {
  let out = escaped.replace(/&lt;br\s*\/?&gt;|\n/gi, '<br>');

  out = out.replace(
    /(<[^>]+>)|\b(\d+)\/(\d+)\b/g,
    (match, tag, num, den) =>
      tag
        ? tag
        : `<span class="math-frac"><span class="math-num">${num}</span><span class="math-den">${den}</span></span>`
  );

  out = out.replace(
    /(<[^>]+>)|\^(-?[0-9a-zA-Z]+)/g,
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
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

function getKeypadEmptyPrompt(question) {
  if (question.placeholder) return question.placeholder;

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
        <span class="q-type-tag">${escapeHtml(question.typeLabel)}</span>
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

function formatSummaryAnswer(value, question) {
  const str = String(value ?? '').trim();
  if (!str) return '';

  if (str.includes('$')) {
    return formatMathHtml(str);
  }

  if (question?.type === 'grid_hunt') {
    return formatGridTileHtml(str);
  }

  if (question && isMathKeypadQuestion(question)) {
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