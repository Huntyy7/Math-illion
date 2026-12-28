import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { getFlipDelay, isLogoStill, pickCard } from '../js/logo.js';

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(file(path), 'utf8');

test('the logo only moves outside questions, on screen, when motion is welcome', () => {
  const home = { view: 'home', isHidden: false, isReducedMotion: false };
  for (const view of ['home', 'archive', 'stats', 'summary']) assert.equal(isLogoStill({ ...home, view }), false);
  for (const view of ['play', 'loading']) assert.equal(isLogoStill({ ...home, view }), true);
  assert.equal(isLogoStill({ ...home, isHidden: true }), true);
  assert.equal(isLogoStill({ ...home, isReducedMotion: true }), true);
});

test('a random card flips every 5 to 9 seconds, never the same one twice running', () => {
  assert.equal(getFlipDelay(0), 5000);
  assert.ok(getFlipDelay(0.999) < 9000);
  for (let last = -1; last < 6; last += 1) {
    const picks = new Set([...Array(100).keys()].map((n) => pickCard(6, last, n / 100)));
    assert.equal(picks.has(last), false);
    assert.equal(picks.size, last === -1 ? 6 : 5);
  }
});

test('the moving logo and the still one on the privacy page match', () => {
  const letters = (text) => [...text.matchAll(/<path fill="#fff" d="([^"]+)"/g)].map((m) => m[1]);
  const [, ...moving] = letters(read('index.html')); // the first is the "?" on the back
  assert.equal(moving.length, 6);
  assert.deepEqual(letters(read('img/logo.svg')), moving);
});

test('every image the pages use exists', () => {
  for (const page of ['index.html', 'privacy.html']) {
    const images = [...read(page).matchAll(/"(img\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(images.length >= 3);
    for (const image of images) assert.ok(existsSync(file(image)), image);
  }
});
