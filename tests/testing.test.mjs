import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderHome } from '../js/renderers.js';
import { HOME_TEST_NOTE, IS_PUBLIC_TESTING, LEADERBOARD_TEST_NOTE } from '../js/testing.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the testing notes show exactly while sign-ups are closed', () => {
  const isOpen = /"SIGN_UPS_OPEN": "yes"/.test(read('wrangler.jsonc'));
  assert.equal(IS_PUBLIC_TESTING, !isOpen, 'change js/testing.js and wrangler.jsonc together');
  for (const note of [HOME_TEST_NOTE, LEADERBOARD_TEST_NOTE]) assert.equal(note !== '', IS_PUBLIC_TESTING);
  const home = renderHome({ stats: { days: {} }, todayDay: { day: 1, date: '2027-01-01', questions: ['CR001'] } });
  assert.equal(home.includes('class="test-note"'), IS_PUBLIC_TESTING);
  assert.equal(read('privacy.html').includes('only invited testers can make an account'), IS_PUBLIC_TESTING);
});
