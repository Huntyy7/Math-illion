/**
 * Math-illion Visual Grid Hunt — Core Game Controller (v5.5)
 * Coordinates puzzle state, tile selection, grading, and interactive review.
 */

import { renderTileSvg } from './tileSvgRenderer.js';

const DATA_URL = './data/visual_grid_hunt.json';

class VisualGridHuntGame {
  constructor() {
    this.data = null;
    this.currentIndex = 0;
    this.tiles = [];
    this.selectedIds = new Set();
    this.submitted = false;
    this.hintVisible = false;
    this.inspectedTileId = null;
    this.solvedIds = new Set();
    this.score = 0;
    this.streak = 0;

    this.els = {
      puzzleTabs: document.getElementById('puzzle-tabs'),
      scoreValue: document.getElementById('stat-score'),
      streakValue: document.getElementById('stat-streak'),
      solvedValue: document.getElementById('stat-solved'),
      topicBadge: document.getElementById('puzzle-topic'),
      huntBadge: document.getElementById('puzzle-badge'),
      title: document.getElementById('puzzle-title'),
      prompt: document.getElementById('puzzle-prompt'),
      counterPill: document.getElementById('selection-counter'),
      hintBox: document.getElementById('hint-box'),
      hintText: document.getElementById('hint-text'),
      grid: document.getElementById('tile-grid'),
      btnHint: document.getElementById('btn-hint'),
      btnShuffle: document.getElementById('btn-shuffle'),
      btnClear: document.getElementById('btn-clear'),
      btnSubmit: document.getElementById('btn-submit'),
      btnNext: document.getElementById('btn-next'),
      feedbackPanel: document.getElementById('feedback-panel'),
      feedbackHeading: document.getElementById('feedback-heading'),
      feedbackSummary: document.getElementById('feedback-summary'),
      inspectorCard: document.getElementById('tile-inspector'),
      inspectorStatus: document.getElementById('inspector-status'),
      inspectorValue: document.getElementById('inspector-value'),
      inspectorExplanation: document.getElementById('inspector-explanation')
    };

    this.bindEvents();
  }

  async init() {
    try {
      const response = await fetch(DATA_URL);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.data = await response.json();
      if (!this.data?.puzzles?.length) {
        throw new Error('No puzzles found in dataset.');
      }

      if (this.data.gridCols) {
        this.els.grid.style.setProperty('--grid-cols', String(this.data.gridCols));
      }

      this.renderTabs();
      this.loadPuzzle(0, { shuffle: true });
    } catch (err) {
      this.renderLoadError(err);
    }
  }

  bindEvents() {
    this.els.btnHint.addEventListener('click', () => {
      this.hintVisible = !this.hintVisible;
      this.updateHeaderAndControls();
    });

    this.els.btnShuffle.addEventListener('click', () => {
      if (this.submitted) {
        this.loadPuzzle(this.currentIndex, { shuffle: true });
        return;
      }
      this.tiles = this.shuffleArray(this.tiles);
      this.renderGrid();
    });

    this.els.btnClear.addEventListener('click', () => {
      if (this.submitted) {
        this.loadPuzzle(this.currentIndex, { shuffle: false });
        return;
      }
      this.selectedIds.clear();
      this.renderGrid();
      this.updateHeaderAndControls();
    });

    this.els.btnSubmit.addEventListener('click', () => {
      this.submitAnswer();
    });

    this.els.btnNext.addEventListener('click', () => {
      const nextIndex = (this.currentIndex + 1) % this.data.puzzles.length;
      this.loadPuzzle(nextIndex, { shuffle: true });
    });
  }

  get currentPuzzle() {
    return this.data.puzzles[this.currentIndex];
  }

  shuffleArray(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  loadPuzzle(index, { shuffle = true } = {}) {
    this.currentIndex = index;
    const puzzle = this.currentPuzzle;
    this.tiles = shuffle ? this.shuffleArray(puzzle.tiles) : [...puzzle.tiles];
    this.selectedIds.clear();
    this.submitted = false;
    this.hintVisible = false;
    this.inspectedTileId = null;

    this.renderTabs();
    this.renderGrid();
    this.updateHeaderAndControls();
    this.hideFeedback();
  }

  renderTabs() {
    const puzzles = this.data.puzzles;
    this.els.puzzleTabs.innerHTML = puzzles
      .map((puzzle, idx) => {
        const isActive = idx === this.currentIndex;
        const isSolved = this.solvedIds.has(puzzle.id);
        const classes = ['puzzle-tab'];
        if (isActive) classes.push('is-active');
        if (isSolved) classes.push('is-solved');

        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-index="${idx}"
            aria-selected="${isActive}"
          >
            <span class="tab-code">${puzzle.id}</span>
            <span class="tab-label">${puzzle.badge}</span>
            ${isSolved ? '<span class="tab-check" aria-label="Solved">✓</span>' : ''}
          </button>
        `;
      })
      .join('');

    this.els.puzzleTabs.querySelectorAll('.puzzle-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.index);
        this.loadPuzzle(idx, { shuffle: true });
      });
    });
  }

  renderGrid() {
    const puzzle = this.currentPuzzle;

    this.els.grid.innerHTML = this.tiles
      .map((tile, idx) => {
        const isSelected = this.selectedIds.has(tile.id);
        const isInspected = this.inspectedTileId === tile.id;
        const classes = ['hunt-tile'];

        if (!this.submitted) {
          if (isSelected) classes.push('is-selected');
        } else {
          classes.push('is-graded');
          if (isSelected && tile.isMatch) {
            classes.push('state-correct');
          } else if (isSelected && !tile.isMatch) {
            classes.push('state-incorrect');
          } else if (!isSelected && tile.isMatch) {
            classes.push('state-missed');
          } else {
            classes.push('state-neutral');
          }
          if (isInspected) classes.push('is-inspected');
        }

        const statusBadge = this.getTileStatusBadge(tile, isSelected);
        const valueTag = this.submitted
          ? `<span class="tile-value-pill">${tile.value}</span>`
          : '';

        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-tile-id="${tile.id}"
            aria-pressed="${isSelected}"
            aria-label="Tile ${idx + 1}${this.submitted ? `: ${tile.value}` : ''}"
          >
            <span class="tile-index">${idx + 1}</span>
            ${statusBadge}
            <div class="tile-diagram">
              ${renderTileSvg(tile)}
            </div>
            ${valueTag}
          </button>
        `;
      })
      .join('');

    this.els.grid.querySelectorAll('.hunt-tile').forEach((card) => {
      card.addEventListener('click', () => {
        this.handleTileClick(card.dataset.tileId);
      });
    });
  }

  getTileStatusBadge(tile, isSelected) {
    if (!this.submitted) {
      return isSelected
        ? '<span class="tile-status-badge badge-selected" aria-hidden="true">✓</span>'
        : '';
    }
    if (isSelected && tile.isMatch) {
      return '<span class="tile-status-badge badge-correct" title="Correct match">✓</span>';
    }
    if (isSelected && !tile.isMatch) {
      return '<span class="tile-status-badge badge-incorrect" title="Not a match">✕</span>';
    }
    if (!isSelected && tile.isMatch) {
      return '<span class="tile-status-badge badge-missed" title="Missed match">!</span>';
    }
    return '';
  }

  handleTileClick(tileId) {
    if (this.submitted) {
      this.inspectedTileId = tileId;
      this.renderGrid();
      this.renderInspector(tileId);
      return;
    }

    const puzzle = this.currentPuzzle;
    if (this.selectedIds.has(tileId)) {
      this.selectedIds.delete(tileId);
    } else {
      if (this.selectedIds.size >= puzzle.targetCount) {
        this.pulseCounter();
        return;
      }
      this.selectedIds.add(tileId);
    }

    this.renderGrid();
    this.updateHeaderAndControls();
  }

  pulseCounter() {
    this.els.counterPill.classList.remove('is-limit-pulse');
    // Force reflow so rapid clicks re-trigger animation
    void this.els.counterPill.offsetWidth;
    this.els.counterPill.classList.add('is-limit-pulse');
  }

  updateHeaderAndControls() {
    const puzzle = this.currentPuzzle;
    const count = this.selectedIds.size;
    const target = puzzle.targetCount;

    this.els.topicBadge.textContent = puzzle.topic;
    this.els.huntBadge.textContent = puzzle.badge;
    this.els.title.textContent = puzzle.title;
    this.els.prompt.textContent = puzzle.prompt;

    this.els.counterPill.textContent = `${count} / ${target} selected`;
    this.els.counterPill.classList.toggle('is-ready', count === target && !this.submitted);

    this.els.hintText.textContent = puzzle.hint;
    this.els.hintBox.hidden = !this.hintVisible;
    this.els.btnHint.setAttribute('aria-expanded', String(this.hintVisible));
    this.els.btnHint.textContent = this.hintVisible ? 'Hide Hint' : 'Show Hint';

    this.els.scoreValue.textContent = String(this.score);
    this.els.streakValue.textContent = String(this.streak);
    this.els.solvedValue.textContent = `${this.solvedIds.size}/${this.data.puzzles.length}`;

    if (this.submitted) {
      this.els.btnClear.textContent = 'Retry Puzzle';
      this.els.btnClear.disabled = false;
      this.els.btnSubmit.disabled = true;
      this.els.btnSubmit.textContent = 'Checked';
      this.els.btnNext.hidden = false;
    } else {
      this.els.btnClear.textContent = 'Clear';
      this.els.btnClear.disabled = count === 0;
      this.els.btnSubmit.disabled = count !== target;
      this.els.btnSubmit.textContent =
        count === target ? 'Check Answer' : `Select ${target - count} More`;
      this.els.btnNext.hidden = true;
    }
  }

  submitAnswer() {
    const puzzle = this.currentPuzzle;
    if (this.submitted || this.selectedIds.size !== puzzle.targetCount) return;

    this.submitted = true;

    let correctCount = 0;
    let firstInterestingTile = null;

    for (const tile of this.tiles) {
      const isSelected = this.selectedIds.has(tile.id);
      if (isSelected && tile.isMatch) {
        correctCount += 1;
      } else if (!firstInterestingTile && (isSelected !== tile.isMatch)) {
        firstInterestingTile = tile;
      }
    }

    const isPerfect = correctCount === puzzle.targetCount;
    if (isPerfect) {
      if (!this.solvedIds.has(puzzle.id)) {
        this.score += 100 + (this.hintVisible ? 0 : 25);
        this.solvedIds.add(puzzle.id);
      }
      this.streak += 1;
    } else {
      this.streak = 0;
    }

    this.inspectedTileId = firstInterestingTile ? firstInterestingTile.id : this.tiles[0].id;

    this.renderTabs();
    this.renderGrid();
    this.updateHeaderAndControls();
    this.showFeedback(correctCount, puzzle.targetCount, isPerfect);
    this.renderInspector(this.inspectedTileId);
  }

  showFeedback(correctCount, targetCount, isPerfect) {
    this.els.feedbackPanel.hidden = false;
    this.els.feedbackPanel.classList.toggle('is-perfect', isPerfect);
    this.els.feedbackPanel.classList.toggle('is-partial', !isPerfect);

    if (isPerfect) {
      this.els.feedbackHeading.textContent = `Perfect Hunt! ${correctCount} / ${targetCount} Matched`;
      this.els.feedbackSummary.textContent =
        'Every target representation identified. Click any tile to inspect its calculation.';
    } else {
      const missed = targetCount - correctCount;
      this.els.feedbackHeading.textContent = `${correctCount} / ${targetCount} Correct (${missed} Missed)`;
      this.els.feedbackSummary.textContent =
        'Green tiles are correct, red tiles are distractors, and amber tiles were missed. Click any tile to see why.';
    }
  }

  hideFeedback() {
    this.els.feedbackPanel.hidden = true;
  }

  renderInspector(tileId) {
    const tile = this.tiles.find((t) => t.id === tileId);
    if (!tile) return;

    const isSelected = this.selectedIds.has(tile.id);
    let label = 'Distractor (Not Selected)';
    let badgeClass = 'status-neutral';

    if (isSelected && tile.isMatch) {
      label = 'Correct Match';
      badgeClass = 'status-correct';
    } else if (isSelected && !tile.isMatch) {
      label = 'False Positive';
      badgeClass = 'status-incorrect';
    } else if (!isSelected && tile.isMatch) {
      label = 'Missed Target';
      badgeClass = 'status-missed';
    }

    this.els.inspectorCard.hidden = false;
    this.els.inspectorStatus.className = `inspector-status ${badgeClass}`;
    this.els.inspectorStatus.textContent = label;
    this.els.inspectorValue.textContent = tile.value;
    this.els.inspectorExplanation.textContent = tile.explanation;
  }

  renderLoadError(err) {
    this.els.grid.innerHTML = `
      <div class="load-error" role="alert">
        <h3>Unable to load puzzle dataset</h3>
        <p>Could not fetch <code>${DATA_URL}</code> (${err.message}).</p>
        <p>Serve this folder over HTTP (for example, <code>npx serve .</code> or VS Code Live Server) so ES modules and JSON loading work properly.</p>
      </div>
    `;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const game = new VisualGridHuntGame();
  game.init();
});