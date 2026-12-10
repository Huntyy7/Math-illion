/**
 * Math-illion View Renderers
 * Renders Daily Home & Archive, Maths-formatted Questions, Grid Hunt, Scientific Calculator & Review.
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
   2. Home, Archive, Loading & Error Views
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

function formatAttemptLabel(attempts) {
  return attempts === 1 ? '1 attempt' : `${attempts} attempts`;
}

export function renderHome({ stats, streak, todayDay, previousDays, totalDays, maxRoundScore }) {
  const completedDaysCount = Object.values(stats.days || {}).filter((d) => d.completed).length;
  const todayRec = stats.days?.[String(todayDay.day)] || null;

  const todayMeta = todayRec
    ? todayRec.completed
      ? `Best: <strong>${todayRec.bestScore} / ${maxRoundScore}</strong> · ${formatAttemptLabel(todayRec.attempts)}`
      : `${formatAttemptLabel(todayRec.attempts)} started · Not finished yet`
    : `${todayDay.questions.length} unique challenges · Ready to play`;

  const archiveHtml = previousDays.length
    ? `
      <section class="card archive-section">
        <div class="archive-header">
          <h3 style="margin:0; font-size:1rem;">Previous Days</h3>
          <span class="muted" style="font-size:0.8rem;">${previousDays.length} available</span>
        </div>
        <div class="archive-list">
          ${previousDays
            .map((entry) => {
              const rec = stats.days?.[String(entry.day)] || null;
              const statusPill = rec?.completed
                ? `<span class="status-pill status-done">Best ${rec.bestScore}/${maxRoundScore}</span>`
                : `<span class="status-pill">Unplayed</span>`;
              const subline = rec
                ? `${formatAttemptLabel(rec.attempts)}${rec.hitMathillion ? ' · ★ Mathillion' : ''}`
                : `${entry.questions.length} questions`;

              return `
                <div class="archive-row">
                  <div class="day-meta">
                    <div class="day-meta-top">
                      <strong>Day ${entry.day}</strong>
                      ${statusPill}
                    </div>
                    <span class="muted" style="font-size:0.8rem;">${subline}</span>
                  </div>
                  <button
                    class="btn btn-secondary btn-compact"
                    type="button"
                    data-action="play-day"
                    data-day="${entry.day}"
                  >
                    ${rec?.attempts ? 'Replay' : 'Play'}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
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
          <div class="stat-val">${completedDaysCount}/${totalDays}</div>
          <div class="stat-lbl">Days Done</div>
        </div>
        <div class="stat-box">
          <div class="stat-val" style="color:var(--rarity-mathillion);">${stats.mathillionCount}</div>
          <div class="stat-lbl">Mathillions</div>
        </div>
      </div>

      <p class="muted" style="margin:0 0 0.85rem; font-size:0.88rem; text-align:center;">
        ${todayMeta}
      </p>

      <button
        class="btn btn-primary"
        type="button"
        data-action="play-day"
        data-day="${todayDay.day}"
      >
        ${todayRec?.attempts ? 'Replay Today’s Game' : 'Play Today’s Game'}
      </button>
    </section>

    ${archiveHtml}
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

export function renderQuestion({ dayNumber, question, index, total, tiles = [] }) {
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
        <span class="q-counter">Day ${dayNumber} · Q${index + 1} / ${total}</span>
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

  const noteText = result.mathillionNote || (result.rarity === 'mathillion' ? question.mathillionNote : '');
  let noteHtml = '';

  if (result.rarity === 'mathillion' && noteText) {
    noteHtml = `<p style="margin:0.5rem 0 0; font-size:0.9rem;">${formatMathHtml(noteText)}</p>`;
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
        ${isLast ? 'View Day Summary →' : 'Next Question →'}
      </button>
    </div>
  `;
}

/* =========================================
   5. Post-Round Collapsible Review
   ========================================= */
function renderTierBreakdown(question, rarityMeta) {
  if (question.type === 'grid_hunt') {
    return `<p class="muted" style="margin:0.35rem 0 0;">Unpicked tiles stay hidden so every replay deals a fresh 16-tile hunt.</p>`;
  }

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

export function renderSummary({
  dayEntry,
  isToday,
  history,
  totalScore,
  dayRecord,
  streak,
  rarityMeta
}) {
  const maxScore = history.length * (rarityMeta.mathillion?.points || 100);

  const itemsHtml = history
    .map((entry, idx) => {
      const { question, answerDisplay, result, timedOut } = entry;
      const shownAnswerHtml = timedOut
        ? 'Timed out'
        : answerDisplay
          ? formatMathHtml(answerDisplay)
          : 'No answer';

      const noteText =
        result.mathillionNote ||
        (question.type !== 'grid_hunt' ? question.mathillionNote : '');
      const noteHtml = noteText
        ? `<p class="muted" style="margin:0.5rem 0 0.65rem;"><strong>Mathillion note:</strong> ${formatMathHtml(noteText)}</p>`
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
            ${noteHtml}
            ${renderTierBreakdown(question, rarityMeta)}
          </div>
        </details>
      `;
    })
    .join('');

  return `
    <section class="card">
      <div class="score-hero">
        <span class="q-type-tag">Day ${dayEntry.day} · ${isToday ? 'Today’s Game' : 'Archive Complete'}</span>
        <div class="score-big">${totalScore} <span class="muted" style="font-size:1rem; font-weight:700;">/ ${maxScore}</span></div>
        <p class="muted" style="margin:0; font-size:0.9rem;">
          Day Best: <strong>${dayRecord.bestScore}</strong> ·
          Attempts: <strong>${dayRecord.attempts}</strong> ·
          Streak: <strong>${streak}</strong>
        </p>
      </div>

      <div class="review-list">${itemsHtml}</div>

      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        <button
          class="btn btn-primary"
          type="button"
          data-action="play-day"
          data-day="${dayEntry.day}"
        >
          Replay Day ${dayEntry.day}
        </button>
        <button class="btn btn-secondary" type="button" data-action="go-home">
          Back to Home
        </button>
      </div>
    </section>
  `;
}