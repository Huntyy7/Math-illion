/** When time runs out, the message about the last wrong answer stays on screen above "Time's up!". */
import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score } from './helpers.mjs';
import { renderFeedback, renderRetryPrompt } from '../js/renderers.js';

const question = questions.find(({ id }) => id === 'DE002');
const base = { question, result: score(question, ''), isLast: false, timedOut: true };

test('the last wrong answer and its message stay when time runs out', () => {
  const result = score(question, '60');
  const html = renderFeedback({ ...base, lastTry: { submittedText: '60', result } });
  assert.match(html, /Your Last Try[\s\S]*60[\s\S]*Time’s up!/);
  assert.ok(html.includes(renderRetryPrompt({ submittedText: '60', result }).match(/<p[\s\S]*<\/p>/)[0]));
});

test('it no longer says to try again once time is up', () => {
  const html = renderFeedback({ ...base, lastTry: { submittedText: 'x', result: { feedback: '' } } });
  assert.match(html, /Not quite\./);
  assert.doesNotMatch(html, /try again/i);
});

test('without a wrong answer showing, only time’s up appears', () => {
  assert.doesNotMatch(renderFeedback(base), /Your Last Try/);
});
