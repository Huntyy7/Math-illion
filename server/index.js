// Temporary password test: shows how much password hashing Cloudflare allows.
// Stores nothing. The real game server will replace this file.
const LEVELS = [0, 10000, 25000, 50000, 100000, 200000, 600000];

async function slowHash(total) {
  // Uses a made-up password, never a real one
  let data = crypto.getRandomValues(new Uint8Array(16));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  // Cloudflare allows at most 100,000 rounds per call, so bigger totals are chained
  for (let left = total; left > 0; left -= 100000) {
    const key = await crypto.subtle.importKey('raw', data, 'PBKDF2', false, ['deriveBits']);
    data = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: Math.min(left, 100000) }, key, 256);
  }
}

const PAGE = `<!DOCTYPE html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Password test</title>
<body style="font:16px system-ui;max-width:560px;margin:2rem auto;padding:0 1rem">
<h1>Password test</h1><p>Takes about a minute. Keep this page open.</p>
<button id="go" style="font:inherit;padding:.6rem 1rem">Start test</button>
<pre id="out" style="white-space:pre-wrap;background:#f4f4f7;padding:1rem"></pre>
<script>
const LEVELS = ${JSON.stringify(LEVELS)}, TRIES = 30;
const out = document.getElementById('out'), go = document.getElementById('go');
const log = (line) => { out.textContent += line + '\\n'; };
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
go.onclick = async () => {
  go.disabled = true; out.textContent = '';
  let base = 0;
  log('SERVER');
  for (const n of LEVELS) {
    const times = [], errors = {};
    for (let i = 0; i < TRIES; i++) {
      const start = performance.now();
      let status;
      try {
        const res = await fetch('/hash?n=' + n + '&i=' + i, { cache: 'no-store' });
        const text = await res.text();
        status = res.ok ? 'ok' : res.status + ' ' + ((text.match(/error code: \\d+|Error \\d{4}|\\b1102\\b/i) || [text.slice(0, 60)])[0]);
      } catch (e) { status = 'no reply'; }
      if (status === 'ok') times.push(performance.now() - start);
      else errors[status] = (errors[status] || 0) + 1;
    }
    const mid = times.length ? middle(times) : null;
    if (n === 0) base = mid || 0;
    log(n + ' rounds: ' + times.length + '/' + TRIES + ' worked' +
      (mid === null ? '' : ', about ' + Math.max(0, Math.round(mid - base)) + ' ms extra') +
      (Object.keys(errors).length ? ', errors ' + JSON.stringify(errors) : ''));
  }
  log('');
  log('THIS DEVICE');
  const key = await crypto.subtle.importKey('raw', new Uint8Array(16), 'PBKDF2', false, ['deriveBits']);
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(16), iterations: 600000 }, key, 256);
    times.push(performance.now() - start);
  }
  log('600000 rounds: ' + Math.round(middle(times)) + ' ms');
  log('');
  log('FINISHED');
  go.disabled = false;
};
</script></body></html>`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/hash') {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    const n = Number(url.searchParams.get('n'));
    if (!LEVELS.includes(n)) return new Response('Unknown level', { status: 400 });
    try {
      await slowHash(n);
      return new Response('ok', { headers: { 'cache-control': 'no-store' } });
    } catch (e) {
      return new Response(e.name + ': ' + e.message, { status: 500 });
    }
  }
};
