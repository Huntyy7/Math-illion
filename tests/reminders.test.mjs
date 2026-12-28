import test from 'node:test';
import assert from 'node:assert/strict';
import { countUnused, findRepetitiveDays, sendQuestionReminder } from '../server/reminders.js';

const MONDAY = Date.parse('2030-01-07T03:17:00Z');
const DAY = 86400000;
const day = (date, ids) => ({ date, questions: ids.split(' ') });
const days = [
  day('2030-01-05', 'A1 A2 A3 A4 A5'),
  day('2030-01-06', 'A1 A2 A3 B4 B5'),
  day('2030-01-12', 'A1 A2 C3 C4 C5'),
  day('2030-01-13', 'A1 A2 A3 D4 D5'),
  day('2030-01-14', 'A1 A2 A3 A4 A5')
];
const questions = [
  { id: 'A1', typeLabel: 'Venn' }, { id: 'X1', typeLabel: 'Venn' }, { id: 'A2', typeLabel: 'Number Rack' },
  { id: 'X2', typeLabel: 'Number Rack', retired: true }
];

async function remind(overrides = {}) {
  const sent = [];
  const email = { send: async (message) => { sent.push(message); } };
  await sendQuestionReminder({ days, questions, email, now: MONDAY, ...overrides });
  return sent;
}

test('only days to come with 3 or more repeated questions count', () => {
  assert.deepEqual(findRepetitiveDays(days, '2030-01-07'), [
    { date: '2030-01-13', repeats: 3 }, { date: '2030-01-14', repeats: 5 }
  ]);
});

test('unused questions are counted by type, fewest first', () => {
  assert.deepEqual(countUnused(days, questions), [['Number Rack', 0], ['Venn', 1]]);
});

test('the reminder says when, how many are needed and what is left', async () => {
  const [{ to, subject, text }, ...others] = await remind();
  assert.equal(others.length, 0);
  assert.equal(to, 'obsurd.support@gmail.com');
  assert.match(subject, /running out of new questions/);
  assert.match(text, /From Sunday,? 13 January/);
  assert.match(text, /at least 4 new questions/);
  assert.match(text, /Number Rack: 0\nVenn: 1/);
  assert.match((await remind({ questions: questions.slice(0, 1) }))[0].text, /no new ones left of any type/);
});

test('it is sent on Mondays only, and not when there are enough questions', async () => {
  for (let n = 1; n < 7; n++) assert.equal((await remind({ now: MONDAY + n * DAY })).length, 0);
  assert.equal((await remind({ days: days.slice(0, 3) })).length, 0);
  assert.equal((await remind({ email: undefined })).length, 0);
});

test('a problem sending never stops the nightly clean-up', async (t) => {
  t.mock.method(console, 'error', () => {});
  await remind({ email: { send: async () => { throw new Error('no'); } } });
});
