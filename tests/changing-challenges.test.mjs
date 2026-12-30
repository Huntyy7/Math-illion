/**
 * Changing Obsurd Challenges: the first go at a day is the same for everyone, and replays get a
 * random one from a list in which every challenge has been proved to have an answer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { config, days, questions, score } from './helpers.mjs';
import { getChallenges, withDayChallenge, withNamedChallenge } from '../js/challenge.js';
import { scoreRound } from '../server/rounds.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key)
};
const { pickRandomChallenge, useDayChallenge } = await import('../js/challengePicker.js');
const { loadStats, recordFoundAnswer, updateFoundAnswers } = await import('../js/stats.js');

const asked = questions.filter((question) => question.type === 'dynamic_eval');
const get = (id) => asked.find((question) => question.id === id);

for (const question of asked) {
  test(`${question.id}: every challenge is different and has an answer that scores Obsurd`, () => {
    const all = getChallenges(question);
    assert.ok(all.length >= 20, `only ${all.length}`);
    assert.equal(new Set(all.map(({ text }) => text)).size, all.length);
    for (const challenge of question.challenges) {
      const { rarity } = score({ ...question, challenge }, challenge.example);
      assert.equal(rarity, 'mathillion', `${challenge.text}: ${challenge.example}`);
      // The words have to say the same as the rules
      if (challenge.divideBy) continue;
      const said = (challenge.text.split(/,? and include |, with x/)[0].match(/\d(?=s)/g) ?? []).join('');
      assert.equal(said, challenge.digits, challenge.text);
    }
  });
}

test('factorials are only an occasional challenge', () => {
  for (const { id, challenges } of asked) {
    const count = challenges.filter(({ use }) => use?.includes('factorial')).length;
    assert.ok(count <= challenges.length / 4, `${id}: ${count} of ${challenges.length}`);
  }
});

const getKind = (challenge) => (challenge.divideBy ? 'divide' : challenge.use.join());

test('no kind of rule takes over a question, or comes up twice in a row while there are others left', () => {
  store.clear();
  for (const question of asked) {
    const all = getChallenges(question);
    const counts = Object.groupBy(all, getKind);
    for (const [kind, { length }] of Object.entries(counts)) assert.ok(length <= all.length * 0.3, `${question.id} ${kind}: ${length}`);
    let last = getKind(useDayChallenge(question, 1).challenge);
    for (let i = 1; i < all.length / 2; i++) {
      const next = getKind(pickRandomChallenge(question).challenge);
      assert.notEqual(next, last, question.id);
      last = next;
    }
  }
});

test('the first go at a day has the same challenge every time, and a later day has another', () => {
  const question = get('DE001');
  assert.equal(withDayChallenge(question, 4).challenge.text, withDayChallenge(question, 4).challenge.text);
  assert.notEqual(withDayChallenge(question, 4).challenge.text, withDayChallenge(question, 18).challenge.text);
  const other = questions.find(({ type }) => type === 'venn');
  assert.equal(withDayChallenge(other, 4), other);
  assert.equal(pickRandomChallenge(other), other);
});

test('replays only repeat a challenge once the rest have all come up', () => {
  store.clear();
  const question = get('DE008');
  const total = getChallenges(question).length;
  const texts = [useDayChallenge(question, 10).challenge.text];
  for (let i = 1; i < total * 2; i++) texts.push(pickRandomChallenge(question).challenge.text);
  assert.equal(new Set(texts.slice(0, total)).size, total);
  texts.forEach((text, i) => assert.notEqual(text, texts[i + 1]));
});

test('an answer to one challenge scores its normal points in another', () => {
  const question = get('DE001');
  const answer = 'x + x = 22 ÷ 2.2';
  assert.equal(score(question, answer).rarity, 'mathillion');
  const other = question.challenges.find(({ digits }) => digits === '8');
  const { rarity } = score({ ...question, challenge: other }, answer);
  assert.ok(!['mathillion', 'miss'].includes(rarity), rarity);
});

test('the server scores against the challenge that was shown, and the day’s own one on a first go', () => {
  const entry = days.find(({ questions: ids }) => ids.some((id) => id.startsWith('DE')));
  const now = new Date(`${entry.date}T12:00:00Z`);
  const id = entry.questions.find((item) => item.startsWith('DE'));
  const question = get(id);
  const rarityFor = (challenge, options) => {
    const answers = entry.questions.map((questionId) => questionId === id
      ? { questionId, answer: challenge.example, challenge: challenge.text }
      : { questionId, answer: '' });
    return scoreRound({ day: entry.day, answers }, { now, ...options }).items.find((item) => item.questionId === id).rarity;
  };
  const daily = withDayChallenge(question, entry.day).challenge;
  const another = question.challenges.find((challenge) =>
    challenge.text !== daily.text && score({ ...question, challenge: daily }, challenge.example).rarity !== 'mathillion');
  assert.equal(rarityFor(another), 'mathillion');
  assert.notEqual(rarityFor(another, { isFirst: true }), 'mathillion');
  const sample = daily.example ? daily : { ...daily, example: '4^x ÷ 2^(2x)' };
  assert.equal(rarityFor(sample, { isFirst: true }), 'mathillion');
  assert.equal(withNamedChallenge(question, 'made up'), question);
});

test('Obsurd answers stay Obsurd in Discoveries, and other answers are never lifted', () => {
  store.clear();
  updateFoundAnswers(questions, config.rarityMeta);
  const { example } = get('DE001').challenges[3];
  const plain = 'x + x = 22 ÷ 2.2';
  const { rarity } = score({ ...get('DE001'), challenge: null }, plain);
  recordFoundAnswer({ questionId: 'DE001', rarity: 'mathillion', answerDisplay: example });
  recordFoundAnswer({ questionId: 'DE001', rarity, answerDisplay: plain });
  assert.equal(recordFoundAnswer({ questionId: 'DE001', rarity: 'rare', answerDisplay: example }).isNewDiscovery, false);
  updateFoundAnswers(questions, config.rarityMeta);
  const found = loadStats().foundAnswers.DE001;
  assert.deepEqual(found.mathillion, [example]);
  assert.ok(found[rarity].includes(plain));
});

test('every Obsurd answer is still Obsurd after the game is opened again', () => {
  store.clear();
  updateFoundAnswers(questions, config.rarityMeta);
  for (const { id, challenges } of asked) {
    for (const { example } of challenges) recordFoundAnswer({ questionId: id, rarity: 'mathillion', answerDisplay: example });
  }
  const before = loadStats().foundAnswers;
  updateFoundAnswers(questions, config.rarityMeta);
  assert.deepEqual(loadStats().foundAnswers, before);
});
