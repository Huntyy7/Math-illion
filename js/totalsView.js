/** The owner's private page of anonymous totals. The server only sends them to that account. */

import { request } from './api.js';
import { escapeHtml, renderPageHeader } from './renderers.js';
import { loadStats } from './stats.js';

const FEW_PLAYS = 5;
const LIST_SIZE = 10;

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
const formatDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(' ', '\u00a0');
const average = (total, count) => (count ? Math.round(total / count) : '–');

/** First tries, or replays, or everything. */
const inScope = (rows, scope) => rows.filter((row) => Boolean(row.is_first) === (scope === 'first'));

/** The average points in each player's best game: their first try, plus whatever replays added. */
export function getAverageBest(rows, rarityMeta) {
  const first = summarise(inScope(rows, 'first'), rarityMeta);
  const gain = rows.reduce((total, row) => total + (row.gain ?? 0), 0);
  return average(first.points * first.played + gain, first.played);
}

/** Adds rows together. `points` is the average for each time a question was played. */
export function summarise(rows, rarityMeta) {
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  const played = sum('played');
  const points = Object.entries(rarityMeta).reduce((total, [key, meta]) => total + sum(key) * meta.points, 0);
  return {
    played,
    points: played ? points / played : 0,
    missed: percent(sum('miss') - sum('skipped') - sum('timed_out'), played),
    skipped: percent(sum('skipped'), played),
    timedOut: percent(sum('timed_out'), played),
    top: percent(sum('mathillion'), played),
    seconds: average(sum('seconds'), sum('timed'))
  };
}

function groupBy(rows, getKey) {
  const groups = new Map();
  for (const row of rows) groups.set(getKey(row), [...(groups.get(getKey(row)) ?? []), row]);
  return [...groups];
}

const table = (headings, rows) => `
  <div class="totals-scroll"><table class="totals-table">
    <thead><tr>${headings.map((text) => `<th scope="col">${text}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;

const COLUMNS = ['Played', 'Avg pts', 'Best', 'Wrong', 'Skipped', 'Ran out', 'Obsurd', 'Secs'];
const toCells = (row) =>
  [row.played, Math.round(row.points), row.best, row.missed, row.skipped, row.timedOut, row.top, row.seconds];

const BEST_HINT = '“Best” is the average from each player’s best go at that day’s game.';

/** How everyone did on one question, with first tries beside replays. */
export function renderQuestionTotals(rows, rarityMeta) {
  const sides = ['first', 'replays'].map((scope) => {
    const list = inScope(rows, scope);
    const row = summarise(list, rarityMeta);
    return { ...row, rarity: (key) => {
      const found = list.reduce((total, item) => total + item[key], 0);
      return row.played ? `${found} (${percent(found, row.played)})` : '–';
    } };
  });
  if (!sides.some(({ played }) => played)) return '<p>Nobody has finished a game with this question yet.</p>';
  const found = Object.entries(rarityMeta).filter(([key]) => key !== 'miss');
  const both = (get) => sides.map((side) => (side.played ? get(side) : '–'));
  return `
    <p class="account-hint">Average points are out of 100. ${BEST_HINT}</p>
    ${table(['Result', 'First tries', 'Replays'], [
      ['Times played', ...sides.map(({ played }) => played)],
      ['Average points', ...both(({ points }) => Math.round(points))],
      ['Average best', getAverageBest(rows, rarityMeta), ''],
      ['Average seconds', ...both(({ seconds }) => seconds)],
      ...found.map(([key, { label }]) => [label, ...sides.map(({ rarity }) => rarity(key))]),
      ['Wrong', ...both(({ missed }) => missed)],
      ['Skipped', ...both(({ skipped }) => skipped)],
      ['Ran out of time', ...both(({ timedOut }) => timedOut)]
    ])}`;
}

const SCOPES = { first: 'First tries', replays: 'Replays' };
const renderScopes = (scope) => `
  <div class="stats-segmented totals-scopes" role="group" aria-label="Which games to show">
    ${Object.entries(SCOPES).map(([key, label]) =>
      `<button type="button" class="stats-seg-btn${key === scope ? ' is-active' : ''}" aria-pressed="${key === scope}" data-totals-scope="${key}">${label}</button>`).join('')}
  </div>`;

/** How often people come back to a day they've finished, and how much better they do. */
function renderReplays(dates, days) {
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const games = sum(dates, 'games');
  const replays = games - sum(dates, 'first_games');
  const toCells = (rows) => {
    const players = sum(rows, 'first_games');
    const first = sum(rows, 'first_score');
    return [players, `${sum(rows, 'replayers')} (${percent(sum(rows, 'replayers'), players)})`, sum(rows, 'replays'),
      average(first, players), average(first + sum(rows, 'gain'), players)];
  };
  return `
    <section class="stats-card">
      <h3>Replays</h3>
      ${table(['Total', 'Number'], [
        ['First tries', games - replays],
        ['Replays', replays],
        ['Games that are replays', percent(replays, games)]
      ])}
      <h3>Each day’s game</h3>
      <p class="account-hint">“Replayed” is how many players came back to it at least once. Scores are out of 500. Days first played before this table was added can look too high.</p>
      ${days.length ? table(['Day', 'Players', 'Replayed', 'Replays', 'Avg first', 'Avg best'], [
        ['All', ...toCells(days)],
        ...days.map((row) => [`Day\u00a0${row.day}`, ...toCells([row])])
      ]) : '<p>Nothing yet.</p>'}
    </section>`;
}

export function renderTotals({ dates, questions, days = [] }, { questionMap, typeNames, rarityMeta }, scope = 'first') {
  const sum = (key) => dates.reduce((total, row) => total + row[key], 0);
  const known = questions.filter((row) => questionMap.has(row.question_id));
  const toRow = (rows) => ({ ...summarise(inScope(rows, scope), rarityMeta), best: getAverageBest(rows, rarityMeta) });
  const byPoints = (a, b) => a[1].points - b[1].points;
  const types = groupBy(known, (row) => questionMap.get(row.question_id).type)
    .map(([type, rows]) => [escapeHtml(typeNames[type] ?? type), toRow(rows)])
    .filter(([, { played }]) => played)
    .sort(byPoints);
  const each = groupBy(known, (row) => row.question_id)
    .map(([id, rows]) => [id, toRow(rows)])
    .filter(([, { played }]) => played >= FEW_PLAYS)
    .sort(byPoints);
  const list = (rows) => table(['Question', ...COLUMNS], rows.map(([id, row]) => [
    `<button type="button" class="totals-link" data-action="look-up" data-id="${escapeHtml(id)}">${escapeHtml(id)}</button>`,
    ...toCells(row)
  ]));

  return `
    <section class="stats-card">
      <h3>Players and games</h3>
      ${table(['Total', 'Number'], [
        ['Players (devices)', sum('new_players')],
        ['Games finished', sum('games')],
        ['Average first score', average(sum('first_score'), sum('first_games'))]
      ])}
      ${dates.length ? table(['Date', 'New players', 'Games', 'Replays', 'Avg first'], dates.map((row) => [
        formatDate(row.date), row.new_players, row.games, row.games - row.first_games, average(row.first_score, row.first_games)
      ])) : '<p>No games counted yet.</p>'}
    </section>
    ${renderReplays(dates, days)}
    ${renderScopes(scope)}
    <section class="stats-card">
      <h3>Question types, hardest first</h3>
      <p class="account-hint">${SCOPES[scope]} only. Average points are out of 100. ${BEST_HINT} Swipe the table sideways to see more.</p>
      ${types.length ? table(['Type', ...COLUMNS], types.map(([name, row]) => [name, ...toCells(row)])) : '<p>Nothing yet.</p>'}
    </section>
    <section class="stats-card">
      <h3>Hardest questions</h3>
      <p class="account-hint">${SCOPES[scope]} only, for questions played at least ${FEW_PLAYS} times.</p>
      ${each.length ? list(each.slice(0, LIST_SIZE)) : '<p>Not enough plays yet.</p>'}
    </section>
    ${each.length > LIST_SIZE ? `<section class="stats-card"><h3>Easiest questions</h3>${list(each.slice(LIST_SIZE).reverse().slice(0, LIST_SIZE))}</section>` : ''}`;
}

export async function showTotals(root, data) {
  root.innerHTML = `
    <div class="stats-page totals-page">
      ${renderPageHeader('Player totals')}
      <div class="totals-body"><p role="status">Loading…</p></div>
    </div>`;
  const body = root.querySelector('.totals-body');
  try {
    const totals = await request('totals', { token: loadStats().sessionToken });
    body.innerHTML = renderTotals(totals, data);
    body.addEventListener('click', ({ target }) => {
      const scope = target.closest('[data-totals-scope]')?.dataset.totalsScope;
      if (!scope) return;
      const { scrollY } = window;
      body.innerHTML = renderTotals(totals, data, scope);
      body.querySelector(`[data-totals-scope="${scope}"]`).focus({ preventScroll: true });
      window.scrollTo(0, scrollY);
    });
  } catch (error) {
    body.innerHTML = `<p class="account-status is-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}
