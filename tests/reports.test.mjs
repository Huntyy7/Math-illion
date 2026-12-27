import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeBrowser, getLastDay } from '../js/bugReport.js';
import { setUp } from './test-server.mjs';

const REPORT = { problem: 'The timer stuck', where: 'NR001', device: 'Safari 26 on iPhone', lastDay: 7 };

async function setUpReports() {
  const sent = [];
  const server = await setUp();
  const email = { send: async (message) => { sent.push(message); } };
  const report = (body = {}, options) => server.call('report', { ...REPORT, ...body }, { email, ...options });
  return { ...server, sent, report };
}

test('a report is emailed to the owner, and nothing about it is saved', async () => {
  const { report, sent, db, all } = await setUpReports();
  assert.equal((await report({ username: 'Someone', email: 'a@b.c' }, { ip: '9.8.7.6' })).status, 200);
  assert.equal(sent.length, 1);
  const [{ to, from, subject, text }] = sent;
  assert.equal(to, 'obsurd.support@gmail.com');
  assert.equal(from.email, 'reports@obsurd.co.uk');
  assert.match(subject, /^Obsurd bug report, \d{4}-\d\d-\d\d \d\d:\d\d$/);
  for (const detail of Object.values(REPORT)) assert.ok(text.includes(detail), String(detail));
  assert.doesNotMatch(subject + text, /Someone|a@b\.c|9\.8\.7\.6/);
  const tables = all("SELECT name FROM sqlite_master WHERE type = 'table'");
  const saved = JSON.stringify(tables.map(({ name }) => db.sqlite.prepare(`SELECT * FROM "${name}"`).all()));
  assert.doesNotMatch(saved, /timer stuck|9\.8\.7\.6/);
});

test('reports only need to say what went wrong', async () => {
  const { report, sent } = await setUpReports();
  assert.equal((await report({ where: undefined, device: undefined, lastDay: null })).status, 200);
  assert.match(sent[0].text, /Which question or page: Not given/);
  assert.equal((await report({ problem: 'one\r\ntwo\u0000\u202E' })).status, 200);
  assert.ok(sent[1].text.includes('one\ntwo\n'));
});

test('empty, oversized and made-up reports are refused', async () => {
  const { report, sent } = await setUpReports();
  assert.equal((await report({ problem: ' \n ' })).error, 'empty_report');
  for (const body of [
    { problem: 'a'.repeat(1001) }, { problem: 5 }, { where: 'a'.repeat(101) }, { device: ['x'] },
    { lastDay: '7' }, { lastDay: -1 }, { lastDay: 1.5 }
  ]) assert.equal((await report(body)).error, 'bad_request', JSON.stringify(body).slice(0, 40));
  assert.equal(sent.length, 0);
});

test('only so many reports can be sent an hour', async () => {
  const { report, sent } = await setUpReports();
  for (let i = 0; i < 10; i++) assert.equal((await report()).status, 200);
  assert.equal((await report()).status, 429);
  for (let i = 0; i < 60; i++) await report({}, { ip: `2.2.2.${i}` });
  assert.equal((await report({}, { ip: '3.3.3.3' })).status, 429);
  assert.ok(sent.length <= 60);
});

test('a problem sending is reported without logging what the player wrote', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { report } = await setUpReports();
  const email = { send: async () => { throw Object.assign(new Error('no'), { code: 'E_TEST' }); } };
  assert.deepEqual([(await report({}, { email })).status, (await report({}, { email: null })).error], [503, 'report_not_sent']);
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map((c) => c.arguments)), /timer/);
});

test('Cloudflare only allows reports to go to the support address', () => {
  const settings = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(settings, /"name": "REPORT_EMAIL", "destination_address": "obsurd\.support@gmail\.com"/);
});

test('browsers are described briefly', () => {
  const webkit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
  for (const [agent, name] of [
    [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} Version/26.1 Mobile/15E148 Safari/604.1`, 'Safari 26 on iPhone'],
    [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} CriOS/143.0 Mobile/15E148 Safari/604.1`, 'Chrome 143 on iPhone'],
    ['Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile Safari/537.36', 'Chrome 143 on Android'],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', 'Edge 143 on Windows'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/143.0.0.0 Safari/537.36', 'Chrome 143 on Chromebook'],
    ['Something', 'Another browser']
  ]) assert.equal(describeBrowser(agent), name);
});

test('the last day played ignores days that were never started', () => {
  assert.equal(getLastDay({}), null);
  assert.equal(getLastDay({ 2: { day: 2, attempts: 1 }, 3: { day: 3, attempts: 1 }, 9: { day: 9, attempts: 0 } }), 3);
});
