import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHARE_LINK, buildShareText, shareText } from '../js/share.js';
import { renderSummary } from '../js/renderers.js';
import { TIERS, config, questions } from './helpers.mjs';

const day = { day: 9, score: 285, maxScore: 500, rarities: ['epic', 'uncommon', 'common', 'miss', 'mathillion'] };

test('a shared result has the day, score, squares and a plain link, and nothing else', () => {
  assert.equal(buildShareText(day), 'Obsurd Day 9: 285/500\n🟪🟩⬜⬛⭐\nhttps://obsurd.co.uk');
  assert.match(buildShareText({ ...day, isReplay: true }), /^Obsurd Day 9 \(replay\): /);
  assert.doesNotMatch(SHARE_LINK, /[?#]/);
});

test('every rarity has its own symbol', () => {
  const symbols = [...TIERS, 'miss'].map((rarity) => buildShareText({ ...day, rarities: [rarity] }).split('\n')[1]);
  assert.equal(new Set(symbols).size, 6);
});

test('phones use the share menu, and anything else copies', async () => {
  const done = [];
  const nav = {
    share: async ({ text }) => done.push(`shared ${text}`),
    clipboard: { writeText: async (text) => done.push(`copied ${text}`) }
  };
  assert.equal(await shareText('A', { nav, isTouch: true }), 'shared');
  assert.equal(await shareText('B', { nav, isTouch: false }), 'copied');
  assert.deepEqual(done, ['shared A', 'copied B']);

  const fail = (name) => async () => { throw Object.assign(new Error(), { name }); };
  assert.equal(await shareText('C', { nav: { ...nav, share: fail('AbortError') }, isTouch: true }), 'cancelled');
  assert.equal(await shareText('D', { nav: { ...nav, share: fail('NotAllowedError') }, isTouch: true }), 'copied');
  assert.equal(await shareText('E', { nav: {}, isTouch: true }), 'blocked');
});

test('Share result is on a finished day, but not in Test Mode', () => {
  const summary = (isTestMode) => renderSummary({
    dayEntry: { day: 9 }, isToday: true, isTestMode, history: [], totalScore: 0, dayRecord: { bestScore: 0 }, rarityMeta: config.rarityMeta
  });
  assert.match(summary(false), /data-action="share-result"/);
  assert.doesNotMatch(summary(true), /share-result/);
});

test('the summary shows the parts of a question that its prompt leaves out', () => {
  const show = (question) => renderSummary({
    dayEntry: { day: 9 }, isToday: true, totalScore: 0, dayRecord: { bestScore: 0 }, rarityMeta: config.rarityMeta,
    history: [{ question, skipped: true, result: { rarity: 'miss', points: 0, css: 'miss', label: 'Miss' } }]
  });
  const items = { venn: ({ thirdLabel }) => (thirdLabel ? 3 : 2), checklist: () => 5, letter_rack: ({ rack }) => rack.length, number_rack: ({ numbers }) => numbers.length };
  for (const question of questions) {
    const html = show(question);
    assert.doesNotMatch(html, /undefined|null|NaN/, question.id);
    assert.equal((html.match(/<li[ >]/g) ?? []).length, items[question.type]?.(question) ?? 0, question.id);
    assert.equal(html.includes('is-gold'), Boolean(question.requiredLetter), question.id);
    assert.equal(html.includes('review-rule"'), Boolean(question.rule), question.id);
    assert.equal(html.includes('review-target'), Boolean(question.outline) || question.type === 'number_rack', question.id);
    assert.equal(html.includes('Target:'), question.type === 'number_rack', question.id);
  }
});

test('the Clean Sweep summary shows the tapped tiles, but not which were wrong', () => {
  const question = questions.find(({ type }) => type === 'clean_sweep');
  const pick = (level) => question.tiles.find((tile) => tile.level === level).html;
  const show = (answer) => renderSummary({
    dayEntry: { day: 9 }, isToday: true, totalScore: 0, dayRecord: { bestScore: 0 }, rarityMeta: config.rarityMeta,
    history: [{ question, answer, result: { rarity: 'miss', points: 0, css: 'miss', label: 'Miss' } }]
  });
  const html = show(JSON.stringify([pick('easy'), pick('plain')]));
  const items = html.match(/<li[^>]*>/g);
  assert.deepEqual(items, ['<li>', '<li>']);
  assert.doesNotMatch(show(''), /Tiles you tapped/);
});

test('the link preview picture exists at the size given', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const [, path] = html.match(/og:image" content="https:\/\/obsurd\.co\.uk\/([^"]+)"/);
  const png = readFileSync(new URL(`../${path}`, import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 300_000, 'WhatsApp skips large pictures');
});
