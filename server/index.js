/**
 * Math-illion server. For now it only prepares the database and reports whether it is
 * working. Accounts and saving scores come next.
 */

import { config, questionMap } from './questions.js';
import { scoreAnswer } from '../js/scoring.js';
import { updateSchema } from './schema.js';

const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });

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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/api/health') {
      if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      return health(env);
    }
    return json({ error: 'not_found' }, 404);
  }
};
