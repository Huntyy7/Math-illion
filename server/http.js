/** Shared request and reply helpers. */

const GAME_ORIGIN = 'https://huntyy7.github.io';
const MAX_BODY_LENGTH = 20000;

/** An expected problem, sent to the game as `{ error: code }`. */
export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });

/** Lets only the game's own site read replies in a browser. */
export function addCorsHeaders(response, request) {
  response.headers.append('vary', 'Origin');
  if (request.headers.get('origin') === GAME_ORIGIN) {
    response.headers.set('access-control-allow-origin', GAME_ORIGIN);
    response.headers.set('access-control-allow-methods', 'GET, POST');
    response.headers.set('access-control-allow-headers', 'authorization, content-type');
    response.headers.set('access-control-max-age', '86400');
  }
  return response;
}

export async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_LENGTH) {
    throw new ApiError(413, 'too_large');
  }
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) throw new ApiError(413, 'too_large');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {
    // Falls through to the same error
  }
  throw new ApiError(400, 'bad_request');
}
