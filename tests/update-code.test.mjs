import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BUILD, CODE_FILES } from '../js/build.js';
import { updateOldCode } from '../js/updateCode.js';
import { getBuild } from '../scripts/update-build.mjs';
import { config } from './helpers.mjs';

let fetched;
let reloads;
let reply;

test.beforeEach(() => {
  const saved = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value)
  };
  fetched = [];
  reloads = 0;
  reply = () => new Response('');
  globalThis.fetch = async (path, { cache }) => {
    fetched.push(`${cache} ${path}`);
    return reply(path);
  };
  globalThis.location = { reload: () => { reloads += 1; } };
});

test('the saved fingerprint matches the code (if not, run: npm run build-id)', () => {
  const { id, source } = getBuild();
  assert.equal(fs.readFileSync(new URL('../js/build.js', import.meta.url), 'utf8'), source);
  assert.equal(config.build, id);
});

test('nothing is downloaded when the code is up to date', async () => {
  assert.equal(await updateOldCode(BUILD), false);
  assert.equal(await updateOldCode(undefined), false);
  assert.deepEqual([fetched, reloads], [[], 0]);
});

test('old code is all downloaded again, then the page reloads', async () => {
  assert.equal(await updateOldCode('new'), true);
  assert.deepEqual(fetched, ['./', ...CODE_FILES].map((path) => `reload ${path}`));
  assert.equal(reloads, 1);
});

test('each new version is only tried once, so it can never loop', async () => {
  await updateOldCode('new');
  assert.equal(await updateOldCode('new'), false);
  assert.equal(reloads, 1);
  assert.equal(await updateOldCode('newer'), true);
});

test('a file removed in the update does not stop it', async () => {
  reply = (path) => new Response('', { status: path === CODE_FILES[0] ? 404 : 200 });
  assert.equal(await updateOldCode('new'), true);
});

test('the game carries on if the download fails or storage is blocked', async () => {
  reply = () => new Response('', { status: 503 });
  assert.equal(await updateOldCode('a'), false);
  reply = () => { throw new TypeError('offline'); };
  assert.equal(await updateOldCode('b'), false);
  globalThis.sessionStorage = { getItem: () => { throw new Error('blocked'); } };
  assert.equal(await updateOldCode('c'), false);
  assert.equal(reloads, 0);
});
