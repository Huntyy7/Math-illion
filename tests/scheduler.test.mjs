import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule, getPairs, getRepeatTarget, getUnfairness, orderByDifficulty, pickFairDay } from '../scripts/schedule-days.mjs';
import { days as savedDays, questions } from './helpers.mjs';

const START = '2030-01-01';
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

const run = (bank, existingDays, todayUTC, reset = false) =>
  buildSchedule({
    questions: bank,
    existingDays,
    todayUTC,
    startDateOverride: reset ? todayUTC : null,
    reset
  }).days;

const makeNew = (type, count) => {
  const base = questions.find((q) => q.type === type);
  return Array.from({ length: count }, (_, i) => ({ ...base, id: `NEW${i + 1}`, topics: [] }));
};

/** Runs the scheduler every night, adding `extra` to the banks on night `addOn`. */
function simulate({ nights, addOn = Infinity, extra = [] }) {
  let days = run(questions, [], START, true);
  for (let n = 1; n <= nights; n++) {
    days = run(n >= addOn ? [...questions, ...extra] : questions, days, addDays(START, n));
  }
  return days;
}

function daysUsed(days) {
  const used = new Map();
  for (const d of days) {
    for (const id of d.questions) used.set(id, [...(used.get(id) ?? []), d.day]);
  }
  return used;
}

const mature = simulate({ nights: 120 });

test('past days, today and the next 3 days are locked, and nothing later is', () => {
  const today = addDays(START, 120);
  for (const d of mature) assert.equal(d.locked, d.date <= addDays(today, 3), d.date);
});

test('adding questions never changes a locked day, but does change the open queue', () => {
  const today = addDays(START, 120);
  const cutoff = addDays(today, 3);
  const after = run([...questions, ...makeNew('venn', 3)], mature, today);
  const locked = (days) => days.filter((d) => d.date <= cutoff);
  const open = (days) => days.filter((d) => d.date > cutoff);
  assert.deepEqual(locked(after), locked(mature));
  assert.notDeepEqual(open(after), open(mature));
});

test('a new question of any type is shown within 4 open days once the rest have been used', () => {
  const today = addDays(START, 120);
  for (const type of new Set(questions.map((q) => q.type))) {
    const after = run([...questions, ...makeNew(type, 1)], mature, today);
    const first = after.find((d) => d.questions.includes('NEW1'));
    // It can wait a day or two if it would make a day too easy or too hard
    assert.ok(first?.date <= addDays(today, 7), `${type}: ${first?.date}`);
  }
});

test('several new questions of one type are all shown before that type repeats', () => {
  const today = addDays(START, 120);
  const after = run([...questions, ...makeNew('letter_constraint', 5)], mature, today);
  const shown = after
    .filter((d) => d.date > addDays(today, 3))
    .flatMap((d) => d.questions)
    .filter((id) => /^(LC|NEW)/.test(id));
  assert.deepEqual(shown.slice(0, 5).sort(), ['NEW1', 'NEW2', 'NEW3', 'NEW4', 'NEW5']);
});

test('questions added later join the normal rotation instead of repeating early', () => {
  for (const [type, count] of [['letter_constraint', 1], ['letter_constraint', 5], ['counterexample', 1]]) {
    const used = daysUsed(simulate({ nights: 200, addOn: 100, extra: makeNew(type, count) }));
    assert.ok(used.get('NEW1').length > 1, 'the new question should come round again');
    for (const [id, list] of used) {
      list.slice(1).forEach((day, i) => {
        assert.ok(day - list[i] >= 10, `${id} repeated after ${day - list[i]} days (${count} ${type})`);
      });
    }
  }
});

test('each day has 5 different question types', () => {
  const typeOf = new Map(questions.map((q) => [q.id, q.type]));
  for (const d of mature) {
    assert.equal(new Set(d.questions.map((id) => typeOf.get(id))).size, 5, d.date);
  }
});

test('Clean Sweep is never on the same day as a grid hunt', () => {
  const typeOf = new Map(questions.map((q) => [q.id, q.type]));
  const tiles = mature.map((d) => d.questions.map((id) => typeOf.get(id)).filter((type) => /grid_hunt|clean_sweep/.test(type)));
  assert.ok(tiles.every((types) => types.length <= 1));
  assert.ok(tiles.some((types) => types[0] === 'clean_sweep'));
});

test('Dynamic Evaluation and Number Rack are never on the same day, but the two racks can be', () => {
  const typeOf = new Map(questions.map((q) => [q.id, q.type]));
  const days = mature.map((d) => d.questions.map((id) => typeOf.get(id)));
  const together = (a, b) => days.filter((types) => types.includes(a) && types.includes(b)).length;
  assert.equal(together('dynamic_eval', 'number_rack'), 0);
  assert.ok(together('letter_rack', 'number_rack') > 0);
  for (const type of ['dynamic_eval', 'number_rack', 'letter_rack']) assert.ok(days.flat().includes(type), type);
});

test('running the scheduler twice on the same day changes nothing', () => {
  const today = addDays(START, 120);
  assert.deepEqual(run(questions, mature, today), mature);
});

test('pinned days are kept', () => {
  const today = addDays(START, 120);
  const target = addDays(today, 10);
  const special = ['CR001', 'LC001', 'NG001', 'V001', 'DE001'];
  const pinned = mature.map((d) => (d.date === target ? { ...d, pinned: true, questions: special } : d));
  const after = run([...questions, ...makeNew('venn', 3)], pinned, today);
  assert.deepEqual(after.find((d) => d.date === target).questions, special);
});

test('the saved schedule only uses questions that exist', () => {
  const ids = new Set(questions.map((q) => q.id));
  for (const d of savedDays) for (const id of d.questions) assert.ok(ids.has(id), `day ${d.day}: ${id}`);
});

test('no day has two questions on the same topic', () => {
  const topicsOf = new Map(questions.map((q) => [q.id, q.topics]));
  for (const d of mature) {
    const topics = d.questions.flatMap((id) => topicsOf.get(id));
    assert.equal(new Set(topics).size, topics.length, `day ${d.day}: ${d.questions.join(', ')}`);
  }
});

test('a day is still filled when similar questions cannot be avoided', () => {
  const picked = pickFairDay([[{ id: 'A', topics: ['units'] }], [{ id: 'B', topics: ['units'] }]]);
  assert.deepEqual(picked.map((q) => q.id), ['A', 'B']);
});

test('every day has a fair spread of difficulty, starting easy with a hard question near the end', () => {
  const levelOf = new Map(questions.map((q) => [q.id, q.difficulty]));
  for (const d of mature) {
    const levels = d.questions.map((id) => levelOf.get(id));
    assert.equal(getUnfairness(levels.map((difficulty) => ({ difficulty }))), 0, `day ${d.day}: ${levels}`);
    assert.equal(levels[0], 1, `day ${d.day} starts too hard: ${levels}`);
    assert.ok(!levels.slice(0, 3).includes(3), `day ${d.day} is hard too soon: ${levels}`);
  }
});

test('days that are too hard or too easy are spotted', () => {
  const unfairness = (...levels) => getUnfairness(levels.map((difficulty) => ({ difficulty })));
  assert.ok(unfairness(3, 3, 3, 2, 1) > 0);
  assert.ok(unfairness(1, 1, 1, 1, 1) > 0);
  assert.ok(unfairness(1, 2, 2, 2, 2) > 0);
  assert.equal(unfairness(1, 1, 2, 2, 3), 0);
  assert.equal(orderByDifficulty([{ difficulty: 3 }], 'x').length, 1);
});

test('no day ever reuses the same five questions, and questions rarely meet again', () => {
  const long = simulate({ nights: 400 });
  const keys = long.map((d) => [...d.questions].sort().join());
  assert.equal(new Set(keys).size, long.length);
  const pairs = long.flatMap((d) => getPairs(d.questions));
  const metAgain = pairs.length - new Set(pairs).size;
  assert.ok(metAgain <= pairs.length * 0.02, `${metAgain} of ${pairs.length} pairs met again`);
});

test('a day never copies a pinned day still to come', () => {
  const today = addDays(START, 120);
  const target = mature.find((d) => d.date === addDays(today, 5)).questions;
  const pinned = mature.map((d) => (d.date === addDays(today, 12) ? { ...d, pinned: true, questions: target } : d));
  const after = run(questions, pinned, today);
  assert.equal(after.filter((d) => [...d.questions].sort().join() === [...target].sort().join()).length, 1);
});

test('a used day is only repeated when nothing else is possible', () => {
  const lists = [[{ id: 'A' }, { id: 'C' }], [{ id: 'B' }]];
  const ids = (usedDays) => pickFairDay(lists, { usedDays: new Set(usedDays) }).map((q) => q.id);
  assert.deepEqual(ids(['A+B']), ['C', 'B']);
  assert.deepEqual(ids(['A+B', 'B+C']), ['A', 'B']);
});

test('repeats are mixed in gradually, so new questions last longer', () => {
  const seen = new Set();
  const repeats = mature.map((d) => {
    const count = d.questions.filter((id) => seen.has(id)).length;
    d.questions.forEach((id) => seen.add(id));
    return count;
  });
  assert.deepEqual([1, 14, 15, 24, 25, 34, 35, 500].map(getRepeatTarget), [0, 0, 1, 1, 2, 2, 3, 3]);
  for (let day = 1; day <= 50; day++) {
    assert.equal(repeats[day - 1], getRepeatTarget(day), `day ${day}`);
  }
});

test('a big batch added later is also shared out, 2 new questions a day', () => {
  const extra = ['venn', 'number_gen', 'category_recall', 'letter_constraint'].flatMap((type) =>
    makeNew(type, 5).map((q) => ({ ...q, id: `${type}-${q.id}` })));
  const after = run([...questions, ...extra], mature, addDays(START, 120));
  const open = after.filter((d) => !mature.find((m) => m.date === d.date)?.locked);
  for (const d of open.slice(0, 9)) {
    assert.equal(d.questions.filter((id) => id.includes('NEW')).length, 2, d.date);
  }
});

const higherIds = new Set(questions.filter((q) => q.tier === 'Higher').map((q) => q.id));
const getHigherDays = (days) =>
  days.flatMap((d) => d.questions.filter((id) => higherIds.has(id)).map(() => d.day));

test('there is never more than one Higher question in any 7 days, but they all still come up', () => {
  const days = getHigherDays(mature);
  days.slice(1).forEach((day, i) => assert.ok(day - days[i] >= 7, `days ${days[i]} and ${day}`));
  const seen = new Set(mature.flatMap((d) => d.questions));
  for (const id of higherIds) assert.ok(seen.has(id), id);
});

test('Higher questions also keep away from a pinned one still to come', () => {
  const today = addDays(START, 120);
  const target = addDays(today, 10);
  const pinned = mature.map((d) =>
    d.date === target ? { ...d, pinned: true, questions: ['CR001', 'LC001', 'NG001', 'V001', 'DE006'] } : d);
  const open = run(questions, pinned, today).filter((d) => d.date > addDays(today, 3));
  const day = open.find((d) => d.date === target).day;
  assert.deepEqual(getHigherDays(open.filter((d) => Math.abs(d.day - day) < 7)), [day]);
});
