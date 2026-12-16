html,
body,
button,
a,
input,
summary,
.grid-tile,
.key-btn,
.btn,
.leadin-veil {
  touch-action: manipulation;
}

/* =========================================
   1. Header Alignment, Layout Cards, Home Stats & Archive Page
   ========================================= */
.header-single-row {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 0.65rem;
  position: relative;
}

.header-single-row > :first-child {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0 !important;
  text-align: left !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-single-row h1 {
  margin: 0 !important;
  text-align: left !important;
  font-size: clamp(1.1rem, 4.5vw, 1.5rem);
  line-height: 1.1;
  white-space: nowrap;
}

.header-single-row p,
.header-single-row .subtitle,
.header-single-row .tagline {
  display: none !important;
}

.header-actions {
  position: static !important;
  transform: none !important;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  flex-shrink: 0;
  margin-left: auto;
}

.header-actions .header-home-btn,
.header-actions #home-btn {
  position: static !important;
  inset: auto !important;
  transform: none !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: auto;
  height: 34px;
  padding: 0 0.7rem;
  font-size: 0.84rem;
  line-height: 1;
  white-space: nowrap;
  flex-shrink: 0;
}

.header-actions .header-sound-btn {
  min-width: 36px;
  padding: 0 0.48rem;
  font-size: 0.92rem;
}

.card {
  background: var(--surface, #ffffff);
  border: 1px solid var(--border, #dcdce2);
  border-radius: 16px;
  padding: 1.25rem;
  box-shadow: 0 8px 24px rgba(15, 15, 18, 0.06);
  overflow: visible;
}

.today-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.stats-strip {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-bottom: 1rem;
  text-align: center;
}

.stat-box {
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
  border-radius: 10px;
  padding: 0.65rem 0.4rem;
}

.stat-val {
  font-size: 1.3rem;
  font-weight: 800;
}

.stat-lbl {
  font-size: 0.72rem;
  text-transform: uppercase;
  color: var(--text-muted, #52525b);
}

.archive-page-header {
  padding-bottom: 0.85rem;
  border-bottom: 1px solid var(--border, #dcdce2);
}

.archive-list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.day-accordion {
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
  border-radius: 12px;
  overflow: hidden;
}

.day-accordion-summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.85rem 0.95rem;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.day-accordion-summary::-webkit-details-marker {
  display: none;
}

.day-accordion-title {
  font-size: 1rem;
  font-weight: 800;
  color: var(--text, #111116);
}

.day-accordion-right {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.day-accordion-chevron {
  font-size: 0.72rem;
  color: var(--text-muted, #52525b);
  transition: transform 0.18s ease;
}

.day-accordion[open] .day-accordion-chevron {
  transform: rotate(180deg);
}

.day-accordion-body {
  padding: 0.85rem 0.95rem 0.95rem;
  border-top: 1px solid var(--border, #dcdce2);
  background: var(--surface, #ffffff);
}

.status-pill {
  font-size: 0.74rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  background: rgba(107, 114, 128, 0.14);
  color: #374151;
}

.status-pill.status-done {
  background: rgba(22, 163, 74, 0.14);
  color: #15803d;
}

/* =========================================
   2. Question HUD & Timers
   ========================================= */
.hud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.55rem;
}

.q-counter {
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted, #52525b);
}

.timer-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
  color: var(--text, #111116);
  transition: opacity 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.timer-pill.is-primed {
  opacity: 0.62;
  color: var(--text-muted, #52525b);
}

.timer-pill.is-urgent {
  background: rgba(220, 20, 60, 0.12);
  border-color: var(--crimson, #dc143c);
  color: #be123c;
  animation: pulseUrgent 0.6s ease-in-out infinite alternate;
}

.floating-timer-pill {
  position: fixed;
  top: calc(var(--vv-offset, 0px) + 8px);
  right: 12px;
  z-index: 50;
  display: none;
  align-items: center;
  gap: 0.3rem;
  padding: 0.28rem 0.7rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  background: var(--surface, #ffffff);
  border: 1.5px solid var(--border, #dcdce2);
  color: var(--text, #111116);
  box-shadow: 0 4px 14px rgba(15, 15, 18, 0.14);
  pointer-events: none;
}

.floating-timer-pill.is-visible {
  display: inline-flex;
}

.floating-timer-pill.is-urgent {
  background: #fff1f2;
  border-color: var(--crimson, #dc143c);
  color: #be123c;
}

@keyframes pulseUrgent {
  from { transform: scale(1); }
  to { transform: scale(1.06); }
}

.timer-track {
  width: 100%;
  height: 6px;
  background: rgba(15, 15, 18, 0.09);
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 1rem;
}

.timer-fill {
  height: 100%;
  width: 100%;
  background: var(--crimson, #dc143c);
  transition: width 0.2s linear, opacity 0.2s ease;
}

.timer-fill.is-primed {
  opacity: 0.3;
}

.timer-fill.is-urgent {
  background: #be123c;
}

.q-type-tag {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #be123c;
  background: rgba(220, 20, 60, 0.1);
  border: 1px solid rgba(220, 20, 60, 0.25);
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  margin-bottom: 0.65rem;
}

.q-prompt {
  font-size: 1.2rem;
  line-height: 1.38;
  margin: 0 0 1rem;
  color: var(--text, #111116);
  text-align: center;
}

.q-prompt svg:not(.katex svg),
.review-prompt svg:not(.katex svg) {
  max-width: 100%;
  height: auto;
  vertical-align: middle;
}

.muted {
  color: var(--text-muted, #52525b);
}

/* =========================================
   2b. 5s Question Lead-In Veil & Countdown Ring
   ========================================= */
.leadin-stage {
  position: relative;
}

.leadin-content {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.leadin-stage.is-veiled .leadin-content {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: scale(0.99);
}

.leadin-stage.is-unlocked .leadin-content {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: none;
}

.leadin-veil {
  position: absolute;
  inset: 0;
  z-index: 12;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  padding: 1rem;
  border-radius: 14px;
  background: rgba(247, 247, 250, 0.94);
  border: 1.5px solid var(--border, #dcdce2);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: opacity 0.2s ease, transform 0.2s ease, border-color 0.15s ease;
}

.leadin-veil:hover {
  border-color: rgba(220, 20, 60, 0.35);
}

.leadin-veil:active {
  transform: scale(0.992);
}

.leadin-veil.is-dismissing {
  opacity: 0;
  transform: scale(0.985);
  pointer-events: none;
}

.leadin-ring-wrap {
  position: relative;
  width: 82px;
  height: 82px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.leadin-ring-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.leadin-ring-track {
  fill: none;
  stroke: rgba(15, 15, 18, 0.09);
  stroke-width: 5.5;
}

.leadin-ring-progress {
  fill: none;
  stroke: var(--crimson, #dc143c);
  stroke-width: 5.5;
  stroke-linecap: round;
}

.leadin-count {
  position: absolute;
  font-size: 1.95rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--text, #111116);
}

.leadin-count.is-tick {
  animation: leadinTickPop 0.24s cubic-bezier(0.22, 1.4, 0.36, 1);
}

@keyframes leadinTickPop {
  0% { transform: scale(1.18); }
  100% { transform: scale(1); }
}

.leadin-skip-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.44rem 1.05rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: var(--crimson, #dc143c);
  background: var(--surface, #ffffff);
  border: 1.5px solid rgba(220, 20, 60, 0.32);
  box-shadow: 0 2px 8px rgba(15, 15, 18, 0.06);
}

/* Compact horizontal layout for standard single-field inputs (e.g. Venn) */
.leadin-stage--compact .leadin-veil {
  flex-direction: row;
  gap: 0.9rem;
  padding: 0.75rem 1rem;
}

.leadin-stage--compact .leadin-ring-wrap {
  width: 56px;
  height: 56px;
}

.leadin-stage--compact .leadin-count {
  font-size: 1.35rem;
}

.leadin-stage--compact .leadin-skip-pill {
  padding: 0.4rem 0.9rem;
  font-size: 0.82rem;
}

/* =========================================
   3. Text Inputs & Buttons
   ========================================= */
.text-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.85rem 1rem;
  margin-bottom: 0.75rem;
  font-size: max(16px, 1.05rem);
  font-family: inherit;
  color: var(--text, #111116);
  background: var(--surface-alt, #f7f7fa);
  border: 1.5px solid var(--border, #dcdce2);
  border-radius: 12px;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.text-input:focus {
  background: #ffffff;
  border-color: var(--crimson, #dc143c);
  box-shadow: 0 0 0 3px rgba(220, 20, 60, 0.16);
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  width: 100%;
  box-sizing: border-box;
  padding: 0.85rem 1.1rem;
  font-size: 0.98rem;
  font-weight: 700;
  font-family: inherit;
  border-radius: 12px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 0.08s ease, opacity 0.15s ease, background-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;
}

.btn:active:not(:disabled) {
  transform: scale(0.985);
}

.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--crimson, #dc143c);
  color: #ffffff;
  border-color: var(--crimson, #dc143c);
}

.btn-secondary {
  background: var(--surface-alt, #f7f7fa);
  color: var(--text, #111116);
  border-color: var(--border, #dcdce2);
}

.btn-spellcheck {
  background: #facc15;
  border-color: #eab308;
  color: #111116;
  font-weight: 700;
}

/* =========================================
   4. Grid Hunt (4x4) & Visual Grid Hunt (3x4) Boards & Single-Tile Reveal
   ========================================= */
.grid-hunt {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.4rem;
}

.visual-grid-hunt {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}

.grid-tile {
  min-height: 68px;
  padding: 0.45rem 0.15rem;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  font-family: KaTeX_Main, "Times New Roman", Times, serif;
  font-size: clamp(0.96rem, 4.2vw, 1.14rem);
  font-weight: 400;
  line-height: 1.2;
  color: var(--text, #111116);
  background: var(--surface-alt, #f7f7fa);
  border: 2px solid var(--border, #dcdce2);
  border-radius: 11px;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease, transform 0.1s ease, opacity 0.15s ease;
}

.grid-tile-inner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  line-height: 1.25;
}

.grid-tile .katex {
  font-size: 1.05em;
  white-space: nowrap;
}

/* Visual Grid Hunt Tiles (SVGs, diagrams & geometric shapes) */
.visual-grid-tile {
  aspect-ratio: 1 / 1;
  min-height: 0;
  padding: 0.15rem;
  white-space: normal;
  font-family: inherit;
}

.visual-grid-tile .grid-tile-inner {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  white-space: normal;
}

.visual-tile-graphic {
  flex: 1 1 0;
  width: 100%;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.visual-grid-tile svg:not(.katex svg),
.visual-grid-tile img {
  display: block;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  overflow: visible;
  flex-shrink: 1;
}

.visual-tile-label {
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.1;
  color: var(--text, #111116);
}

@media (hover: hover) {
  .grid-tile:not(:disabled):not(.is-selected):hover {
    border-color: rgba(220, 20, 60, 0.45);
    background: #ffffff;
  }
}

.grid-tile.is-selected {
  border-color: var(--crimson, #dc143c);
  background: rgba(220, 20, 60, 0.16);
  box-shadow: 0 0 0 2.5px var(--crimson, #dc143c), 0 4px 12px rgba(220, 20, 60, 0.2);
  transform: translateY(-1px);
}

.grid-tile.is-unpicked {
  opacity: 0.5;
}

.grid-tile.is-selected.reveal-common,
.grid-tile.reveal-common {
  border-color: #6b7280;
  background: rgba(107, 114, 128, 0.14);
  box-shadow: none;
}

.grid-tile.is-selected.reveal-uncommon,
.grid-tile.reveal-uncommon {
  border-color: #16a34a;
  background: rgba(22, 163, 74, 0.14);
  box-shadow: none;
}

.grid-tile.is-selected.reveal-rare,
.grid-tile.reveal-rare {
  border-color: #2563eb;
  background: rgba(37, 99, 235, 0.14);
  box-shadow: none;
}

.grid-tile.is-selected.reveal-epic,
.grid-tile.reveal-epic {
  border-color: #9333ea;
  background: rgba(147, 51, 234, 0.15);
  box-shadow: none;
}

.grid-tile.is-selected.reveal-mathillion,
.grid-tile.reveal-mathillion {
  border-color: #d97706;
  background: rgba(217, 119, 6, 0.18);
  box-shadow: none;
}

.grid-tile.is-selected.reveal-miss,
.grid-tile.reveal-miss {
  border-color: #dc143c;
  background: rgba(220, 20, 60, 0.14);
  box-shadow: none;
}

/* =========================================
   5. Venn Diagram & Responsive Headers
   ========================================= */
.venn-headers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  margin-bottom: 0.35rem;
  text-align: center;
  align-items: end;
}

.venn-header-col {
  font-size: 0.85rem;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text, #111116);
  word-wrap: break-word;
}

.venn-wrap {
  margin: 0.25rem 0 1rem;
  display: flex;
  justify-content: center;
}

.venn-svg {
  width: 100%;
  max-width: 330px;
  height: auto;
}

.venn-circle {
  fill: rgba(15, 15, 18, 0.03);
  stroke: rgba(15, 15, 18, 0.35);
  stroke-width: 1.75;
}

.venn-lens {
  fill: rgba(220, 20, 60, 0.65);
  stroke: var(--crimson, #dc143c);
  stroke-width: 1.75;
}

/* =========================================
   6. Proper Maths Typesetting & Scientific Calc
   ========================================= */
.math-var {
  font-style: italic;
  font-family: Georgia, "Times New Roman", serif;
  padding: 0 1px;
}

.math-frac {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  vertical-align: middle;
  margin: 0 0.16em;
  line-height: 1.08;
  font-size: 0.86em;
}

.math-num {
  padding: 0 0.22em 0.08em;
  border-bottom: 1.5px solid currentColor;
  text-align: center;
}

.math-den {
  padding: 0.08em 0.22em 0;
  text-align: center;
}

.math-sqrt {
  display: inline-flex;
  align-items: stretch;
  vertical-align: middle;
  margin: 0 0.1em;
}

.math-root-idx {
  font-size: 0.65em;
  align-self: flex-start;
  margin-right: -0.15em;
  margin-top: 0.05em;
}

.math-rad-sign {
  font-size: 1.08em;
  line-height: 1;
  padding-right: 1px;
}

.math-radicand {
  border-top: 1.5px solid currentColor;
  padding: 0.04em 0.2em 0 0.14em;
  line-height: 1.15;
}

.grid-tile sup,
.q-prompt sup,
.math-display sup,
.venn-header-col sup,
.found-chip sup,
.review-preview sup,
.review-prompt sup {
  font-size: 0.72em;
  line-height: 0;
  position: relative;
  vertical-align: baseline;
  top: -0.45em;
}

.math-display {
  width: 100%;
  box-sizing: border-box;
  min-height: 68px;
  margin-bottom: 0.65rem;
  padding: 0.75rem 0.9rem;
  background: var(--surface-alt, #f7f7fa);
  border: 1.5px solid var(--border, #dcdce2);
  border-radius: 12px;
  color: var(--text, #111116);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 1px;
  font-size: 1.35rem;
  font-weight: 600;
  overflow-x: auto;
}

.math-display.is-empty {
  justify-content: center;
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--text-muted, #52525b);
}

.math-slot {
  display: inline-block;
  min-width: 0.72em;
  min-height: 1.05em;
  border: 1px dashed rgba(15, 15, 18, 0.35);
  border-radius: 3px;
  vertical-align: middle;
}

.math-cursor {
  display: inline-block;
  width: 2px;
  height: 1.15em;
  background: var(--crimson, #dc143c);
  vertical-align: middle;
  margin: 0 1px;
  animation: cursorBlink 1s steps(1) infinite;
}

@keyframes cursorBlink {
  50% { opacity: 0; }
}

.sci-keypad {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.38rem;
  margin-bottom: 0.75rem;
}

.key-btn {
  padding: 0.58rem 0.2rem;
  min-height: 42px;
  font-size: 0.92rem;
  font-weight: 700;
  font-family: inherit;
  color: var(--text, #111116);
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
  border-radius: 10px;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.key-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.key-btn.key-fn {
  font-size: 0.8rem;
  background: #ececf1;
}

.key-btn.key-op {
  background: #e4e4ec;
}

.key-btn.key-clear {
  color: #be123c;
  background: rgba(220, 20, 60, 0.1);
  border-color: rgba(220, 20, 60, 0.28);
}

.key-btn.key-accent {
  background: var(--crimson, #dc143c);
  border-color: var(--crimson, #dc143c);
  color: #ffffff;
  font-weight: 800;
}

/* =========================================
   7. Rarity Escalator Reveal & Badges
   ========================================= */
.feedback-box {
  margin-top: 0.9rem;
  padding: 0.95rem 1rem;
  background: var(--surface-alt, #f7f7fa);
  border: 1.5px solid var(--border, #dcdce2);
  border-radius: 14px;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.reveal-box.landed-common {
  border-color: #9ca3af;
}

.reveal-box.landed-uncommon {
  border-color: #16a34a;
  box-shadow: 0 6px 18px rgba(22, 163, 74, 0.12);
}

.reveal-box.landed-rare {
  border-color: #2563eb;
  box-shadow: 0 8px 22px rgba(37, 99, 235, 0.16);
}

.reveal-box.landed-epic {
  border-color: #9333ea;
  box-shadow: 0 10px 26px rgba(147, 51, 234, 0.2);
}

.reveal-box.landed-mathillion {
  border-color: #d97706;
  box-shadow: 0 10px 30px rgba(217, 119, 6, 0.28);
}

.reveal-box.landed-miss {
  border-color: rgba(220, 20, 60, 0.35);
}

.reveal-pts-header {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  margin-bottom: 0.7rem;
  text-align: center;
}

.reveal-pts-value {
  font-size: 1.55rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  color: var(--text, #111116);
}

.reveal-pts-value.is-pop {
  animation: ptsPop 0.38s cubic-bezier(0.22, 1.4, 0.36, 1);
}

@keyframes ptsPop {
  0% { transform: scale(0.85); }
  55% { transform: scale(1.16); }
  100% { transform: scale(1); }
}

.reveal-buzzer-note {
  font-size: 0.78rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--crimson, #dc143c);
}

.escalator-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.34rem;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.escalator-wrap.is-done {
  cursor: default;
}

.escalator-rung {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.48rem 0.75rem;
  border-radius: 10px;
  background: var(--surface, #ffffff);
  border: 1.5px solid var(--border, #dcdce2);
  color: var(--text-muted, #52525b);
  opacity: 0.48;
  transform: scale(0.985);
  transition: transform 0.2s cubic-bezier(0.22, 1.35, 0.36, 1),
              opacity 0.18s ease,
              background-color 0.18s ease,
              border-color 0.18s ease,
              box-shadow 0.2s ease,
              color 0.18s ease;
}

.rung-indicator {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.45;
  flex-shrink: 0;
}

.rung-label {
  flex: 1;
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.rung-pts {
  font-size: 0.82rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.escalator-rung.is-passed {
  opacity: 0.78;
  transform: scale(0.995);
}

.escalator-rung.is-climbing {
  opacity: 1;
  transform: scale(1.02);
}

.escalator-rung.is-landed {
  opacity: 1;
  transform: scale(1.035);
  z-index: 2;
  animation: rungLandPop 0.38s cubic-bezier(0.22, 1.45, 0.36, 1);
}

.escalator-rung.is-climbing .rung-indicator,
.escalator-rung.is-landed .rung-indicator {
  opacity: 1;
}

@keyframes rungLandPop {
  0% { transform: scale(0.98); }
  55% { transform: scale(1.06); }
  100% { transform: scale(1.035); }
}

.rung-common.is-passed,
.rung-common.is-climbing {
  border-color: #6b7280;
  background: rgba(107, 114, 128, 0.14);
  color: #374151;
}
.rung-common.is-landed {
  border-color: #4b5563;
  background: #4b5563;
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(75, 85, 99, 0.25);
}

.rung-uncommon.is-passed,
.rung-uncommon.is-climbing {
  border-color: #16a34a;
  background: rgba(22, 163, 74, 0.15);
  color: #15803d;
}
.rung-uncommon.is-landed {
  border-color: #16a34a;
  background: #16a34a;
  color: #ffffff;
  box-shadow: 0 5px 14px rgba(22, 163, 74, 0.3);
}

.rung-rare.is-passed,
.rung-rare.is-climbing {
  border-color: #2563eb;
  background: rgba(37, 99, 235, 0.15);
  color: #1d4ed8;
}
.rung-rare.is-landed {
  border-color: #2563eb;
  background: #2563eb;
  color: #ffffff;
  box-shadow: 0 6px 18px rgba(37, 99, 235, 0.34);
}

.rung-epic.is-passed,
.rung-epic.is-climbing {
  border-color: #9333ea;
  background: rgba(147, 51, 234, 0.16);
  color: #7e22ce;
}
.rung-epic.is-landed {
  border-color: #9333ea;
  background: linear-gradient(135deg, #9333ea, #7c3aed);
  color: #ffffff;
  box-shadow: 0 8px 22px rgba(147, 51, 234, 0.38);
}

.rung-mathillion.is-climbing,
.rung-mathillion.is-landed {
  border-color: #b45309;
  background: linear-gradient(110deg, #d97706 0%, #f59e0b 45%, #fde047 50%, #f59e0b 55%, #d97706 100%);
  background-size: 220% 100%;
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(120, 53, 15, 0.35);
  box-shadow: 0 8px 26px rgba(217, 119, 6, 0.45);
  animation: rungLandPop 0.42s cubic-bezier(0.22, 1.45, 0.36, 1), goldShimmer 1.8s ease-in-out infinite;
}

@keyframes goldShimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}

.escalator-hint {
  text-align: center;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted, #52525b);
  margin-top: 0.2rem;
  opacity: 0.75;
}

.reveal-sparkles {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: visible;
  z-index: 4;
}

.reveal-spark {
  position: absolute;
  top: 24%;
  left: 50%;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--c, #f59e0b);
  opacity: 0;
  animation: sparkBurst 0.72s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

@keyframes sparkBurst {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(0.5);
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(1.1);
  }
}

.reveal-note {
  margin: 0.7rem 0 0;
  font-size: 0.9rem;
  text-align: center;
}

.reveal-footer {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.reveal-footer.is-pending {
  opacity: 0;
  transform: translateY(4px);
  pointer-events: none;
}

.rarity-badge {
  display: inline-block;
  padding: 0.24rem 0.65rem;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.badge-common { background: rgba(107, 114, 128, 0.15); color: #374151; }
.badge-uncommon { background: rgba(22, 163, 74, 0.14); color: #15803d; }
.badge-rare { background: rgba(37, 99, 235, 0.14); color: #1d4ed8; }
.badge-epic { background: rgba(147, 51, 234, 0.14); color: #7e22ce; }
.badge-mathillion { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.badge-miss { background: rgba(220, 20, 60, 0.14); color: #be123c; }

/* =========================================
   8. Summary Hero & Collapsible Discovery Review
   ========================================= */
.score-hero {
  text-align: center;
  padding-bottom: 1rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--border, #dcdce2);
}

.score-big {
  font-size: 2.4rem;
  font-weight: 900;
  margin: 0.25rem 0;
}

.review-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin-bottom: 1.1rem;
}

.review-item {
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
  border-radius: 12px;
  overflow: hidden;
}

.review-summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.9rem;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.review-summary::-webkit-details-marker {
  display: none;
}

.review-meta {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
}

.review-meta-top {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.review-preview {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  flex-wrap: wrap;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text, #111116);
  word-break: break-word;
}

.review-preview svg:not(.katex svg),
.review-preview img {
  display: block;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  overflow: visible;
}

.review-chevron {
  font-size: 0.72rem;
  color: var(--text-muted, #52525b);
  flex-shrink: 0;
  transition: transform 0.18s ease;
}

.review-item[open] .review-chevron {
  transform: rotate(180deg);
}

.review-body {
  padding: 0.8rem 0.9rem 0.9rem;
  border-top: 1px solid var(--border, #dcdce2);
  background: var(--surface, #ffffff);
}

.review-prompt {
  margin: 0 0 0.75rem;
  font-size: 0.94rem;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text, #111116);
  text-align: center;
}

.found-section {
  padding-top: 0.6rem;
  border-top: 1px dashed var(--border, #dcdce2);
}

.found-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.found-title {
  font-size: 0.76rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-muted, #52525b);
}

.found-tier-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.found-tier-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}

.found-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.found-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.28rem 0.6rem;
  border-radius: 8px;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--text, #111116);
  background: var(--surface-alt, #f7f7fa);
  border: 1px solid var(--border, #dcdce2);
}

.found-chip:has(svg:not(.katex svg)),
.found-chip:has(img) {
  padding: 0.32rem 0.45rem;
  background: var(--surface, #ffffff);
}

.found-chip svg:not(.katex svg),
.found-chip img {
  display: block;
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  overflow: visible;
}

.found-chip .katex,
.review-preview .katex {
  font-weight: 400;
  font-size: 1.06em;
  line-height: 1.15;
}

.found-chip.is-current {
  border-color: var(--crimson, #dc143c);
  background: rgba(220, 20, 60, 0.07);
}

.found-new-pill {
  display: inline-block;
  padding: 0.1rem 0.38rem;
  border-radius: 999px;
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  background: var(--crimson, #dc143c);
  color: #ffffff;
}

.q-type-wrap {
  text-align: center;
}

/* =========================================
   9. Skip Question Action
   ========================================= */
.skip-row {
  display: flex;
  justify-content: center;
  margin-top: 0.9rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border, #dcdce2);
}

.btn-skip {
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-muted, #52525b);
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: 700;
  padding: 0.45rem 0.95rem;
  border-radius: 999px;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;
}

.btn-skip:hover:not(:disabled) {
  color: var(--text, #111116);
  background: var(--surface-alt, #f7f7fa);
  border-color: var(--border, #dcdce2);
}

.btn-skip:active:not(:disabled) {
  transform: scale(0.97);
}

.test-jump-bar {
  margin-top: 1rem;
  padding: 0.65rem 0.85rem;
  border-top: 1px dashed rgba(148, 163, 184, 0.35);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.85rem;
  color: #64748b;
}

.test-jump-bar select {
  flex: 1;
  max-width: 240px;
  padding: 0.45rem 0.6rem;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.4);
  background: transparent;
  color: inherit;
  font-size: 0.85rem;
}

.katex svg {
  display: block !important;
  position: absolute !important;
  width: 100% !important;
  height: inherit !important;
  max-width: none !important;
  max-height: none !important;
}