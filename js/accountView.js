/** The account screens: sign up, log in, recovery and managing an account. */

import { IS_PUBLIC_TESTING } from './testing.js';
import * as account from './account.js';
import {
  getTodayKey, isAccountOpen, keepGuestSeparate, loadGuestStats, loadPendingRounds, loadStats
} from './stats.js';
import { generateUsername, isValidGeneratedUsername } from './usernames.js';
import { escapeHtml } from './renderers.js';

const field = (name, label, attributes, hint = '', id = name) => `
  <div class="account-field">
    <label for="${id}">${label}</label>
    <input id="${id}" name="${name}" class="account-input" required ${attributes}>
    ${hint ? `<p class="account-hint">${hint}</p>` : ''}
  </div>`;

const passwordField = (name, label, isNew) =>
  field(
    name,
    label,
    `type="password" autocomplete="${isNew ? 'new' : 'current'}-password" maxlength="200" ${
      isNew ? `minlength="${account.MIN_PASSWORD_LENGTH}"` : ''
    }`,
    isNew
      ? `At least ${account.MIN_PASSWORD_LENGTH} characters. Don’t use one you use anywhere else.`
      : '',
    // Phones use this name to tell an existing password from a new one
    `${isNew ? 'new' : 'current'}-password`
  );

/** Phones only offer a saved password when they can see which account it's for. */
const accountNameField = () => `
  <div class="account-field">
    <label for="username">Username</label>
    <input id="username" type="text" class="account-input" readonly autocomplete="username" value="${escapeHtml(loadStats().playerName)}">
  </div>`;

const usernameField = (value = '') =>
  field(
    'username',
    'Username',
    `autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="64" value="${escapeHtml(value)}"`
  );

const showPassword = `
  <label class="account-check"><input type="checkbox" data-show-password> Show password</label>`;

const staySignedIn = `
  <label class="account-check">
    <input type="checkbox" name="stay"> Stay signed in
  </label>
  <p class="account-hint">Keeps you logged in after you close the game. Don’t tick this on a shared computer.</p>`;

const submit = (label, style = 'is-primary') =>
  `<button type="submit" class="stats-btn ${style}">${label}</button>`;

const go = (view, label) =>
  `<button type="button" class="stats-link-btn" data-go="${view}">${label}</button>`;

const act = (name, label, style = '') =>
  `<button type="button" class="stats-btn ${style}" data-act="${name}">${label}</button>`;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const SIGN_UP_LABEL = IS_PUBLIC_TESTING ? 'I have a test code' : 'Create an account';

const VIEWS = {
  guest: {
    title: 'Account',
    body: () => `
      <p>You don’t need an account to play. Without one, your stats stay in this browser.</p>
      ${
        IS_PUBLIC_TESTING
          ? '<p class="test-note"><strong>Accounts open at launch.</strong> For now, only invited testers can make one.</p>'
          : '<p>With one, your stats are saved online too, so you can use them on any device.</p>'
      }
      <div class="account-actions">
        <button type="button" class="stats-btn" data-go="signup">${SIGN_UP_LABEL}</button>
        <button type="button" class="stats-btn" data-go="login">Log in</button>
      </div>`
  },

  signup: {
    title: 'Create an account',
    body: ({ username, askTestCode }) => `
      <form>
        <div class="account-field">
          <label for="username">Your username</label>
          <div class="account-row">
            <input id="username" name="username" class="account-input" readonly autocomplete="username" value="${escapeHtml(username)}">
            <button type="button" class="stats-btn is-sm" data-act="new-name">🎲 Change</button>
          </div>
          <p class="account-hint">Usernames are made up, so you never have to share your real name.</p>
        </div>
        ${passwordField('password', 'Password', true)}
        ${showPassword}
        ${askTestCode ? field('testCode', 'Test code', 'autocomplete="off" autocapitalize="off" spellcheck="false"') : ''}
        ${staySignedIn}
        <p class="account-hint">We save your username, your scores and the answers you find, never your real name or email. You can delete it all at any time. <a href="privacy.html" target="_blank" rel="noopener">Privacy notice</a></p>
        ${submit('Create account')}
      </form>
      <p>${go('login', 'I already have an account')}</p>`,
    submit: async (form, view) => {
      try {
        const code = await account.signUp({ ...form, season: view.season });
        view.show('code', { code, isNew: true });
      } catch (error) {
        if (error.code === 'username_taken') view.data.username = generateUsername();
        if (error.code === 'sign_ups_closed') view.data.askTestCode = true;
        throw error;
      }
    }
  },

  login: {
    title: 'Log in',
    body: ({ username = '' }) => `
      <form>
        ${usernameField(username)}
        ${passwordField('password', 'Password', false)}
        ${showPassword}
        ${staySignedIn}
        ${submit('Log in')}
      </form>
      <p>${go('recover', 'I’ve forgotten my username or password')}</p>
      <p>${go('signup', SIGN_UP_LABEL)}</p>`,
    submit: async (form, view) => {
      await account.logIn({ ...form, season: view.season });
      await view.enter();
    }
  },

  recover: {
    title: 'Get back in',
    body: () => `
      <p>Enter your recovery code and choose a new password. We’ll show you your username, and log out your other devices.</p>
      <form>
        ${field('recoveryCode', 'Recovery code', 'autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"')}
        ${passwordField('password', 'New password', true)}
        ${showPassword}
        ${staySignedIn}
        ${submit('Set new password')}
      </form>
      <p class="account-hint"><strong>No recovery code?</strong> Then you need both your username and password to log in. If your browser saved them, look in its saved passwords. We don’t have your email, so there’s no other way back in.</p>
      <p>${go('login', 'Back to log in')}</p>`,
    submit: async (form, view) => {
      const code = await account.recover({ ...form, season: view.season });
      view.show('code', { code });
    }
  },

  code: {
    title: 'Save your details',
    noBack: true,
    body: ({ code, isNew }) => `
      <p><strong>Save both of these now.</strong> We don’t have your email, so we can’t send them to you later.${
        isNew ? '' : ' Your old recovery code no longer works.'
      }</p>
      <div class="account-code">
        <span class="account-code-label">Username</span>
        <span>${escapeHtml(loadStats().playerName)}</span>
        <span class="account-code-label">Recovery code</span>
        <span id="recovery-code">${escapeHtml(code)}</span>
      </div>
      <div class="account-actions">
        ${act('copy-code', 'Copy both')}
        ${act('save-code', 'Download')}
      </div>
      <ul class="account-list">
        <li>You need your <strong>username</strong> and password to log in.</li>
        <li>If you forget either one, your <strong>recovery code</strong> gets you back in.</li>
        <li>If you lose the code as well, <strong>your account can’t be recovered</strong>.</li>
      </ul>
      <p class="account-hint">You won’t see this code again. Take a screenshot or keep it in your notes, and don’t share it.</p>
      <form>
        <label class="account-check"><input type="checkbox" name="saved" required> I’ve saved my username and recovery code</label>
        ${submit('Continue')}
      </form>`,
    submit: (form, view) => view.enter()
  },

  merge: {
    title: 'Add your guest stats?',
    noBack: true,
    body: ({ guest }) => {
      const days = Object.values(guest.days).filter((day) => day.completed).length;
      return `
        <p>This device has stats from playing without an account: <strong>${escapeHtml(guest.playerName)}</strong>, ${plural(days, 'day')} completed.</p>
        <p>If they’re yours, you can add them to your account. If someone else plays on this device, keep them separate.</p>
        <p class="account-hint">Days you’ve already played on your account keep their first score. Guest days won’t count for the leaderboard.</p>
        <div class="account-actions">
          ${act('merge', 'Add them to my account')}
          ${act('keep-separate', 'Keep them separate')}
        </div>`;
    }
  },

  account: {
    title: 'Your account',
    body: () => {
      const { playerName } = loadStats();
      const waiting = loadPendingRounds().length;
      return `
        <p>Logged in as <strong class="account-name">${escapeHtml(playerName)}</strong></p>
        ${
          account.isLoginNeeded()
            ? `<p>Your login has ended. ${go('login', 'Log in again')} to save your latest scores.</p>`
            : waiting
              ? `<p>${plural(waiting, 'round')} waiting to be saved. We’ll try again when you’re online.</p>`
              : '<p>Your scores are saved to your account.</p>'
        }
        <ul class="account-menu">
          ${account.getMergeableGuest(view.season) ? `<li>${go('merge', 'Add this device’s guest stats')}</li>` : ''}
          <li>${go('username', 'Change username')}</li>
          <li>${go('password', 'Change password')}</li>
          <li><button type="button" class="stats-link-btn" data-act="download">Download my data</button></li>
          <li><button type="button" class="stats-link-btn" data-act="logout-everywhere">Log out on all devices</button></li>
          <li><button type="button" class="stats-link-btn is-danger" data-go="delete">Delete my account</button></li>
        </ul>
        ${act('logout', 'Log out')}`;
    }
  },

  logout: {
    title: 'Log out?',
    body: () => `
      <p>${plural(loadPendingRounds().length, 'round')} couldn’t be saved to your account. If you log out now, you’ll lose ${loadPendingRounds().length === 1 ? 'it' : 'them'}.</p>
      <div class="account-actions">
        ${act('logout-anyway', 'Log out anyway', 'is-danger')}
        <button type="button" class="stats-btn" data-go="account">Stay logged in</button>
      </div>`
  },

  username: {
    title: 'Change username',
    body: ({ username }) => `
      <p>You’ll need the new name to log in, so save it with your recovery code. The code itself stays the same.</p>
      <form>
        <div class="account-row">
          <input id="username" name="username" class="account-input" readonly aria-label="New username" value="${escapeHtml(username)}">
          <button type="button" class="stats-btn is-sm" data-act="new-name">🎲 Another</button>
        </div>
        ${submit('Use this name')}
      </form>`,
    submit: async ({ username }, view) => {
      try {
        await account.changeUsername(username);
      } catch (error) {
        if (error.code === 'username_taken') view.data.username = generateUsername();
        throw error;
      }
      view.show('account', { message: `Your username is now ${loadStats().playerName}. Save it, as you’ll need it to log in.` });
    }
  },

  password: {
    title: 'Change password',
    body: () => `
      <p>This logs out your other devices. Your recovery code stays the same.</p>
      <form>
        ${accountNameField()}
        ${passwordField('password', 'Current password', false)}
        ${passwordField('newPassword', 'New password', true)}
        ${showPassword}
        ${submit('Change password')}
      </form>`,
    submit: async (form, view) => {
      await account.changePassword(form);
      view.show('account', { message: 'Your password has been changed.' });
    }
  },

  delete: {
    title: 'Delete your account?',
    body: () => `
      <p>This deletes your account, scores, streaks and discoveries straight away. <strong>It can’t be undone.</strong></p>
      <form>
        ${accountNameField()}
        ${passwordField('password', 'Your password', false)}
        ${showPassword}
        ${submit('Delete my account', 'is-danger')}
      </form>`,
    submit: async ({ password }, view) => {
      await account.deleteAccount(password);
      view.show('guest', { message: 'Your account has been deleted.' });
    }
  }
};

function saveFile(name, text, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

const getDetails = () =>
  `Obsurd account (keep this private)\nUsername: ${loadStats().playerName}\nRecovery code: ${view.data.code}\n`;

/** Shown once, straight after logging out, as people are likely to have forgotten it. */
const getLogOutMessage = (username, where = '') =>
  `You’ve logged out${where}. To log in again, you’ll need your username: ${username}`;

const ACTIONS = {
  'new-name': () => {
    view.data.username = generateUsername();
    view.root.querySelector('#username').value = view.data.username;
  },
  'copy-code': async () => {
    try {
      await navigator.clipboard.writeText(getDetails());
      view.setStatus('Copied. Paste it somewhere safe, such as your notes.');
    } catch {
      getSelection()?.selectAllChildren(view.root.querySelector('.account-code'));
      view.setStatus('Your browser blocked copying. Your details are selected, so you can copy them yourself.');
    }
  },
  'save-code': () => {
    saveFile('obsurd-account.txt', getDetails(), 'text/plain');
    view.setStatus('File created. Keep it somewhere safe.');
  },
  merge: async () => {
    await account.mergeGuest(view.season);
    view.show('account', { message: 'Your guest stats have been added.' });
  },
  'keep-separate': () => {
    keepGuestSeparate();
    view.show('account');
  },
  download: async () => {
    const data = await account.downloadData();
    saveFile(`obsurd-data-${getTodayKey()}.json`, JSON.stringify(data, null, 2), 'application/json');
    view.setStatus('File created with everything we hold about you.');
  },
  logout: async () => {
    await account.sync();
    if (loadPendingRounds().length) return view.show('logout');
    const { playerName } = loadStats();
    await account.logOut();
    view.show('guest', { message: getLogOutMessage(playerName) });
  },
  'logout-anyway': async () => {
    const { playerName } = loadStats();
    await account.logOut();
    view.show('guest', { message: getLogOutMessage(playerName) });
  },
  'logout-everywhere': async () => {
    await account.sync();
    if (loadPendingRounds().length) return view.show('logout');
    const { playerName } = loadStats();
    await account.logOut({ everywhere: true });
    view.show('guest', { message: getLogOutMessage(playerName, ' on all devices') });
  }
};

function getDefaults(name) {
  if (name === 'signup') {
    const { playerName } = loadGuestStats();
    return {
      username: isValidGeneratedUsername(playerName) ? playerName : generateUsername(),
      askTestCode: IS_PUBLIC_TESTING
    };
  }
  if (name === 'username') return { username: generateUsername() };
  if (name === 'login' && isAccountOpen()) return { username: loadStats().playerName };
  if (name === 'merge') return { guest: account.getMergeableGuest(view.season) };
  return {};
}

const view = {
  root: null,
  season: null,
  onBack: null,
  name: null,
  data: {},

  setStatus(message, isError = false) {
    const status = this.root.querySelector('.account-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
    if (message) status.scrollIntoView({ block: 'nearest' });
  },

  isOpen: () => Boolean(view.root?.querySelector('.account-page')),

  show(name, data = {}) {
    // The player may have moved on while something was loading. A recovery code is only
    // ever shown once, so it appears wherever they are.
    if (!this.isOpen() && name !== 'code') return;
    this.name = name;
    this.data = { ...getDefaults(name), ...data };
    this.draw();
    window.scrollTo({ top: 0 });
  },

  /** After logging in: load saved stats, then offer to add any guest stats. */
  async enter() {
    const isLoaded = await account.sync({ season: this.season, reload: true });
    // They may have tapped away, so the page they're on needs the new stats
    if (!this.isOpen()) this.onUpdate();
    else if (account.isMergeOffered(this.season)) this.show('merge');
    else this.show('account', isLoaded ? {} : { message: 'Your saved stats couldn’t be loaded yet. They’ll appear when you’re back online.' });
  },

  draw() {
    const { title, body, noBack } = VIEWS[this.name];
    this.root.innerHTML = `
      <div class="stats-page account-page">
        <header class="stats-header">
          ${noBack ? '<span class="stats-header-spacer"></span>' : '<button type="button" class="stats-back-btn" data-back>← Back</button>'}
          <h2 class="stats-title">${title}</h2>
          <span class="stats-header-spacer" aria-hidden="true"></span>
        </header>
        <section class="stats-card">
          <p class="account-status" role="status"></p>
          ${body(this.data)}
        </section>
      </div>`;
    if (this.data.message) this.setStatus(this.data.message);
    this.onDraw();
  },

  /** Runs something slow with the buttons switched off, and shows any problem. */
  async run(task, values = null) {
    const page = this.root.querySelector('.account-page');
    const buttons = [...page.querySelectorAll('button')];
    buttons.forEach((button) => { button.disabled = true; });
    this.setStatus('One moment…');
    try {
      await task();
      if (page.isConnected && this.root.querySelector('.account-status').textContent === 'One moment…') {
        this.setStatus('');
      }
    } catch (error) {
      if (!page.isConnected) return;
      if (error.code === undefined) console.error(error);
      this.draw();
      // Keep what was typed, so a small mistake doesn't mean starting again
      for (const [name, value] of Object.entries(values ?? {})) {
        const input = this.root.querySelector(`[name="${name}"]`);
        if (!input || input.readOnly) continue;
        if (input.type === 'checkbox') input.checked = value;
        else input.value = value;
      }
      this.setStatus(
        error.code ? error.message : 'Something went wrong. Please try again.', true
      );
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }
};

function handleClick(event) {
  if (!event.target.closest('.account-page')) return;
  const button = event.target.closest('button');
  if (event.target.matches('[data-show-password]')) {
    for (const input of view.root.querySelectorAll('[autocomplete$="-password"]')) {
      input.type = event.target.checked ? 'text' : 'password';
    }
  } else if (button?.dataset.go) {
    view.show(button.dataset.go);
  } else if (button && 'back' in button.dataset) {
    const isTop = view.name === 'guest' || view.name === 'account';
    if (isTop) view.onBack();
    else view.show(isAccountOpen() ? 'account' : 'guest');
  } else if (button?.dataset.act === 'new-name') {
    ACTIONS['new-name']();
  } else if (button?.dataset.act) {
    view.run(ACTIONS[button.dataset.act]);
  }
}

function handleSubmit(event) {
  if (!event.target.closest('.account-page')) return;
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  for (const box of form.querySelectorAll('input[type="checkbox"][name]')) values[box.name] = box.checked;
  view.run(
    () => VIEWS[view.name].submit({ ...values, staySignedIn: values.stay === true }, view),
    values
  );
}

/** Opens the account screens inside `root`. */
export function showAccountView(root, { season, onBack, onUpdate, onDraw, page }) {
  if (view.root !== root) {
    root.addEventListener('click', handleClick);
    root.addEventListener('submit', handleSubmit);
  }
  Object.assign(view, { root, season, onBack, onUpdate, onDraw });
  root.innerHTML = '<div class="account-page"></div>';
  view.show(page ?? (isAccountOpen() ? 'account' : 'guest'));
}
