/**
 * Math-illion View Renderers
 * Renders Home, Maths-formatted Questions, Grid Hunt with Lock-In, Scientific Calculator & Review.
 */

const REVIEW_TIERS = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];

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
   1. Mathematical Typesetting Formatter
   ========================================= */
function renderInlineMathSegment(expr) {
  let s = escapeHtml(String(expr ?? '').trim());

  s = s.replace(/\\text\{([^{}]+)\}/g, '$1');
  s = s.replace(
    /\\sqrt\{([^{}]+)\}/g,
    '<span class="math-sqrt"><span class="math-rad-sign">√</span><span class="math-radicand">$1</span></span>'
  );

  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(
      /\\frac\{((?:[^{}]|\{[^{}]*\})+)\}\{((?:[^{}]|\{[^{}]*\})+)\}/g,
      '<span class="math-frac"><span class="math-num">$1</span><span class="math-den">$2</span></span>'
    );
  }

  s = s.replace(/\^\{((?:[^{}]|\{[^{}]*\})+)\}/g, '<sup>$1</sup>');
  s = s.replace(/\^(-?[0-9a-zA-Z]+)/g, '<sup>$1</sup>');

  s = s
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\pi/g, 'π')
    .replace(/\\circ/g, '°')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan');

  s = s.replace(/(<[^>]+>)|(\bx\b)/g, (match, tag) =>
    tag ? tag : '<var class="math-var">x</var>'
  );

  return s;
}

export function formatMathHtml(text) {
  const raw = String(text ?? '');

  if (raw.includes('$')) {
    return raw
      .split(/(\$[^$]+\$)/g)
      .map((part) => {
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          return renderInlineMathSegment(part.slice(1, -1));
        }
        return formatPlainMathTokens(escapeHtml(part));
      })
      .join('');
  }

  return formatPlainMathTokens(escapeHtml(raw));
}

function formatPlainMathTokens(escaped) {
  let out = escaped;

  // Compact numeric fractions like 1/2, 3/4, 5/8 (no spaces around /) -> stacked fractions
  out = out.replace(
    /(<[^>]+>)|\b(\d+)\/(\d+)\b/g,
    (match, tag, num, den) =>
      tag
        ? tag
        : `<span class="math-frac"><span class="math-num">${num}</span><span class="math-den">${den}</span></span>`
  );

  // Caret exponents like 2^5 or x^3 -> <sup>
  out = out.replace(
    /(<[^>]+>)|\^(-?[0-9a-zA-Z]+)/g,
    (match, tag, exp) => (tag ? tag : `<sup>${exp}</sup>`)
  );

  // Unicode vulgar fractions -> stacked fractions
  out = out
    .replace(/½/g, '<span class="math-frac"><span class="math-num">1</span><span class="math-den">2</span></span>')
    .replace(/¾/g, '<span class="math-frac"><span class="math-num">3</span><span class="math-den">4</span></span>')
    .replace(/⅓/g, '<span class="math-frac"><span class="math-num">1</span><span class="math-den">3</span></span>')
    .replace(/⅔/g, '<span class="math-frac"><span class="math-num">2</span><span class="math-den">3</span></span>');

  // Unicode superscripts -> <sup>
  out = out
    .replace(/²/g, '<sup>2</sup>')
    .replace(/³/g, '<sup>3</sup>')
    .replace(/⁴/g, '<sup>4</sup>')
    .replace(/⁶/g, '<sup>6</sup>');

  // Standalone variable x outside HTML tags
  out = out.replace(
    /(<[^>]+>)|((?<![a-zA-Z])x(?![a-zA-Z]))/g,
    (match, tag) => (tag ? tag : '<var class="math-var">x</var>')
  );

  return out;
}

/* =========================================
   2. Home, Loading & Error Views
   ========================================= */
export function renderLoading() {
  return `
    <section class="card" style="text-align:center;">
      <p class="muted" style="margin:0.5rem 0;">Loading question banks…</p>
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

export function renderHome({ stats, totalQuestions, playedToday }) {
  return `
    <section class="card">
      <span class="q-type-tag">Daily GCSE Challenge</span>
      <h2 style="margin:0 0 0.5rem;">Think Beyond the Obvious</h2>
      <p class="muted" style="margin:0 0 1.15rem;">
        Answer 5 rapid-fire GCSE maths prompts. Obscure answers score higher—hunt down the
        <strong>One in a Math-illion</strong> jackpot for 100 pts.
      </p>

      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:0.5rem; margin-bottom:1.25rem; text-align:center;">
        <div style="background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:0.65rem 0.4rem;">
          <div style="font-size:1.3rem; font-weight:800;">${stats.currentStreak}</div>
          <div class="muted" style="font-size:0.72rem; text-transform:uppercase;">Streak</div>
        </div>
        <div style="background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:0.65rem 0.4rem;">
          <div style="font-size:1.3rem; font-weight:800;">${stats.bestScore}</div>
          <div class="muted" style="font-size:0.72rem; text-transform:uppercase;">Best Pts</div>
        </div>
        <div style="background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:0.65rem 0.4rem;">
          <div style="font-size:1.3rem; font-weight:800; color:var(--rarity-mythic);">${stats.mathillionCount}</div>
          <div class="muted" style="font-size:0.72rem; text-transform:uppercase;">Mathillions</div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button class="btn btn-primary" type="button" data-action="start-daily">
          ${playedToday ? 'Replay Today’s Challenge' : 'Play Daily Challenge (5 Qs)'}
        </button>
        <button class="btn btn-secondary" type="button" data-action="start-practice">
          Random Practice Round (5 of ${totalQuestions})
        </button>
      </div>
    </section>
  `;
}

/* =========================================
   3. Question Mechanics & Venn Diagram
   ========================================= */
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

function renderGridHunt(tiles) {
  const buttons = tiles
    .map(
      (tile, idx) => `
        <button
          type="button"
          class="grid-tile"
          data-action="select-tile"
          data-index="${idx}"
        ><span class="grid-tile-inner">${formatMathHtml(tile.html)}</span></button>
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

function renderMathKeypad(question) {
  const isFullSci = question.type === 'dynamic_eval' || question.inputMode === 'math';
  const keySet = isFullSci ? SCI_KEYS : FRACTION_MATH_KEYS;
  const emptyPrompt = isFullSci
    ? 'Build an equation with x…'
    : 'Enter your answer…';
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
    ['fraction', 'math', 'exponent'].includes(question.inputMode)
  );
}

export function renderQuestion({ question, index, total, tiles = [] }) {
  let mechanicHtml = '';

  if (question.type === 'grid_hunt') {
    mechanicHtml = renderGridHunt(tiles);
  } else {
    const vennHtml =
      question.type === 'venn'
        ? renderVennDiagram(question.leftLabel, question.rightLabel)
        : '';
    const inputHtml = isMathKeypadQuestion(question)
      ? renderMathKeypad(question)
      : renderStandardInput(question);
    mechanicHtml = vennHtml + inputHtml;
  }

  return `
    <section class="card">
      <div class="hud-row">
        <span class="q-counter">Question ${index + 1} / ${total}</span>
        <span class="timer-pill" id="timer-pill">⏱ ${question.timeLimit}s</span>
      </div>
      <div class="timer-track">
        <div class="timer-fill" id="timer-fill"></div>
      </div>

      <div class="q-type-wrap">
        <span class="q-type-tag">${escapeHtml(question.typeLabel)}</span>
      </div>
      <h2 class="q-prompt">${formatMathHtml(question.prompt)}</h2>

      ${mechanicHtml}
      <div id="feedback-slot"></div>
    </section>
  `;
}

/* =========================================
   4. Spell-Check, Retry Prompt & Final Feedback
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
  const badgeClass = `badge-${result.css}`;
  const headline = timedOut
    ? 'Time’s up! · 0 pts'
    : autoSubmitted
      ? `+${result.points} pts (at the buzzer!)`
      : result.points > 0
        ? `+${result.points} pts`
        : '0 pts';

  let noteHtml = '';
  if (result.rarity === 'mathillion' && question.jackpotNote) {
    noteHtml = `<p style="margin:0.5rem 0 0; font-size:0.9rem;">${formatMathHtml(question.jackpotNote)}</p>`;
  } else if (timedOut && result.suggestion) {
    noteHtml = `<p class="muted" style="margin:0.45rem 0 0; font-size:0.9rem;">Did you mean <strong>${escapeHtml(result.suggestion)}</strong>?</p>`;
  } else if (result.feedback) {
    noteHtml = `<p class="muted" style="margin:0.45rem 0 0; font-size:0.9rem;">${formatMathHtml(result.feedback)}</p>`;
  }

  return `
    <div class="feedback-box">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
        <span class="rarity-badge ${badgeClass}">${escapeHtml(result.label)}</span>
        <strong>${headline}</strong>
      </div>
      ${noteHtml}
      <button
        class="btn btn-primary"
        type="button"
        data-action="next-question"
        style="margin-top:0.85rem;"
      >
        ${isLast ? 'View Round Summary →' : 'Next Question →'}
      </button>
    </div>
  `;
}

/* =========================================
   5. Post-Round Collapsible Review
   ========================================= */
function renderTierBreakdown(question, rarityMeta) {
  if (question.type === 'dynamic_eval') {
    return REVIEW_TIERS.map((key) => {
      const text = question.tierSummaries?.[key];
      if (!text) return '';
      const meta = rarityMeta[key];
      return `
        <div class="tier-row">
          <span class="rarity-badge badge-${meta.css}">${escapeHtml(meta.label)}</span>
          <span>${formatMathHtml(text)}</span>
        </div>
      `;
    }).join('');
  }

  if (question.type === 'grid_hunt') {
    return REVIEW_TIERS.map((key) => {
      const items = (question.tiles || []).filter((t) => t.rarity === key);
      if (!items.length) return '';
      const meta = rarityMeta[key];
      const joined = items.map((t) => formatMathHtml(t.html)).join(', ');
      return `
        <div class="tier-row">
          <span class="rarity-badge badge-${meta.css}">${escapeHtml(meta.label)}</span>
          <span>${joined}</span>
        </div>
      `;
    }).join('');
  }

  return REVIEW_TIERS.map((key) => {
    const meta = rarityMeta[key];
    const list = question.tiers?.[key] || [];
    let display = list.slice(0, 8).join(', ');
    if (list.length > 8) display += ` (+${list.length - 8} more)`;
    if (key === 'epic' && question.epicSummary) {
      display = question.epicSummary;
    }
    if (!display) return '';
    return `
      <div class="tier-row">
        <span class="rarity-badge badge-${meta.css}">${escapeHtml(meta.label)}</span>
        <span>${formatMathHtml(display)}</span>
      </div>
    `;
  }).join('');
}

export function renderSummary({ history, totalScore, stats, rarityMeta, mode }) {
  const maxScore = history.length * (rarityMeta.mathillion?.points || 100);

  const itemsHtml = history
    .map((entry, idx) => {
      const { question, answerDisplay, result, timedOut } = entry;
      const shownAnswerHtml = timedOut
        ? 'Timed out'
        : answerDisplay
          ? formatMathHtml(answerDisplay)
          : 'No answer';

      const jackpotHtml = question.jackpotNote
        ? `<p class="muted" style="margin:0.5rem 0 0.65rem;"><strong>Mathillion note:</strong> ${formatMathHtml(question.jackpotNote)}</p>`
        : '';

      return `
        <details class="review-item">
          <summary class="review-summary">
            <div class="review-meta">
              <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                <span class="rarity-badge badge-${result.css}">${escapeHtml(result.label)}</span>
                <strong style="font-size:0.85rem;">+${result.points} pts</strong>
              </div>
              <span class="review-preview">Q${idx + 1}: ${shownAnswerHtml}</span>
            </div>
            <span class="review-chevron" aria-hidden="true">▼</span>
          </summary>

          <div class="review-body">
            <p style="margin:0 0 0.5rem;"><strong>${formatMathHtml(question.prompt)}</strong></p>
            ${entry.result.feedback ? `<p class="muted" style="margin:0 0 0.5rem;">${formatMathHtml(entry.result.feedback)}</p>` : ''}
            ${jackpotHtml}
            ${renderTierBreakdown(question, rarityMeta)}
          </div>
        </details>
      `;
    })
    .join('');

  return `
    <section class="card">
      <div class="score-hero">
        <span class="q-type-tag">${mode === 'daily' ? 'Daily Challenge Complete' : 'Practice Round Complete'}</span>
        <div class="score-big">${totalScore} <span class="muted" style="font-size:1rem; font-weight:700;">/ ${maxScore}</span></div>
        <p class="muted" style="margin:0;">
          Streak: <strong>${stats.currentStreak}</strong> · Personal Best: <strong>${stats.bestScore}</strong>
        </p>
      </div>

      <div class="review-list">${itemsHtml}</div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button class="btn btn-primary" type="button" data-action="start-practice">
          Play Another Random Round
        </button>
        <button class="btn btn-secondary" type="button" data-action="go-home">
          Back to Home
        </button>
      </div>
    </section>
  `;
}