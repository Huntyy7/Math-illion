/** Shared request and reply helpers. */

// The game's own address, and its GitHub one until the move is finished
const GAME_ORIGINS = ['https://obsurd.co.uk', 'https://huntyy7.github.io'];
export const MAX_BODY_LENGTH = 20000;

/** An expected problem, sent to the game as `{ error: code }`. */
export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

/** Sends text that is already JSON. */
export const jsonText = (text, status = 200) =>
  new Response(text, {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }
  });

export const json = (body, status) => jsonText(JSON.stringify(body), status);

/** Lets only the game's own site read replies in a browser. */
export function addCorsHeaders(response, request) {
  response.headers.append('vary', 'Origin');
  const origin = request.headers.get('origin');
  if (GAME_ORIGINS.includes(origin)) {
    response.headers.set('access-control-allow-origin', origin);
    response.headers.set('access-control-allow-methods', 'GET, POST');
    response.headers.set('access-control-allow-headers', 'authorization, content-type');
    response.headers.set('access-control-max-age', '86400');
  }
  return response;
}

export async function readBody(request, maxLength = MAX_BODY_LENGTH) {
  if (Number(request.headers.get('content-length')) > maxLength) {
    throw new ApiError(413, 'too_large');
  }
  const text = await request.text();
  if (text.length > maxLength) throw new ApiError(413, 'too_large');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {
    // Falls through to the same error
  }
  throw new ApiError(400, 'bad_request');
}
