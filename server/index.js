/**
 * Obsurd server. It handles accounts, scores and saves rounds, emails bug
 * reports and question reminders, and says whether it is working.
 */

import { config, days, questionMap, questions } from './questions.js';
import { scoreAnswer } from '../js/scoring.js';
import * as accounts from './accounts.js';
import { ApiError, MAX_BODY_LENGTH, addCorsHeaders, json, readBody } from './http.js';
import { getLeaderboard, setJoined } from './leaderboard.js';
import * as progress from './progress.js';
import { sendQuestionReminder } from './reminders.js';
import { sendReport } from './reports.js';
import { updateSchema } from './schema.js';
import { addToTotals, getTotals } from './totals.js';

let schemaReady = null;

/** Checks the database once each time Cloudflare starts a copy of the server. */
function prepareDatabase(db) {
  schemaReady ??= updateSchema(db).catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

async function health(env) {
  // Pull request previews have no database
  let database = env.DB ? 'ok' : 'not_connected';
  try {
    if (env.DB) await prepareDatabase(env.DB);
  } catch (error) {
    console.error('Database check failed', error);
    database = 'error';
  }

  const question = questionMap.get('NR001');
  const { points } = scoreAnswer(question, '4×9', config.rarityMeta);
  const scoring = points === config.rarityMeta.common.points ? 'ok' : 'error';

  const ok = database === 'ok' && scoring === 'ok';
  return json({ ok, database, scoring, questions: questionMap.size }, ok ? 200 : 503);
}

const ROUTES = {
  'POST /api/salt': accounts.getSalt,
  'POST /api/signup': accounts.signUp,
  'POST /api/login': accounts.logIn,
  'POST /api/recover': accounts.recover,
  'POST /api/logout': accounts.logOut,
  'POST /api/logout-everywhere': accounts.logOutEverywhere,
  'POST /api/password': accounts.changePassword,
  'POST /api/username': accounts.changeUsername,
  'GET /api/account': accounts.getAccount,
  'GET /api/account/data': accounts.downloadData,
  'POST /api/account/delete': accounts.deleteAccount,
  'GET /api/stats': progress.getStats,
  'POST /api/rounds': progress.saveRound,
  'POST /api/merge': progress.mergeGuestStats,
  'GET /api/leaderboard': getLeaderboard,
  'POST /api/leaderboard': setJoined,
  'POST /api/report': sendReport,
  'POST /api/totals': addToTotals,
  'GET /api/totals': getTotals
};

const MERGE_BODY_LENGTH = 200000;

const KNOWN_PATHS = new Set(Object.keys(ROUTES).map((route) => route.split(' ')[1]));

async function handle(request, env) {
  const { pathname, searchParams: query } = new URL(request.url);
  const { method } = request;
  if (pathname === '/' || pathname === '/api/health') {
    if (method !== 'GET') throw new ApiError(405, 'method_not_allowed');
    return health(env);
  }
  if (!KNOWN_PATHS.has(pathname)) throw new ApiError(404, 'not_found');
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  const route = ROUTES[`${method} ${pathname}`];
  if (!route) throw new ApiError(405, 'method_not_allowed');
  if (!env.DB) throw new ApiError(503, 'not_connected');

  const maxLength = pathname === '/api/merge' ? MERGE_BODY_LENGTH : MAX_BODY_LENGTH;
  const body = method === 'POST' ? await readBody(request, maxLength) : {};
  await prepareDatabase(env.DB);
  const reply = await route({
    db: env.DB,
    body,
    query,
    now: Date.now(),
    signUpsOpen: env.SIGN_UPS_OPEN === 'yes',
    testCode: env.TEST_CODE,
    tester: env.TESTER,
    email: env.REPORT_EMAIL,
    token: request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '',
    network: request.headers.get('cf-connecting-ip') ?? 'unknown'
  });
  return reply instanceof Response ? reply : json(reply);
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await handle(request, env);
    } catch (error) {
      if (error instanceof ApiError) {
        response = json({ error: error.code }, error.status);
      } else {
        console.error('Request failed', error);
        response = json({ error: 'server_error' }, 500);
      }
    }
    return addCorsHeaders(response, request);
  },

  async scheduled(event, env) {
    await prepareDatabase(env.DB);
    await accounts.cleanUp(env.DB);
    await sendQuestionReminder({
      days, questions, email: env.REPORT_EMAIL, now: event.scheduledTime ?? Date.now()
    });
  }
};
