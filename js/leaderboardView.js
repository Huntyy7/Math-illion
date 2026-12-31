/** The leaderboard page, and the line on the results page saying where a score comes. */

import { sync } from './account.js';
import { request } from './api.js';
import { escapeHtml, renderDiscoveryTabs, renderPageHeader } from './renderers.js';
import { getGuestTries, isAccountOpen, loadStats } from './stats.js';
import { IS_PUBLIC_TESTING, LEADERBOARD_TEST_NOTE } from './testing.js';

const BOARD_SIZE = 20;

const load = (params) =>
  request(`leaderboard?${new URLSearchParams(params)}`, { token: loadStats().sessionToken });

/** The Monday that starts a date's week. */
export function getWeek(date) {
  const monday = new Date(`${date}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

export function getOrdinal(n) {
  const isTeen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${(!isTeen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`;
}

const formatDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC'
  });

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** Where a guest's score would come, or null if it's outside the part everyone can see. */
export function getGuestPlace(entries, { score, tries = 0 }) {
  const ahead = entries.filter(
    (entry) => entry.score > score || (entry.score === score && entry.tries < tries)
  ).length;
  return ahead < BOARD_SIZE ? ahead + 1 : null;
}

const view = {
  root: null,
  days: [],
  weeks: [],
  type: 'first',
  period: 'day',
  dayIndex: 0,
  weekIndex: 0,
  request: 0,
  reply: null
};

const isOpen = () => Boolean(view.root?.querySelector('.leaderboard-page'));

const isDiscoveries = () => view.period === 'all';

const getDetail = (row) =>
  isDiscoveries()
    ? `${row.obsurd} Obsurd`
    : view.period === 'week'
    ? plural(row.games, 'game')
    : view.type === 'best'
      ? plural(row.tries, 'try', 'tries')
      : row.onTime ? '' : 'Played later';

const renderRow = (row, name, isYou) => `
  <li class="leaderboard-row ${isYou ? 'is-you' : ''}">
    <span class="leaderboard-place">${row.place}</span>
    <span class="leaderboard-name">${name}${isYou ? ' <strong>(you)</strong>' : ''}</span>
    <span class="leaderboard-detail">${getDetail(row)}</span>
    <span class="leaderboard-score">${row.score}</span>
  </li>`;

/** Why a day the player has finished isn't on the board. */
function getMissingReason({ isLoggedIn, you }) {
  if (view.period === 'week' || !isLoggedIn || you) return '';
  if (isDiscoveries()) return 'Finish a day’s game while you’re logged in to start your total.';
  if (!loadStats().days[view.days[view.dayIndex].day]?.completed) return '';
  return view.type === 'first'
    ? 'Your first score isn’t on this board, because this day was first played without an account. You can still replay it to get on the best score board.'
    : 'Your score isn’t on this board, because this day was played without an account. Replay it to get on.';
}

/** Up to three winners are named. More than that would fill the page. */
export function renderLastWeek(lastWeek) {
  if (!lastWeek) return '';
  const { usernames, score } = lastWeek;
  const names = usernames.map((name) => `<strong>${escapeHtml(name)}</strong>`);
  const who = names.length > 3
    ? `<strong>${names.length} players</strong> tied`
    : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `<p class="leaderboard-winner">🏆 Last week’s winner${names.length > 1 ? 's' : ''}<span>${who} with ${score} points</span></p>`;
}

function renderBoard(reply) {
  const { entries, you, isJoined } = reply;
  const missingReason = getMissingReason(reply);
  const isListed = entries.some((entry) => entry.isYou);
  return `
    ${renderLastWeek(reply.lastWeek)}
    ${
      entries.length
        ? `<ol class="leaderboard-list">
            ${entries.map((row) => renderRow(row, escapeHtml(row.username), row.isYou)).join('')}
          </ol>`
        : `<p>${isDiscoveries() ? 'Nobody’s on this board yet.' : 'No scores here yet.'}</p>`
    }
    ${
      you && isJoined && !isListed
        ? `<p>You’re ${getOrdinal(you.place)} with ${you.score}. Only you can see this.</p>`
        : ''
    }
    ${missingReason ? `<p>${missingReason}</p>` : ''}
    ${you && !isJoined ? `<p>If you joined, you’d be ${getOrdinal(you.place)} with ${you.score}.</p>` : ''}`;
}

function renderJoin({ isLoggedIn, isJoined }) {
  if (!isLoggedIn) {
    return `
      <p>You need an account to be on the leaderboard. Anyone can look at it.</p>
      <button type="button" class="stats-btn" data-action="open-account">Log in or create an account</button>`;
  }
  const name = `<strong>${escapeHtml(loadStats().playerName)}</strong>`;
  return isJoined
    ? `<p>You’re on the leaderboard as ${name}.</p>
       <button type="button" class="stats-btn" data-join="false">Leave the leaderboard</button>`
    : `<p>You’re not on the leaderboard. If you join, anyone can see your username, ${name}, your scores and how many rarities you’ve found, including from days you’ve already played. You can leave at any time.</p>
       <button type="button" class="stats-btn" data-join="true">Join the leaderboard</button>`;
}

// While accounts are closed, guests aren't told to make one
const renderJoinCard = () =>
  view.reply && (view.reply.isLoggedIn || !IS_PUBLIC_TESTING)
    ? `<section class="stats-card">${renderJoin(view.reply)}</section>`
    : '';

const toggle = (label, options, current, name) => `
  <div class="leaderboard-toggle" role="group" aria-label="${label}">
    ${options
      .map(
        ([value, text]) =>
          `<button type="button" data-${name}="${value}" aria-pressed="${value === current}">${text}</button>`
      )
      .join('')}
  </div>`;

const RULES = {
  first: 'Your first try at the day. Days you play later are marked.',
  best: 'Your best score, however many tries it takes. If scores are equal, fewer tries comes first.',
  week: 'First scores from games played on the day, added up from Monday to Sunday.',
  all: 'Score 1 for each rarity you find on a question, up to 5 a question. If totals are equal, more Obsurd answers comes first. Only games you finish while logged in count.'
};

function drawDiscoveryBoard(status) {
  view.root.innerHTML = `
    <div class="stats-page leaderboard-page is-discoveries">
      ${renderPageHeader('Discoveries')}
      ${renderDiscoveryTabs('board')}
      ${LEADERBOARD_TEST_NOTE}
      <section class="stats-card">
        <h3>Most rarities found</h3>
        <p class="account-hint">${RULES.all}</p>
        <div aria-live="polite">${view.reply ? renderBoard(view.reply) : `<p>${escapeHtml(status)}</p>`}</div>
      </section>
      ${renderJoinCard()}
    </div>`;
}

function draw(status = '') {
  if (isDiscoveries()) {
    drawDiscoveryBoard(status);
    return;
  }
  const isWeek = view.period === 'week';
  const list = isWeek ? view.weeks : view.days;
  const index = isWeek ? view.weekIndex : view.dayIndex;
  const isLatest = index === list.length - 1;
  const title = isWeek
    ? isLatest ? 'This week' : `Week of ${formatDate(list[index])}`
    : `Day ${list[index].day}${isLatest ? ' · Today' : ` · ${formatDate(list[index].date)}`}`;

  view.root.innerHTML = `
    <div class="stats-page leaderboard-page">
      <header class="stats-header">
        <button type="button" class="stats-back-btn" data-action="go-home">← Back</button>
        <h2 class="stats-title">Leaderboard</h2>
        <span class="stats-header-spacer" aria-hidden="true"></span>
      </header>
      ${LEADERBOARD_TEST_NOTE}
      <section class="stats-card">
        ${toggle('Show', [['day', 'Day'], ['week', 'Week']], view.period, 'period')}
        <div class="leaderboard-nav">
          <button type="button" class="stats-btn" data-step="-1" aria-label="Earlier" ${index === 0 ? 'disabled' : ''}>←</button>
          <h3>${title}</h3>
          <button type="button" class="stats-btn" data-step="1" aria-label="Later" ${isLatest ? 'disabled' : ''}>→</button>
        </div>
        ${isWeek ? '' : toggle('Score', [['first', 'First score'], ['best', 'Best score']], view.type, 'type')}
        <p class="account-hint">${RULES[isWeek ? 'week' : view.type]}</p>
        <div aria-live="polite">${view.reply ? renderBoard(view.reply) : `<p>${escapeHtml(status)}</p>`}</div>
      </section>
      ${renderJoinCard()}
    </div>`;
}

async function refresh() {
  const id = ++view.request;
  view.reply = null;
  draw('Loading…');
  const isCurrent = () => id === view.request && isOpen();
  try {
    await sync();
    const reply = await load(
      isDiscoveries() ? { type: 'discoveries' }
        : view.period === 'week' ? { type: 'week', week: view.weeks[view.weekIndex] }
        : { type: view.type, day: view.days[view.dayIndex].day }
    );
    if (!isCurrent()) return;
    view.reply = reply;
    draw();
  } catch (error) {
    if (isCurrent()) draw(error.message);
  }
}

async function setJoined(button) {
  button.disabled = true;
  try {
    await request('leaderboard', {
      body: { join: button.dataset.join === 'true' }, token: loadStats().sessionToken
    });
    if (isOpen()) await refresh();
  } catch (error) {
    if (!isOpen()) return;
    button.disabled = false;
    button.insertAdjacentHTML(
      'beforebegin', `<p class="account-status is-error" role="alert">${escapeHtml(error.message)}</p>`
    );
  }
}

function handleClick(event) {
  const button = event.target.closest('.leaderboard-page button');
  if (!button) return;
  const { period, type, step, join } = button.dataset;
  if (join) {
    setJoined(button);
    return;
  }
  if (period) view.period = period;
  else if (type) view.type = type;
  else if (step) view[view.period === 'week' ? 'weekIndex' : 'dayIndex'] += Number(step);
  else return;
  refresh();
}

function open(root, changes) {
  if (view.root !== root) root.addEventListener('click', handleClick);
  Object.assign(view, { root, ...changes });
  draw();
  window.scrollTo({ top: 0 });
  refresh();
}

export const showDiscoveryBoard = (root) => open(root, { period: 'all' });

/** `days` are the days open so far, oldest first. Opens on `day`, or on today. */
export function showLeaderboard(root, { days, day, type = 'first' }) {
  const index = days.findIndex((entry) => entry.day === day);
  const weeks = [...new Set(days.map(({ date }) => getWeek(date)))];
  open(root, {
    days, weeks, type, period: 'day',
    dayIndex: index === -1 ? days.length - 1 : index,
    weekIndex: weeks.length - 1
  });
}

/** Says where the player comes for discoveries, on their collection page. */
export async function showDiscoveryPlace(slot) {
  if (!isAccountOpen()) return;
  try {
    await sync();
    const { you, isJoined } = await load({ type: 'discoveries' });
    if (!slot.isConnected || !you) return;
    slot.textContent = isJoined
      ? `You’re ${getOrdinal(you.place)} for rarities found, with ${you.score}.`
      : `You’d be ${getOrdinal(you.place)} for rarities found if you joined the leaderboard.`;
  } catch {
    // It's only a bonus, so leave it out if the server can't be reached
  }
}

/**
 * Says where a finished game comes. A guest's score is compared here on the device, so it
 * is never sent.
 */
export async function showPlace(slot, { day, record }) {
  if (IS_PUBLIC_TESTING && !isAccountOpen()) return;
  const isFirst = record.completedRuns === 1;
  const type = isFirst ? 'first' : 'best';
  const label = isFirst ? 'first' : 'best';
  try {
    await sync();
    const { entries, you, isJoined, isLoggedIn } = await load({ type, day });
    if (!slot.isConnected || isLoggedIn !== isAccountOpen()) return;
    if (isLoggedIn) {
      if (you) {
        slot.textContent = isJoined
          ? `You’re ${getOrdinal(you.place)} for ${label} score.`
          : `You’d be ${getOrdinal(you.place)} for ${label} score if you joined the leaderboard.`;
      }
      return;
    }
    const place = getGuestPlace(
      entries,
      isFirst
        ? { score: record.firstScore }
        : { score: record.bestScore, tries: record.bestScoreAttempt || record.completedRuns }
    );
    if (place) {
      slot.textContent = `You’d be ${getOrdinal(place)} for ${label} score. You need an account to be on the leaderboard.`;
    }
  } catch {
    // It's only a bonus, so leave it out if the server can't be reached
  }
}

/** Why an account's first try at a day won't count, or '' if it will. */
export function getFirstScoreWarning(day, name) {
  if (!isAccountOpen() || loadStats().days[day]?.completed || !getGuestTries(day)) return '';
  return `${name} has already been played on this device without an account, so your first score won’t count for the leaderboard. Your best score still will.`;
}
