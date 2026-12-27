/** Talks to the Obsurd server. */

const SERVER = 'https://math-illion-server.mathilliongame.workers.dev';
const TIMEOUT_MS = 15000;

const MESSAGES = {
  offline: 'Couldn’t reach the server. Check your connection and try again.',
  server_error: 'Something went wrong on the server. Please try again.',
  try_again: 'Something else changed at the same time. Please try again.',
  too_many_attempts: 'Too many tries. Please wait a while, then try again.',
  not_logged_in: 'You’ve been logged out. Please log in again.',
  wrong_login: 'That username or password isn’t right.',
  wrong_password: 'That password isn’t right.',
  wrong_recovery: 'That recovery code isn’t right.',
  username_taken: 'Someone already has that username. Here’s another one.',
  wrong_test_code: 'That test code isn’t right.',
  sign_ups_closed: 'Sign-ups aren’t open yet. If you have a test code, enter it below.',
  report_not_sent: 'Your report couldn’t be sent. Please try again later, or email obsurd.support@gmail.com.',
  empty_report: 'Please say what went wrong.',
  day_not_open: 'That day isn’t open yet.',
  old_season: 'The game has been updated. Please refresh the page.'
};

export class ApiError extends Error {
  constructor(code) {
    super(MESSAGES[code] ?? MESSAGES.server_error);
    this.code = code;
  }
}

/** Sends a POST if there is a body, or a GET if not. */
export async function request(path, { body, token } = {}) {
  let response;
  let reply;
  try {
    response = await fetch(`${SERVER}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: body && JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout?.(TIMEOUT_MS)
    });
    reply = await response.json();
  } catch {
    throw new ApiError(response ? 'server_error' : 'offline');
  }
  if (!response.ok) throw new ApiError(reply?.error ?? 'server_error');
  return reply;
}
