/** The page for reporting a bug, which is emailed to the owner. */

import { request } from './api.js';
import { escapeHtml, renderPageHeader } from './renderers.js';
import { loadStats } from './stats.js';

const SUPPORT = '<a href="mailto:obsurd.support@gmail.com">obsurd.support@gmail.com</a>';

/** A short name such as "Safari 26 on iPhone". It leaves out the rest of what the browser says. */
export function describeBrowser(agent) {
  const find = (options) => options.find(([, pattern]) => pattern.test(agent));
  const browser = find([
    ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+).*Safari/]
  ]);
  const system = find([
    ['iPhone', /iPhone/],
    ['iPad', /iPad/],
    ['Android', /Android/],
    ['Chromebook', /CrOS/],
    ['Windows', /Windows/],
    ['Mac', /Macintosh/],
    ['Linux', /Linux/]
  ]);
  const name = browser ? `${browser[0]} ${agent.match(browser[1])[1]}` : 'Another browser';
  return system ? `${name} on ${system[0]}` : name;
}

/** The latest day this browser has played, or null. */
export function getLastDay(days) {
  const played = Object.values(days).filter((day) => day.lastPlayedAt || day.completed || day.attempts);
  return played.length ? Math.max(...played.map(({ day }) => Number(day))) : null;
}

export function showBugReport(root) {
  const device = `${describeBrowser(navigator.userAgent)}, ${window.innerWidth} × ${window.innerHeight} screen`;
  const lastDay = getLastDay(loadStats().days);
  root.innerHTML = `
    <div class="stats-page report-page">
      ${renderPageHeader('Report a bug')}
      <section class="stats-card">
        <form>
          <p>Found something that isn’t working? Tell me what happened and I’ll look into it.</p>
          <div class="account-field">
            <label for="report-problem">What went wrong?</label>
            <textarea id="report-problem" name="problem" class="account-input" rows="5" maxlength="1000" required aria-describedby="report-warning"></textarea>
            <p class="account-hint" id="report-warning">Please don’t include any personal details in this report (e.g. name, email).</p>
          </div>
          <div class="account-field">
            <label for="report-where">Which question or page? (optional)</label>
            <input id="report-where" name="where" class="account-input" maxlength="100" autocomplete="off">
          </div>
          <div class="account-hint">
            <p>These are sent too, to help me find the problem:</p>
            <ul>
              <li>${escapeHtml(device)}</li>
              <li>Last day played: ${lastDay ?? 'none yet'}</li>
            </ul>
            <p>Your username isn’t sent. <a href="privacy.html" target="_blank" rel="noopener">Privacy notice</a></p>
          </div>
          <p class="account-status" role="alert"></p>
          <button type="submit" class="stats-btn is-primary">Send report</button>
          <p class="account-hint">I can’t reply to reports. If you’d like an answer, email ${SUPPORT} instead.</p>
        </form>
      </section>
    </div>`;

  const page = root.querySelector('.report-page');
  const form = page.querySelector('form');
  const status = page.querySelector('.account-status');
  const button = page.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { problem, where } = Object.fromEntries(new FormData(form));
    status.textContent = '';
    if (!problem.trim()) {
      status.textContent = 'Please say what went wrong.';
      status.classList.add('is-error');
      form.elements.problem.focus();
      return;
    }
    button.disabled = true;
    button.textContent = 'Sending…';
    try {
      await request('report', { body: { problem, where, device, lastDay } });
      if (!page.isConnected) return;
      form.outerHTML = `
        <div class="report-sent" role="status" tabindex="-1">
          <h3>Thank you!</h3>
          <p>Your report has been sent, and I’ll look into it.</p>
          <button type="button" class="stats-btn is-primary" data-action="go-home">Back to Home</button>
        </div>`;
      page.querySelector('.report-sent').focus();
    } catch (error) {
      if (!page.isConnected) return;
      // What they wrote stays in the boxes, so they can try again
      status.textContent = error.message;
      status.classList.add('is-error');
      button.disabled = false;
      button.textContent = 'Send report';
    }
  });
}
