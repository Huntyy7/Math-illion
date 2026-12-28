import test from 'node:test';
import assert from 'node:assert/strict';
import { AWAY_MS, isRefreshDue } from '../js/refresh.js';

const home = { view: 'home', isTyping: false, isNewDay: false, awayMs: 1000 };

test('coming back refreshes on a new day or after a while away', () => {
  assert.equal(isRefreshDue(home), false);
  assert.equal(isRefreshDue({ ...home, isNewDay: true }), true);
  assert.equal(isRefreshDue({ ...home, awayMs: AWAY_MS }), true);
});

test('a refresh never interrupts a question, results, an account screen, a bug report or typing', () => {
  const due = { ...home, isNewDay: true, awayMs: AWAY_MS };
  for (const view of ['play', 'summary', 'account', 'report', 'loading']) {
    assert.equal(isRefreshDue({ ...due, view }), false, view);
  }
  assert.equal(isRefreshDue({ ...due, isTyping: true }), false);
});
