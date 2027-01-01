/**
 * js/testMode.js
 * The owner's tools: looking up any question, choosing what to play in Test Mode, and keeping notes.
 * It's only downloaded when the owner opens it, and notes never leave this browser unless copied.
 */
import { request } from './api.js';
import { CHECKLIST_RANKS, getRules } from './checklist.js';
import { getChallenges } from './challenge.js';
import {
  QUESTION_TYPE_LABELS,
  escapeHtml,
  formatMathHtml,
  formatSummaryAnswer,
  getTileKey,
  renderPageHeader,
  renderQuestionPrompt
} from './renderers.js';
import { TIER_ORDER, isSweepTileRight, scoreAnswer } from './scoring.js';
import { getTodayKey, loadStats } from './stats.js';
import { renderQuestionTotals } from './totalsView.js';

const NOTES_KEY = 'obsurd_question_notes';
const PAGE_SIZE = 30;
const TIERS = ['Foundation', 'Crossover', 'Higher'];
const TYPED = ['category_recall', 'number_gen', 'letter_constraint', 'counterexample', 'venn', 'letter_rack', 'number_rack'];
const SWEEP_LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard', top: 'Hardest', plain: 'Plain', trap: 'Trap', nasty: 'Nasty' };

const NO_FILTERS = { search: '', type: '', topic: '', tier: '', used: '' };
let filters = { ...NO_FILTERS };
let isTimerOff = false;

const countOf = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const formatTopic = (topic) => topic.charAt(0).toUpperCase() + topic.slice(1).replaceAll('-', ' ');
const formatDay = ({ day, date }) =>
  `Day ${day} (${new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })})`;
const toPlainText = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/* =========================================
   1. Notes
   ========================================= */
// Kept here too, so a note isn't lost while the page is open if storage is blocked
let notesNow = null;

export function getNotes() {
  if (notesNow) return notesNow;
  try {
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY));
    notesNow = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    notesNow = {};
  }
  return notesNow;
}

function saveNotes(notes) {
  notesNow = notes;
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Storage is blocked, so the notes last until the page is closed
  }
}

export function setNote(id, text) {
  const { [id]: _, ...rest } = getNotes();
  saveNotes(text.trim() ? { ...rest, [id]: text } : rest);
}

export function buildNotesText(notes, questionMap) {
  const lines = Object.entries(notes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, text]) => {
      const prompt = toPlainText(questionMap.get(id)?.prompt ?? 'no longer in the game').replaceAll('$', '');
      return `${id} (${prompt})\n${text.trim()}`;
    });
  return ['Question notes', ...lines].join('\n\n');
}

const renderNoteBox = (id) => `
  <div class="account-field">
    <label for="question-note">Your note about ${escapeHtml(id)}</label>
    <textarea id="question-note" class="account-input" rows="3" data-note="${escapeHtml(id)}">${escapeHtml(getNotes()[id] ?? '')}</textarea>
    <p class="account-hint">Saved on this device as you type.</p>
  </div>`;

/* =========================================
   2. Finding Questions
   ========================================= */
/** Turns "cr33" into "CR033", or returns null if it isn't an ID. */
function readId(word) {
  const [, letters, number] = word.match(/^([a-z]{1,3})(\d{1,3})$/i) ?? [];
  return letters ? letters.toUpperCase() + number.padStart(3, '0') : null;
}

const getSearchText = (question) =>
  toPlainText([
    question.id, QUESTION_TYPE_LABELS[question.type], question.strand, question.tier, ...question.topics.map(formatTopic),
    question.prompt, question.outline, question.leftLabel, question.rightLabel, question.thirdLabel
  ].filter(Boolean).join(' ')).toLowerCase();

/** `days` are all the days planned so far. A list of IDs finds each of them, and other words must all match. */
export function findQuestions(questions, { search, type, topic, tier, used }, { days, today, notes = {} }) {
  const words = search.trim().split(/[\s,]+/).filter(Boolean);
  const ids = words.map(readId);
  const isIdList = words.length > 0 && ids.every(Boolean);
  const usedIds = new Set(days.filter(({ date }) => date <= today).flatMap((day) => day.questions));
  return questions.filter((question) => {
    if (type && question.type !== type) return false;
    if (topic && !question.topics.includes(topic)) return false;
    if (tier && question.tier !== tier) return false;
    if (used === 'no' && usedIds.has(question.id)) return false;
    if (used === 'yes' && !usedIds.has(question.id)) return false;
    if (used === 'noted' && !notes[question.id]) return false;
    if (isIdList) return ids.includes(question.id);
    const text = words.length ? getSearchText(question) : '';
    return words.every((word) => text.includes(word.toLowerCase()));
  });
}

/** When a question was last in a daily game, and when it's next due. */
export function getQuestionDays(id, { days, today }) {
  const used = days.filter(({ questions }) => questions.includes(id));
  return {
    last: used.filter(({ date }) => date <= today).at(-1) ?? null,
    next: used.find(({ date }) => date > today) ?? null
  };
}

/* =========================================
   3. Accepted Answers
   ========================================= */
const renderGroup = (title, count, content, { css = '', note = '' } = {}) => `
  <details class="lookup-group"${count <= 12 ? ' open' : ''}>
    <summary><span class="${css ? `rarity-badge badge-${css}` : ''}">${title}</span>${count ? ` <small>${count}</small>` : ''}</summary>
    ${note ? `<p class="lookup-rule">${formatMathHtml(note)}</p>` : ''}
    ${content}
  </details>`;

const renderAnswers = (question, answers) =>
  `<ul class="lookup-answers">${answers.map((answer) => `<li>${formatSummaryAnswer(answer, question)}</li>`).join('')}</ul>`;

const renderTiles = (question, tiles) =>
  `<ul class="lookup-tiles">${tiles.map((tile) => {
    const reason = tile.why || tile.mathillionNote;
    return `<li><span>${formatSummaryAnswer(getTileKey(tile), question)}</span>${reason ? `<p>${formatMathHtml(reason)}</p>` : ''}</li>`;
  }).join('')}</ul>`;

/** Every accepted answer, lowest rarity first, or how the rarity is decided if they can't be listed. */
export function renderAcceptedAnswers(question, rarityMeta) {
  const rarities = [...TIER_ORDER].reverse();
  const group = (rarity, count, content, note = '') =>
    renderGroup(rarityMeta[rarity].label, count, content, { css: rarity, note });

  switch (question.type) {
    case 'grid_hunt':
    case 'visual_grid_hunt':
      return [...rarities, 'miss'].map((rarity) => {
        const tiles = question.tiles.filter((tile) => tile.rarity === rarity);
        if (!tiles.length) return '';
        return rarity === 'miss'
          ? renderGroup('Wrong tiles', tiles.length, renderTiles(question, tiles), { css: 'miss' })
          : group(rarity, tiles.length, renderTiles(question, tiles));
      }).join('');
    case 'clean_sweep':
      return [true, false].map((isRight) => {
        const tiles = question.tiles.filter((tile) => isSweepTileRight(tile) === isRight);
        const levels = Object.entries(SWEEP_LEVELS)
          .map(([level, name]) => [name, tiles.filter((tile) => tile.level === level)])
          .filter(([, list]) => list.length)
          .map(([name, list]) => `<p class="lookup-rule"><strong>${name}</strong></p>${renderAnswers(question, list.map(getTileKey))}`);
        return renderGroup(isRight ? 'Right tiles' : 'Wrong tiles', tiles.length, levels.join(''), { css: isRight ? 'common' : 'miss' });
      }).join('');
    case 'dynamic_eval':
      return rarities.map((rarity) => group(rarity, 0, '', question.tierSummaries[rarity])).join('') +
        renderGroup('Obsurd Challenges', getChallenges(question).length,
          `<ul class="lookup-tiles">${getChallenges(question).map(({ text, example }) =>
            `<li><p>${formatMathHtml(text)}${example ? `<br>For example, ${formatMathHtml(example)}` : ''}</p></li>`).join('')}</ul>`);
    case 'number_rack':
      return '<p class="lookup-rule">These are examples. The game works out the rarity of any answer.</p>' +
        rarities.map((rarity) => {
          const answers = question.curated.filter((answer) => scoreAnswer(question, answer, rarityMeta).rarity === rarity);
          return answers.length ? group(rarity, answers.length, renderAnswers(question, answers)) : '';
        }).join('');
    case 'checklist':
      return `<p class="lookup-rule">The rarity depends on how many of these rules are met:</p>
        <ol class="lookup-rules">${getRules(question).map((rule) => `<li>${formatMathHtml(rule)}</li>`).join('')}</ol>
        <p class="lookup-rule">${CHECKLIST_RANKS.slice(1).map((rarity, i) => `${i + 1}: ${rarityMeta[rarity].label}`).join(' · ')}</p>
        ${group('mathillion', question.tiers.mathillion.length, renderAnswers(question, question.tiers.mathillion))}`;
    default: {
      const groups = rarities.map((rarity) => {
        const answers = question.tiers[rarity] ?? [];
        const note = rarity === 'epic' ? question.epicSummary : '';
        return answers.length || note
          ? group(rarity, answers.length, answers.length ? renderAnswers(question, answers) : '', note)
          : '';
      });
      const aliases = Object.entries(question.aliases ?? {});
      if (aliases.length) {
        groups.push(renderGroup('Also accepted', aliases.length, `<ul class="lookup-answers">${aliases.map(([alias, entry]) =>
          `<li>${escapeHtml(alias)} <small>${escapeHtml(rarityMeta[entry]?.label ?? entry)}</small></li>`).join('')}</ul>`));
      }
      if (question.ambiguous?.length) {
        groups.push(renderGroup('Asked to be more specific', question.ambiguous.length, renderAnswers(question, question.ambiguous)));
      }
      return groups.join('');
    }
  }
}

/** What the game would say to an answer, without playing the question. */
export function checkAnswer(question, text, rarityMeta) {
  if (!text.trim()) return '';
  const result = scoreAnswer(question, text, rarityMeta);
  if (result.points > 0) {
    return `<strong>Accepted:</strong> ${escapeHtml(rarityMeta[result.rarity].label)}, ${result.points} points`;
  }
  const hint = result.suggestion ? `Did you mean “${escapeHtml(result.suggestion)}”?` : formatMathHtml(result.feedback ?? '');
  return `<strong>Not accepted.</strong> ${hint}`;
}

/* =========================================
   4. The Pages
   ========================================= */
const renderOptions = (options, selected) =>
  options.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === selected ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');

const renderFilter = (name, label, options) => `
  <label>${label}<select data-lookup-filter="${name}">${renderOptions(options, filters[name])}</select></label>`;

export function renderResults(found, { notes, limit }) {
  const rows = found.slice(0, limit).map((question) => `
    <button type="button" class="lookup-row" data-look-up="${escapeHtml(question.id)}">
      <small>${escapeHtml(question.id)} · ${escapeHtml(QUESTION_TYPE_LABELS[question.type])} · ${escapeHtml(question.tier)}${notes[question.id] ? ' · <b>Has a note</b>' : ''}</small>
      <span>${renderQuestionPrompt(question)}</span>
    </button>`);
  return `
    <button type="button" class="btn btn-primary" data-lookup="play"${found.length ? '' : ' disabled'}>Play ${found.length === 1 ? 'this question' : `these ${found.length}`} in Test Mode</button>
    <label class="lookup-timer"><input type="checkbox" data-lookup="timer"${isTimerOff ? ' checked' : ''}> Timer off</label>
    ${rows.length ? `<div class="stats-card lookup-list">${rows.join('')}</div>` : '<p class="lookup-none">No questions match. Try removing a filter.</p>'}
    ${found.length > limit ? '<button type="button" class="stats-btn" data-lookup="more">Show more</button>' : ''}`;
}

/**
 * `data` is `{ questions, questionMap, days, rarityMeta }`. `onPlay(questions, { isTimerOff })` starts
 * Test Mode, and `renderMath` typesets a container. `id` opens one question, and `onBack` is where its
 * Back button goes if it wasn't opened from the list.
 */
export function showLookup(root, { data, onPlay, renderMath, id = null, onBack = null }) {
  const { questions, questionMap, days, rarityMeta } = data;
  const schedule = { days, today: getTodayKey() };
  let limit = PAGE_SIZE;
  let found = [];
  let openId = null;
  let listScroll = 0;

  root.innerHTML = '<div class="stats-page lookup-page"></div>';
  const page = root.firstElementChild;

  function drawResults() {
    found = findQuestions(questions, filters, { ...schedule, notes: getNotes() });
    const results = page.querySelector('.lookup-results');
    results.innerHTML = renderResults(found, { notes: getNotes(), limit });
    page.querySelector('.lookup-count').textContent = `${countOf(found.length, 'question')} found`;
    renderMath(results);
  }

  function drawList() {
    openId = null;
    const topics = [...new Set(questions.flatMap((question) => question.topics))].sort();
    const types = Object.entries(QUESTION_TYPE_LABELS).filter(([type]) => questions.some((question) => question.type === type));
    const noteCount = Object.keys(getNotes()).length;
    page.innerHTML = `
      ${renderPageHeader('Questions')}
      ${noteCount ? `<section class="stats-card lookup-notes">
        <h3>You have notes on ${countOf(noteCount, 'question')}</h3>
        <div class="lookup-actions">
          <button type="button" class="stats-btn is-primary" data-lookup="copy">Copy notes</button>
          <button type="button" class="stats-btn" data-lookup="clear">Delete all</button>
        </div>
        <div class="lookup-copied" role="status"></div>
      </section>` : ''}
      <section class="stats-card">
        <div class="account-field">
          <label for="lookup-search">Search, or paste a list of IDs</label>
          <input id="lookup-search" class="account-input" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="VGH004, or a word" value="${escapeHtml(filters.search)}">
        </div>
        <div class="discovery-filters">
          ${renderFilter('type', 'Type', [['', 'All types'], ...types])}
          ${renderFilter('topic', 'Topic', [['', 'All topics'], ...topics.map((topic) => [topic, formatTopic(topic)])])}
          ${renderFilter('tier', 'Tier', [['', 'All tiers'], ...TIERS.map((tier) => [tier, tier])])}
          ${renderFilter('used', 'Show', [['', 'All'], ['no', 'Not used yet'], ['yes', 'Already used'], ['noted', 'With my notes']])}
        </div>
        <div class="lookup-actions"><span class="lookup-count" role="status"></span><button type="button" class="stats-btn is-sm" data-lookup="reset">Clear filters</button></div>
      </section>
      <div class="lookup-results"></div>`;
    drawResults();
  }

  function drawQuestion(question) {
    openId = question.id;
    const { last, next } = getQuestionDays(question.id, schedule);
    const details = [
      ['Type', QUESTION_TYPE_LABELS[question.type]],
      ['Strand', question.strand],
      ['Topic', question.topics.map(formatTopic).join(', ') || 'None'],
      ['Tier', question.tier],
      ['Difficulty', `${question.difficulty} out of 3`],
      ['Time', `${question.timeLimit} seconds`],
      ['Last used', last ? formatDay(last) : 'Not used yet'],
      ['Next due', next ? formatDay(next) : `Not planned yet. Days are set up to ${formatDay(days.at(-1))}.`]
    ];
    page.innerHTML = `
      <header class="stats-header">
        <button type="button" class="stats-back-btn" data-lookup="back">← Back</button>
        <h2 class="stats-title">${escapeHtml(question.id)}</h2>
        <span class="stats-header-spacer" aria-hidden="true"></span>
      </header>
      <section class="stats-card">
        <h3 class="lookup-prompt">${renderQuestionPrompt(question)}</h3>
        ${question.rule ? `<p class="lookup-rule">${formatMathHtml(question.rule)}</p>` : ''}
        <dl class="lookup-details">${details.map(([name, value]) => `<div><dt>${name}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
        <button type="button" class="btn btn-primary" data-lookup="play-one">Play this question</button>
        <label class="lookup-timer"><input type="checkbox" data-lookup="timer"${isTimerOff ? ' checked' : ''}> Timer off</label>
      </section>
      <section class="stats-card">${renderNoteBox(question.id)}</section>
      <section class="stats-card">
        <h3>How players did</h3>
        <div class="lookup-totals"><p role="status">Loading…</p></div>
      </section>
      <section class="stats-card">
        <h3>Accepted answers</h3>
        ${TYPED.includes(question.type) ? `<div class="account-field">
          <label for="lookup-check">Try an answer</label>
          <input id="lookup-check" class="account-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
          <p class="lookup-verdict" role="status"></p>
        </div>` : ''}
        ${renderAcceptedAnswers(question, rarityMeta)}
        ${question.mathillionNote ? `<p class="lookup-rule"><strong>Obsurd note:</strong> ${formatMathHtml(question.mathillionNote)}</p>` : ''}
      </section>`;
    renderMath(page);
    window.scrollTo({ top: 0 });
    drawTotals(question.id);
  }

  async function drawTotals(questionId) {
    let html;
    try {
      const { questions: rows } = await request('totals', { token: loadStats().sessionToken });
      html = renderQuestionTotals(rows.filter((row) => row.is_first && row.question_id === questionId), rarityMeta);
    } catch (error) {
      html = `<p class="account-status is-error" role="alert">${escapeHtml(error.message)}</p>`;
    }
    // Another question may have been opened while it loaded
    if (openId === questionId) page.querySelector('.lookup-totals').innerHTML = html;
  }

  async function copyNotes() {
    const text = buildNotesText(getNotes(), questionMap);
    const slot = page.querySelector('.lookup-copied');
    try {
      await navigator.clipboard.writeText(text);
      slot.textContent = 'Copied. Paste them into our chat.';
    } catch {
      slot.innerHTML = `<label for="notes-text">Copy these:</label><textarea id="notes-text" class="stats-backup-input" rows="6" readonly>${escapeHtml(text)}</textarea>`;
    }
  }

  const actions = {
    play: () => onPlay(found, { isTimerOff }),
    'play-one': () => onPlay([questionMap.get(openId)], { isTimerOff }),
    more: () => {
      limit += PAGE_SIZE;
      drawResults();
    },
    reset: () => {
      filters = { ...NO_FILTERS };
      limit = PAGE_SIZE;
      drawList();
    },
    back: () => {
      if (onBack) return onBack();
      drawList();
      window.scrollTo({ top: listScroll });
    },
    copy: copyNotes,
    clear: (button) => {
      if (button.dataset.sure) {
        saveNotes({});
        drawList();
        return;
      }
      button.dataset.sure = 'yes';
      button.textContent = 'Tap again to delete';
    }
  };

  page.addEventListener('click', (event) => {
    const row = event.target.closest('[data-look-up]');
    if (row) {
      listScroll = window.scrollY;
      drawQuestion(questionMap.get(row.dataset.lookUp));
      return;
    }
    const button = event.target.closest('button[data-lookup]');
    if (button) actions[button.dataset.lookup]?.(button);
  });

  page.addEventListener('change', ({ target }) => {
    if (target.dataset.lookup === 'timer') isTimerOff = target.checked;
    const name = target.dataset.lookupFilter;
    if (!name) return;
    filters = { ...filters, [name]: target.value };
    limit = PAGE_SIZE;
    drawResults();
  });

  page.addEventListener('input', ({ target }) => {
    if (target.dataset.note) setNote(target.dataset.note, target.value);
    if (target.id === 'lookup-search') {
      filters = { ...filters, search: target.value };
      limit = PAGE_SIZE;
      drawResults();
    }
    if (target.id === 'lookup-check') {
      const verdict = page.querySelector('.lookup-verdict');
      verdict.innerHTML = checkAnswer(questionMap.get(openId), target.value, rarityMeta);
      renderMath(verdict);
    }
  });

  if (questionMap.has(id)) drawQuestion(questionMap.get(id));
  else drawList();
}

/* =========================================
   5. The Bar Under Each Question in Test Mode
   ========================================= */
/** `onNote` is called when the note opens, so the timer can't run out while it's being written. */
export function mountTestBar(root, { questions, index, onJump, onNote }) {
  const { id } = questions[index];
  const bar = document.createElement('div');
  bar.className = 'test-bar';
  const options = questions.map((question, i) =>
    [String(i), `${i + 1}. ${question.id} — ${toPlainText(question.prompt).replaceAll('$', '').slice(0, 34)}`]);
  bar.innerHTML = `
    <div class="test-bar-row">
      <label for="test-jump-select">Go to:</label>
      <select id="test-jump-select">${renderOptions(options, String(index))}</select>
      <button type="button" class="stats-btn is-sm" aria-expanded="false"></button>
    </div>
    <div class="test-bar-note" hidden>${renderNoteBox(id)}</div>`;

  const button = bar.querySelector('button');
  const note = bar.querySelector('.test-bar-note');
  const nameButton = () => {
    button.textContent = getNotes()[id] ? 'Flagged ✓' : 'Flag this';
  };
  nameButton();
  button.addEventListener('click', () => {
    note.hidden = !note.hidden;
    button.setAttribute('aria-expanded', String(!note.hidden));
    if (note.hidden) return;
    onNote();
    note.querySelector('textarea').focus();
  });
  note.addEventListener('input', ({ target }) => {
    setNote(id, target.value);
    nameButton();
  });
  bar.querySelector('select').addEventListener('change', ({ target }) => onJump(Number(target.value)));
  root.appendChild(bar);
}
