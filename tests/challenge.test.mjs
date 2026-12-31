/**
 * Obsurd Challenges: for each question, answers that complete it, then ones that don't,
 * mostly because the function or some of the digits do nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score, scoreById } from './helpers.mjs';
import { describeRule } from '../js/challenge.js';
import { renderQuestion } from '../js/renderers.js';

const CASES = {
  DE001: {
    completes: ['x=22/2/2.2', 'x=22/(2.2+2.2)', '2x=22/2.2', '22/x=2*2.2', '2.2x=22/2', 'x+x=22/2.2'],
    fails: ['x=2+2+2/2', 'x+2.2=2+2+2/2+2.2', '2.2x=2.2(2+2+2/2)', 'x=2+2+2.2/2.2', 'x+2.2−2.2=2+2+2/2', 'x=2.0+2+2/2', 'x=2.5*2']
  },
  DE002: {
    completes: ['32/sin(32-2)', '32*2*sin(2*3*3*(2+3))', '32÷sin(33−3)', '33/sin(32−2)−2', '32/sin(3*(32-22))', '2^(3/sin(32-2))'],
    fails: ['2^(3+3)', '32+32+sin(23)-sin(23)', '2*32+sin(3-3)', '32*2*sin(30)/sin(30)', '(32+32)*sin(33)^(2-2)', '2*32*(sin(22)^2+cos(22)^2)']
  },
  DE003: {
    completes: ['√6*tan(66-6)', '6tan(66−6)÷√6', '√6/tan(6*6-6)'],
    fails: ['√(6+6+6)', '√(6+6+6)+tan(6-6)', '√(6+6+6)*tan(6)/tan(6)', '3√2']
  },
  DE004: {
    completes: ['(2x²+8x+6)/(x+1)', '(4x²+16x+12)/(2x+2)', '(2x^2+8x+6)/(1+x)', '(6+8x+2x*x)/(x+1)'],
    fails: ['((2x+6)(x+1))/(x+1)', '(2x(x+4)+6)/(x+1)', '2(x+3)', '(2x^2+6x)/x']
  },
  DE005: {
    completes: ['(x^x+x)/x', 'x/x+x^x/x', 'x*x+x^(x-x)', 'x^(x-x/x)+x/x'],
    fails: ['x+x+x+x/x', 'x*x+x/x', 'x²+1', 'x*x+(x/x)^x', 'x+7']
  },
  DE006: {
    completes: ['4^x/2^(2x)', '2^(2x)/4^x', '4^x÷(2^x×2^x)', '(2^x)^2/4^x', '4^x*2^(-2x)'],
    fails: ['4^x/4^x', '4^x-4^x+4/4', '(2+4)^x/(4+2)^x', '2^x*2^(-x)', '2^x*2^(-x)+4-4', '4^(2x-2x)', '24^x/24^x', '(2+2)^x/4^x', 'x/x', '(4-2-2/2)^x']
  },
  DE007: {
    completes: ['99+tan(5*9)', '95+5*tan(5*9)', '(95+5)÷tan(5×9)', '99+tan(55−5−5)', '99−tan(95+95−55)'],
    fails: ['95+5', '95+5+tan(9-9)', '95+5+tan(9)-tan(9)', '(95+5)*tan(45)', '99+tan(45)']
  },
  DE008: {
    completes: ['3^x=3/3^3', '3/3^x=3^3', '3^3*3^x=3', '3^(x+3)=3'],
    fails: ['x+3=3/3', '3^x+x+3=3/3+3^x', '3^x*(x+3)=3^x*3/3', 'x=-2']
  },
  DE009: {
    completes: ['x*x+√x+√x', 'x+x*(√x+√x)', '(x+x)*√x+x'],
    fails: ['x*x+x', 'x*x+√x*√x', 'x*x+x+√x-√x', 'x*x*√x/√x+x', 'x*x+√(x*x)', 'x*x+x*√x/√x', 'x²+4']
  },
  DE010: {
    completes: ['9^(4.4-4.9)', '9^(9.4−9.9)', '9^(4.9−4.4)/9', '9^((4.9−9.4)÷9)'],
    fails: ['(9-4-4)/(4*4-9-4)', '4/(4+4+4)+9.4-9.4', '9^(-0.5)', '4^(9-9)/(9-4-4)']
  },
  DE011: {
    completes: ['8*√(87-78)', '7+8+√(88−7)', '(7−√(8+8))×8', '8√(8+8−7)'],
    fails: ['√(576)', '8+8+8+√7-√7', '8+8+√(8*8)+7-7', '6√16', '7+7+7+√8*√8-7+√(8+8-7)-√(8+8-7)+2']
  },
  DE012: {
    completes: ['5+5*cos(5+55)', '5+5×cos(55)', '5/cos(55−5−5)', '5cos(5)+5cos(55)'],
    fails: ['√55', '√55+cos(55)-cos(55)', '55/5*√5/√5*cos(55-55)-5+5/5+.5', '7+cos(60)', '5+5cos(60)']
  },
  DE013: {
    completes: ['25/sin(55-25)', '25÷sin(52−22)'],
    fails: ['55-5', '52-2', '55-5-sin(22-22)', '55-5-(sin(5)-sin(5))', '25/sin(30)']
  },
  DE014: {
    completes: ['√(5*5-x²)=5-5/5', '√(x²−5)+√(x²)=5'],
    fails: ['x²=5+5-5/5', '√(x²)=5-(5+5)/5', 'x²+√5=5+5-5/5+√5', 'x²=5+5-√5/√5', '√(25-x²)=4', 'x²*√5=√5*(5+5-5/5)', '√(5*5−x^2)=√(5*5−x^2)']
  }
};

const asked = questions.filter((question) => question.type === 'dynamic_eval');

for (const { id, tierSummaries } of asked) {
  test(`${id}: only answers that meet the Obsurd Challenge score 100`, () => {
    const example = tierSummaries.mathillion.match(/\(e\.g\. (.*)\)$/)[1];
    for (const answer of [example, ...CASES[id].completes]) assert.equal(scoreById(id, answer), 'mathillion', answer);
    for (const answer of CASES[id].fails) assert.notEqual(scoreById(id, answer), 'mathillion', answer);
  });
}

test('the add-on recipe no longer works', () => {
  for (const [id, answer] of [
    ['DE001', 'x+3!+log(100)=13'], ['DE002', '56+3!+log(100)'], ['DE005', 'x+3!+log(10)'], ['DE007', '92+3!+log(100)'],
    ['DE009', 'x+8+3!+log(100)'], ['DE011', '√9+13+3!+log(100)'], ['DE014', 'x²+3!+log(100)=17']
  ]) assert.equal(scoreById(id, answer), 'rare', `${id}: ${answer}`);
});

test('every challenge is hidden behind its button', () => {
  for (const question of asked) {
    const html = renderQuestion({ question, index: 0, total: 5, score: 0, day: 1 });
    assert.match(html, /aria-expanded="false"[^>]*>Try the Obsurd Challenge<[\s\S]*<p id="challenge-text" hidden>/, question.id);
  }
});

test('a near miss says why it isn’t Obsurd, and other answers say nothing', () => {
  const noteFor = (id, answer) => score(asked.find((question) => question.id === id), answer).scoreNote;
  assert.match(noteFor('DE002', 'sin(32−32)+2^(2×3)'), /^So close to the Obsurd Challenge! sin\(32 − 32\) is 0, so it changes nothing and doesn’t count\.$/);
  assert.match(noteFor('DE009', 'x×x+√x×√x'), /√x × √x is just x, so the √ cancels out/);
  assert.match(noteFor('DE006', '2^x×2^(−x)+4−4'), /4 − 4 is 0, so it changes nothing/);
  assert.match(noteFor('DE001', 'x+2.2=2+2+2÷2+2.2'), /2\.2 is on both sides, so it cancels out/);
  assert.match(noteFor('DE001', 'x=2+2+2.2÷2.2'), /2\.2 ÷ 2\.2 is just 1, so the decimal makes no difference/);
  for (const answer of ['32+32', '2^(3!)', '32÷sin(32−2)', '2^(2×3)', '58+3!']) assert.equal(noteFor('DE002', answer), '', answer);
});

test('extra parts that do nothing don’t lose the challenge, but still have to follow its rules', () => {
  for (const [id, answer, isMet] of [
    ['DE001', 'x=sin(2−2)+22/2.2÷2', true], ['DE001', 'x+22=22÷2.2÷2+22', true], ['DE001', 'x=22÷2.2÷2×2÷2', true],
    ['DE002', 'sin(32−32)+32÷sin(32−2)', true], ['DE002', '32÷sin(32−2)+22−22', true], ['DE004', '(2x²+8x+6)÷(x+1)+sin(0)', true],
    ['DE006', '4^x÷2^(2x)+2−2', true], ['DE009', 'x×x+√x+√x+x−x', true], ['DE013', '25÷sin(55−25)−sin(5−5)', true],
    // 0 isn't an allowed digit
    ['DE001', 'x=sin(0)+22÷2.2÷2', false],
    // What's left doesn't do it
    ['DE001', 'x+2.2×2=2+2+2÷2+2.2×2', false], ['DE001', 'x+2.2×2=2+2+2÷2+2.2+2.2', false],
    ['DE002', 'sin(32−32)+2^(2×3)', false], ['DE002', '2^(2×3)×sin(32−2)÷sin(33−3)', false]
  ]) assert.equal(scoreById(id, answer) === 'mathillion', isMet, `${id}: ${answer}`);
});

test('exact trig values count when they make 1, but not trig of 0 or trig that cancels out', () => {
  const isMet = (id, challenge, answer) =>
    score({ ...asked.find((question) => question.id === id), challenge }, answer).rarity === 'mathillion';
  const tan = { text: '', digits: '459', use: ['tan'] };
  const sin = { text: '', digits: '239', use: ['sin'] };
  for (const answer of ['(95+4+5÷5)×tan(45)', '(95+4+5÷5)÷tan(9×5)', '(95+4+5÷5)×tan(45)+tan(5−5)']) assert.ok(isMet('DE007', tan, answer), answer);
  for (const answer of [
    '95+4+5÷5+tan(5−5)', '(95+4+5÷5)×tan(45)÷tan(45)', '(95+4+5÷5)×tan(45)÷tan(9×5)', '(95+4+5÷5)×tan(4)÷tan(4)',
    '95+5+tan(45)−tan(9×5)', '(95+4+5÷5)×tan(45)^(5−5)'
  ]) assert.ok(!isMet('DE007', tan, answer), answer);
  assert.ok(isMet('DE002', sin, '2^(9−3)×sin(92−2)'));
  assert.ok(!isMet('DE002', sin, '2^(9−3)+sin(2×92−2−2)'), 'sin(180) is 0');
  assert.ok(!isMet('DE002', { ...sin, use: ['cos'] }, '2^(9−3)×cos(9−9)'), 'cos(0)');
  assert.ok(!isMet('DE001', { text: '', digits: '45', use: ['tan'] }, 'x×tan(45)=5×tan(45)'));
  assert.ok(!isMet('DE001', { text: '', digits: '459', use: ['tan'] }, 'x×tan(45)=(9−4)×tan(5×9)'));
  // It can't be used to sneak digits into a challenge that doesn't ask for it
  assert.ok(!isMet('DE011', { text: '', digits: '459', use: ['sqrt'] }, '(9+9+√9+√9)×tan(45)'));
});

test('the rule under a challenge fits what it asks for', () => {
  const ruleFor = (use) => describeRule({ use });
  assert.equal(ruleFor(['tan']), 'Adding 0, cancelling out or using tan(0) doesn’t count.');
  assert.equal(ruleFor(['sqrt', 'sin']), 'The √ must change your answer. Adding 0, cancelling out or using sin(0) doesn’t count.');
  assert.equal(ruleFor(['decimal']), 'The decimal must change your answer. Adding 0, multiplying by 1 or cancelling out doesn’t count.');
});

test('one digit that isn’t allowed is pointed out, if it’s the only problem', () => {
  const noteFor = (id, challenge, answer) =>
    score({ ...asked.find((question) => question.id === id), challenge }, answer).scoreNote;
  const tan = { text: '', digits: '3', use: ['power', 'tan'] };
  assert.equal(noteFor('DE008', tan, 'tan(3^3+3^3−3^2)−3=x'),
    'So close to the Obsurd Challenge! You used a 2, but only 3s are allowed. Powers count too.');
  assert.equal(noteFor('DE008', tan, 'tan(3^3+3×6)−3=x'), 'So close to the Obsurd Challenge! You used a 6, but only 3s are allowed.');
  assert.equal(noteFor('DE002', { text: '', digits: '23', use: ['sin'] }, '32÷sin(38−8)'),
    'So close to the Obsurd Challenge! You used an 8, but only 2s and 3s are allowed.');
  assert.equal(noteFor('DE009', { text: '', digits: '', use: ['sqrt'] }, '4x+√x+√x'),
    'So close to the Obsurd Challenge! You used a 4, but no numbers are allowed.');
  assert.match(noteFor('DE002', { text: '', digits: '23', use: ['sin'] }, '32÷sin(30)'), /You used a 0/);
  // Two wrong digits, a missing part, or a part that does nothing isn't close enough for this message
  for (const answer of ['tan(45)−3=x', '3^2−9−2=x', '3^3−29=x']) assert.equal(noteFor('DE008', tan, answer), '', answer);
});

test('an answer that comes down to 1 over something is still read properly', () => {
  const question = asked.find(({ id }) => id === 'DE008');
  assert.equal(question.challenge.text, 'Use only 3s, with x as a power');
  const scoreIt = (answer) => score(question, answer);
  for (const answer of ['3^x=(3÷3)/(3^2)', '3^x=3÷3÷3^2', '3^x=3/(3×3^2)']) {
    assert.equal(scoreIt(answer).points, 60, answer);
    assert.equal(scoreIt(answer).scoreNote,
      'So close to the Obsurd Challenge! You used a 2, but only 3s are allowed. Powers count too.', answer);
  }
  for (const answer of ['3^x=(3÷3)/(3×3)', '3^x=3/(3×3×3)', '3^x=3/3^3']) assert.equal(scoreIt(answer).points, 100, answer);
  for (const answer of ['3^x=1/3^2', '3^x=1/9']) assert.equal(scoreIt(answer).points, 60, answer);
});
