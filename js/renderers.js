/**
 * Math-illion View Renderers
 * Pure HTML renderers for Home, Question mechanics, Retry/Spellcheck, Feedback, and Review.
 */

const REVIEW_TIERS = ['mathillion', 'epic', 'rare', 'uncommon', 'common'];
const OP_KEYS = new Set(['+', '-', '×', '÷', '=', '(', ')', '^', '√', '.', '!']);
const CLEAR_KEYS = new Set(['⌫', 'C']);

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
   1. Home, Loading & Error Views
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
   2. Question Mechanics & SVG Venn
   ========================================= */
function wrapSvgText(text, maxChars = 16) {
  const words = String(text ?? '').split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    if (current && (current + ' ' + word).length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

function renderVennSvg(leftLabel, rightLabel) {
  const leftLines = wrapSvgText(leftLabel);
  const rightLines = wrapSvgText(rightLabel);

  const renderLines = (lines, x) =>
    lines
      .map((line, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : 14}">${escapeHtml(line)}</tspan>`)
      .join('');

  return `
    <div class="venn-wrap">
      <svg class="venn-svg" viewBox="0 0 320 185" role="img" aria-label="Venn diagram intersection">
        <text class="venn-label" x="82" y="18">${renderLines(leftLines, 82)}</text>
        <text class="venn-label" x="238" y="18">${renderLines(rightLines, 238)}</text>
        <circle class="venn-circle" cx="116" cy="110" r="64" />
        <circle class="venn-circle" cx="204" cy="110" r="64" />
        <path class="venn-lens" d="M 160 63.52 A 64 64 0 0 1 160 156.48 A 64 64 0 0 1 160 63.52 Z" />
        <text x="160" y="116" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="800">?</text>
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
        >${tile.html}</button>
      `
    )
    .join('');

  return `<div class="grid-hunt" id="grid-hunt">${buttons}</div>`;
}

function renderEquationKeypad(keys) {
  const buttons = keys
    .map((key) => {
      let extra = '';
      if (CLEAR_KEYS.has(key)) extra = ' key-clear';
      else if (OP_KEYS.has(key)) extra = ' key-op';
      return `
        <button
          type="button"
          class="key-btn${extra}"
          data-action="key-press"
          data-key="${escapeHtml(key)}"
        >${escapeHtml(key)}</button>
      `;
    })
    .join('');

  return `
    <div id="math-display" class="math-display is-empty" aria-live="polite">
      Tap keys to build equation…
    </div>
    <div class="keypad-grid">${buttons}</div>
    <button class="btn btn-primary" type="button" id="submit-btn" data-action="submit-answer">
      Lock In Equation
    </button>
  `;
}

function renderStandardInput(question) {
  const inputModeAttr = question.inputMode === 'numeric' ? 'numeric' : 'text';
  const placeholder = question.placeholder || 'Type your answer…';

  return `
    <form id="answer-form" autocomplete="off">
      <input
        id="answer-input"
        class="text-input"
        type="text"
        inputmode="${inputModeAttr}"
        autocapitalize="off"
        spellcheck="false"
        placeholder="${escapeHtml(placeholder)}"
        aria-label="Your answer"
      />
      <button class="btn btn-primary" type="submit" id="submit-btn">
        Submit Answer
      </button>
    </form>
  `;
}

export function renderQuestion({ question, index, total, tiles = [] }) {
  let mechanicHtml = '';

  if (question.type === 'grid_hunt') {
    mechanicHtml = renderGridHunt(tiles);
  } else if (question.type === 'dynamic_eval') {
    mechanicHtml = renderEquationKeypad(question.keys || []);
  } else {
    const vennHtml =
      question.type === 'venn'
        ? renderVennSvg(question.leftLabel, question.rightLabel)
        : '';
    mechanicHtml = vennHtml + renderStandardInput(question);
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

      <span class="q-type-tag">${escapeHtml(question.typeLabel)} · ${escapeHtml(question.strand)}</span>
      <h2 class="q-prompt">${escapeHtml(question.prompt)}</h2>

      ${mechanicHtml}
      <div id="feedback-slot"></div>
    </section>
  `;
}

/* =========================================
   3. Retry Prompt & Final Inline Feedback
   ========================================= */
export function renderRetryPrompt({ submittedText, result }) {
  const hint =
    result.feedback && result.feedback !== 'Not in the accepted answer bank.'
      ? result.feedback
      : 'Not quite — try again before time runs out!';

  const suggestionBtn = result.suggestion
    ? `
      <button
        type="button"
        class="btn btn-secondary"
        data-action="apply-suggestion"
        data-suggestion="${escapeHtml(result.suggestion)}"
        style="margin-top:0.65rem;"
      >
        Did you mean <strong>${escapeHtml(result.suggestion)}</strong>?
      </button>
    `
    : '';

  return `
    <div class="feedback-box" role="status" aria-live="polite">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
        <span class="rarity-badge badge-miss">Try Again</span>
        <span class="muted" style="font-size:0.85rem;">“${escapeHtml(submittedText)}”</span>
      </div>
      <p style="margin:0.45rem 0 0; font-size:0.9rem;">${escapeHtml(hint)}</p>
      ${suggestionBtn}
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
    noteHtml = `<p style="margin:0.5rem 0 0; font-size:0.9rem;">${escapeHtml(question.jackpotNote)}</p>`;
  } else if (timedOut && result.suggestion) {
    noteHtml = `<p class="muted" style="margin:0.45rem 0 0; font-size:0.9rem;">Did you mean <strong>${escapeHtml(result.suggestion)}</strong>?</p>`;
  } else if (result.feedback) {
    noteHtml = `<p class="muted" style="margin:0.45rem 0 0; font-size:0.9rem;">${escapeHtml(result.feedback)}</p>`;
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
   4. Post-Round Collapsible Review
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
          <span>${escapeHtml(text)}</span>
        </div>
      `;
    }).join('');
  }

  if (question.type === 'grid_hunt') {
    return REVIEW_TIERS.map((key) => {
      const items = (question.tiles || []).filter((t) => t.rarity === key);
      if (!items.length) return '';
      const meta = rarityMeta[key];
      const joined = items.map((t) => t.html).join(', ');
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
        <span>${escapeHtml(display)}</span>
      </div>
    `;
  }).join('');
}

export function renderSummary({ history, totalScore, stats, rarityMeta, mode }) {
  const maxScore = history.length * (rarityMeta.mathillion?.points || 100);

  const itemsHtml = history
    .map((entry, idx) => {
      const { question, answerDisplay, result, timedOut } = entry;
      const shownAnswer = timedOut
        ? 'Timed out'
        : answerDisplay || 'No answer';

      const jackpotHtml = question.jackpotNote
        ? `<p class="muted" style="margin:0.5rem 0 0.65rem;"><strong>Mathillion note:</strong> ${escapeHtml(question.jackpotNote)}</p>`
        : '';

      return `
        <details class="review-item">
          <summary class="review-summary">
            <div class="review-meta">
              <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                <span class="rarity-badge badge-${result.css}">${escapeHtml(result.label)}</span>
                <strong style="font-size:0.85rem;">+${result.points} pts</strong>
              </div>
              <span class="review-preview">Q${idx + 1}: ${escapeHtml(shownAnswer)}</span>
            </div>
            <span class="review-chevron" aria-hidden="true">▼</span>
          </summary>

          <div class="review-body">
            <p style="margin:0 0 0.5rem;"><strong>${escapeHtml(question.prompt)}</strong></p>
            ${entry.result.feedback ? `<p class="muted" style="margin:0 0 0.5rem;">${escapeHtml(entry.result.feedback)}</p>` : ''}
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