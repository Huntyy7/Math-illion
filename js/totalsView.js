/** The owner's private page of anonymous totals. The server only sends them to that account. */

import { request } from './api.js';
import { escapeHtml, renderPageHeader } from './renderers.js';
import { loadStats } from './stats.js';

const FEW_PLAYS = 5;
const LIST_SIZE = 10;

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
const formatDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const average = (total, count) => (count ? Math.round(total / count) : '–');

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

const COLUMNS = ['Played', 'Avg pts', 'Wrong', 'Skipped', 'Ran out', 'Obsurd', 'Secs'];
const toCells = (row) =>
  [row.played, Math.round(row.points), row.missed, row.skipped, row.timedOut, row.top, row.seconds];

/** How everyone did on one question. `rows` only has first tries. */
export function renderQuestionTotals(rows, rarityMeta) {
  const row = summarise(rows, rarityMeta);
  if (!row.played) return '<p>Nobody has finished a game with this question yet.</p>';
  const sum = (key) => rows.reduce((total, item) => total + item[key], 0);
  const found = Object.entries(rarityMeta).filter(([key]) => key !== 'miss');
  return `
    <p class="account-hint">First tries only. Average points are out of 100.</p>
    ${table(['Result', 'Number'], [
      ['Times played', row.played],
      ['Average points', Math.round(row.points)],
      ['Average seconds', row.seconds],
      ...found.map(([key, { label }]) => [label, `${sum(key)} (${percent(sum(key), row.played)})`]),
      ['Wrong', row.missed],
      ['Skipped', row.skipped],
      ['Ran out of time', row.timedOut]
    ])}`;
}

export function renderTotals({ dates, questions }, { questionMap, typeNames, rarityMeta }) {
  const sum = (key) => dates.reduce((total, row) => total + row[key], 0);
  const known = questions.filter((row) => row.is_first && questionMap.has(row.question_id));
  const byPoints = (a, b) => a[1].points - b[1].points;
  const types = groupBy(known, (row) => questionMap.get(row.question_id).type)
    .map(([type, rows]) => [escapeHtml(typeNames[type] ?? type), summarise(rows, rarityMeta)])
    .sort(byPoints);
  const each = known
    .map((row) => [row.question_id, summarise([row], rarityMeta)])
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
      ${dates.length ? table(['Date', 'New players', 'Games', 'Avg first'], dates.map((row) => [
        formatDate(row.date), row.new_players, row.games, average(row.first_score, row.first_games)
      ])) : '<p>No games counted yet.</p>'}
    </section>
    <section class="stats-card">
      <h3>Question types, hardest first</h3>
      <p class="account-hint">First tries only. Average points are out of 100. Swipe the table sideways to see more.</p>
      ${types.length ? table(['Type', ...COLUMNS], types.map(([name, row]) => [name, ...toCells(row)])) : '<p>Nothing yet.</p>'}
    </section>
    <section class="stats-card">
      <h3>Hardest questions</h3>
      <p class="account-hint">First tries only, for questions played at least ${FEW_PLAYS} times.</p>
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
    body.innerHTML = renderTotals(await request('totals', { token: loadStats().sessionToken }), data);
  } catch (error) {
    body.innerHTML = `<p class="account-status is-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}
