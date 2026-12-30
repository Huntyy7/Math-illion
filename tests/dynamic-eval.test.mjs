import test from 'node:test';
import assert from 'node:assert/strict';
import { questions, score, scoreById } from './helpers.mjs';

// Examples taken from each question's tierSummaries
const EXAMPLES = {
  DE001: {
    common: ['x+sin(0)=5'],
    rare: ['sin(6x)=0.5', 'log(2x)=1', 'x!=120', '2^x=32', 'x²−7x+10=0'],
    epic: ['√(x²+11)=6', '√(x!+1)=11'],
    mathillion: ['x+x=22÷2.2', '2.2x=22÷2']
  },
  DE002: {
    common: ['64+sin(0)', '32+32', '8×8', '128÷2'],
    uncommon: ['6×10+4', '8²', '4³', '√4096'],
    rare: ['2⁶', '(2+2)³', '7²+15', '32÷sin(30)', '4!×2+16', '(1/2)^(-6)', '10^(log(64))'],
    epic: ['16^(3/2)', '√(16³)', '(16×sin(30))²', '2^(3!)', '4^(log(1000))'],
    mathillion: ['32÷sin(32−2)', '33÷sin(33−3)−2']
  },
  DE003: {
    common: ['√(9×2)', '√9×√2', '18^(1/2)', '√(10+8)', '√(36÷2)', '√18+sin(0)'],
    uncommon: ['3√2', '6√2÷2', '2√2+√2', '3×2^(1/2)', '√(3²×2)', '√(3²+3²)'],
    rare: ['√8+√2', '√50−√8', '6÷√2', '324^(1/4)', '5832^(1/6)', '6×sin(45)', '3÷cos(45)', '√(9+√81)', '√(12+3!)'],
    epic: ['∛(18√18)', '√(3!×3)', '3√(log(100))', '3÷(√2−1)−3'],
    mathillion: ['√6×tan(66−6)', '6tan(66−6)÷√6']
  },
  DE004: {
    common: ['2x+6+sin(0)', '3x−x+6', 'x+x+6', '2x+4+2'],
    uncommon: ['2(x+3)', '(4x+12)÷2', '5x+10−3x−4'],
    rare: ['2(x+1)+4', '3(x+2)−x', '2x+√36', '4x×sin(30)+6', '2x+3!', '(2x²+6x)÷x'],
    epic: ['(x+2)²−(x+1)²+3', '(4x²−36)÷(2x−6)'],
    mathillion: ['(2x²+8x+6)÷(x+1)', '(4x²+16x+12)÷(2x+2)']
  },
  DE005: {
    common: ['x+7+sin(0)', 'x+7', '13−x'],
    uncommon: ['3x+1', '4x−2', '2x+4'],
    rare: ['x²+1', '2(x+2)', '30÷x', '√(x+97)', 'log(100)+x²−1', '2^x+2', 'x!+4', '(x+1)!−14', '20×sin(10x)', '10×log(3x+1)', 'x!+2²', '2^x+log(100)'],
    epic: ['√(x²+7)+2x', '√(x!+3)+7'],
    mathillion: ['(x^x+x)÷x', 'x×x+x^(x−x)']
  },
  DE006: {
    common: ['x÷x+sin(0)', 'x÷x', 'x−x+1', '0×x+1'],
    uncommon: ['(x+1)÷(x+1)', 'x²÷x²', '2x−2x+1', 'x⁰'],
    rare: ['(x+1)⁰', 'x×x^(-1)', '2^x×2^(-x)', '(2x+2)÷(2(x+1))'],
    epic: ['sin(x)²+cos(x)²', '(x²−1)÷((x−1)(x+1))', 'tan(x)÷(sin(x)÷cos(x))'],
    mathillion: ['4^x÷2^(2x)', '4^x÷(2^x×2^x)']
  }
};

for (const [id, tiers] of Object.entries(EXAMPLES)) {
  test(`${id}: documented examples score at their tier`, () => {
    for (const [tier, answers] of Object.entries(tiers)) {
      for (const answer of answers) assert.equal(scoreById(id, answer), tier, answer);
    }
  });
}

const scoreAnswerFeedback = (id, answer) => score(questions.find((q) => q.id === id), answer).feedback;

test('0!, 1! and unit trig/logs do not earn concept tiers', () => {
  const cases = [
    ['DE001', 'x+0!=6', 'common'],
    ['DE001', 'x²+0!=26', 'rare'],
    ['DE002', '63+0!', 'common'],
    ['DE002', '65-1!', 'common'],
    ['DE002', '2^(5+0!)', 'rare'],
    ['DE002', '63+sin(90)', 'common'],
    ['DE002', '65+cos(180)', 'common'],
    ['DE002', '2^(5+tan(45))', 'rare'],
    ['DE002', '63+log(10)', 'common'],
    ['DE003', '√(17+0!)', 'common'],
    ['DE004', '2x+5+0!', 'common'],
    ['DE005', 'x+2²+2+0!', 'rare']
  ];
  for (const [id, answer, tier] of cases) assert.equal(scoreById(id, answer), tier, answer);
});

test('multiplying by 1 still counts as padding', () => {
  assert.equal(scoreById('DE003', '1×324^(1/4)'), 'uncommon');
});

const check = (cases) => {
  for (const [id, answer, tier] of cases) assert.equal(scoreById(id, answer), tier, answer);
};

test('knowing sin(0) = 0 or log(10) = 1 earns Common, and never lifts an answer any higher', () => {
  check([
    ['DE002', '64', 'miss'], ['DE002', '64+sin(0)', 'common'], ['DE002', '64×tan(45)', 'common'],
    ['DE002', '32×2+sin(0)', 'common'], ['DE002', '6×10+4+sin(0)', 'uncommon'], ['DE002', '2⁶+sin(0)', 'rare'],
    ['DE001', '2x+1+sin(0)=11', 'uncommon'], ['DE006', 'x−x+sin(90)', 'common'], ['DE013', '50−sin(0)', 'common']
  ]);
});

test('parts that are always 0 or 1 earn nothing', () => {
  check([
    ['DE001', 'x+sin(x)×(2x−x−x)=5', 'common'],
    ['DE001', 'x+sin(x)×2^x×(2x−x−x)=5', 'common'],
    ['DE001', 'x+2^(x+1)−2^x−2^x=5', 'common'],
    ['DE001', 'x×(sin(x)²+cos(x)²)=5', 'common'],
    ['DE001', 'x×2^(x+1)÷(2×2^x)=5', 'common'],
    ['DE002', '8×8+sin(30)×(7−3−4)', 'common'],
    ['DE004', '2x+6+sin(x)×(2x−x−x)', 'miss'],
    ['DE006', '1+sin(x)×(2x−x−x)', 'uncommon']
  ]);
});

test('parts that vanish at the solution earn nothing', () => {
  check([
    ['DE005', 'x+7+(x−3)×sin(x)×2^x', 'common'],
    ['DE005', 'x+7+sin(x−3)+√(x−3)', 'common'],
    ['DE001', '(x−5)×sin(x)×2^x=0', 'common'],
    ['DE001', 'x+(x−5)²=5', 'rare'],
    ['DE001', '(x−5)(x+2)=0', 'rare']
  ]);
});

test('+ 3! − 6 is padding even when the answer already has a 6', () => {
  check([
    ['DE001', 'x+6+3!−6=11', 'common'],
    ['DE001', 'x+3!+6=11+6', 'common'],
    ['DE001', '6x×3!÷6=30', 'common'],
    ['DE002', '60+6−2+3!−6', 'uncommon'],
    ['DE002', '58+3!', 'rare']
  ]);
});

test('nearly equal is not equal', () => {
  check([
    ['DE001', 'x=5.0000005', 'miss'],
    ['DE001', 'x=5.00000000000000001', 'miss'],
    ['DE001', '(log(2)+(x−7))/(9+x)!=0', 'miss'],
    ['DE002', '10^1.80617997', 'miss'],
    ['DE002', '10^1.806179973983887', 'miss'],
    ['DE002', '64+10^(−30)', 'miss'],
    ['DE003', '4.24264', 'miss'],
    ['DE003', '4.242640687119285', 'miss'],
    ['DE004', '2x+6+2^(x−999)', 'miss'],
    ['DE005', 'x+7.0000005', 'miss'],
    ['DE006', 'cos(x÷10^9)+2^(x−99)', 'miss'],
    ['DE006', 'cos(x÷10^30)+2^(x−9999)', 'miss']
  ]);
});

test('exact answers survive decimal rounding', () => {
  check([
    ['DE001', '0.1x+0.2=0.7', 'uncommon'],
    ['DE001', 'x^20×7.1=677108764648437.5', 'rare'],
    ['DE002', '0.1×640', 'common'],
    ['DE002', '10^(log(64))', 'rare'],
    ['DE002', '(6×sin(30))!+58', 'rare']
  ]);
});

test('large factorials and cancelling fractions are accepted', () => {
  check([
    ['DE002', '20!÷19!+44', 'rare'],
    ['DE001', 'x+15=20!÷19!', 'rare'],
    ['DE005', '16!+(x−7)−20922789887986', 'rare'],
    ['DE002', '3×(64÷3)', 'common'],
    ['DE002', '64×1', 'miss'],
    ['DE002', '64+0', 'miss']
  ]);
  const { feedback } = score(questions.find((q) => q.id === 'DE002'), '65!÷64!−1');
  assert.match(feedback, /Factorials above 22!/);
});

test('DE011: a square root is needed, and it has to do something', () => {
  check([
    ['DE011', '√16+20', 'common'],
    ['DE011', '√576', 'common'],
    ['DE011', '576^(1/2)', 'common'],
    ['DE011', '√16×5+4', 'uncommon'],
    ['DE011', '√16+√400', 'rare'],
    ['DE011', '√36×2²', 'rare'],
    ['DE011', '√16!', 'rare'],
    ['DE011', '12+12', 'miss'],
    ['DE011', '4!', 'miss'],
    ['DE011', '24×√1', 'miss'],
    ['DE011', '24+√0', 'miss'],
    ['DE011', '24+√9−3', 'miss'],
    ['DE011', '√9', 'miss']
  ]);
  assert.match(scoreAnswerFeedback('DE011', '12+12'), /must use a square root/);
});

test('DE012: any value strictly between 7 and 8 is accepted', () => {
  check([
    ['DE012', '15÷2', 'common'],
    ['DE012', '5+2.5', 'common'],
    ['DE012', '√55', 'uncommon'],
    ['DE012', '√40+1', 'rare'],
    ['DE012', '7+sin(30)', 'rare'],
    ['DE012', '√(4!+30)', 'rare'],
    ['DE012', '7.5', 'miss'],
    ['DE012', '14÷2', 'miss'],
    ['DE012', '√64', 'miss'],
    ['DE012', '5+4', 'miss']
  ]);
  assert.match(scoreAnswerFeedback('DE012', '14÷2'), /equals 7 exactly/);
  assert.match(scoreAnswerFeedback('DE012', '5+4'), /equals 9, which is not between/);
});

test('DE013: + and × are refused, including hidden multiplying', () => {
  check([
    ['DE013', '100÷2', 'common'],
    ['DE013', '60−10', 'common'],
    ['DE013', '200÷2−50', 'uncommon'],
    ['DE013', '8²−14', 'rare'],
    ['DE013', '5!−70', 'rare'],
    ['DE013', '10²÷log(100)', 'rare'],
    ['DE013', '25+25', 'miss'],
    ['DE013', '5×10', 'miss'],
    ['DE013', '2(25)', 'miss'],
    ['DE013', '5√100', 'miss'],
    ['DE013', '50', 'miss']
  ]);
  assert.match(scoreAnswerFeedback('DE013', '2(25)'), /can’t multiply/);
});

test('DE014: the equation must work for x = 3 and x = −3', () => {
  check([
    ['DE014', 'x²=3²', 'common'],
    ['DE014', 'x²=9', 'uncommon'],
    ['DE014', 'x²+1=10', 'rare'],
    ['DE014', '(x−3)(x+3)=0', 'rare'],
    ['DE014', 'x÷3=3÷x', 'rare'],
    ['DE014', 'x²+3!=15', 'rare'],
    ['DE014', 'x=3', 'miss'],
    ['DE014', 'x²+x=12', 'miss']
  ]);
});

test('trig and logs that cancel by value are accepted, but only score Rare', () => {
  for (const [id, answer, rarity] of [
    ['DE007', '100(sin(10)^2+cos(10)^2)', 'rare'],
    ['DE007', '100×2×sin(30)', 'rare'],
    ['DE010', 'sin(30)÷3cos(60)', 'rare'],
    ['DE010', '(sin(30))/(3cos(60))', 'rare'],
    ['DE010', '(2sin(30))/3', 'rare'],
    ['DE003', '√(18)×(sin(10)^2+cos(10)^2)', 'rare'],
    ['DE004', '(2x+6)(sin(x)^2+cos(x)^2)', 'rare'],
    ['DE005', '(x+7)(sin(x)^2+cos(x)^2)', 'rare']
  ]) {
    assert.equal(scoreById(id, answer), rarity, `${id}: ${answer}`);
  }
});

test('trig that does nothing earns nothing extra', () => {
  for (const [answer, rarity] of [
    ['100+sin(9)−sin(9)', 'miss'],
    ['100+0×sin(30)', 'miss'],
    ['100×sin(30)^0', 'miss'],
    ['100+2sin(9)−sin(9)×2', 'miss'],
    ['100×sin(9)÷sin(9)', 'common'],
    ['100×sin(9)^2÷sin(9)÷sin(9)', 'common'],
    ['50×2+sin(9)−sin(9)', 'common'],
    ['100(sin(10)^2+cos(20)^2)', 'miss']
  ]) {
    assert.equal(scoreById('DE007', answer), rarity, answer);
  }
});

test('questions asking for a calculation never mention expressions when an answer is wrong', () => {
  const asked = questions.filter((q) => q.type === 'dynamic_eval' && q.prompt.startsWith('Write a calculation'));
  assert.equal(asked.length, 7);
  for (const q of asked) {
    for (const answer of ['999', '9+(', '5=5', '√(18)', '1/3', 'x+1']) {
      assert.doesNotMatch(score(q, answer).feedback ?? '', /expression|an calculation/, `${q.id}: ${answer}`);
    }
  }
});

test('Epic needs one harder idea inside another, and small extras or undoing don’t count', () => {
  check([
    ['DE001', 'sin(x²+5)=0.5', 'epic'], ['DE001', '(x²−1)/(x+1)=4', 'epic'], ['DE007', '(4+3!)²', 'epic'],
    ['DE010', '27^(−1/3)', 'epic'], ['DE010', '3^(−1)', 'rare'], ['DE002', '4096^(1/2)', 'rare'],
    ['DE001', 'x!+3!=126', 'rare'], ['DE001', '2^x+log(100)=34', 'rare'], ['DE012', '7^1.01', 'rare'],
    ['DE002', '√(4090+3!)', 'rare'], ['DE005', '√(x²+91)', 'rare'], ['DE011', '√(4!×4!)', 'rare'],
    ['DE002', 'log(10^64)', 'rare'], ['DE002', '√(√16777216)', 'rare'], ['DE002', '(√8)^4', 'rare'], ['DE002', '2^(6×sin(90))', 'rare']
  ]);
});

test('every answer listed for Rare and Epic scores it', () => {
  for (const { id, type, tierSummaries } of questions) {
    if (type !== 'dynamic_eval') continue;
    for (const [tier, pattern] of [['rare', /on its own.*\(e\.g\. (.*)\)$/], ['epic', /harder algebra \(e\.g\. (.*)\)$/]]) {
      check(tierSummaries[tier].match(pattern)[1].split(', ').map((answer) => [id, answer, tier]));
    }
  }
});

test('two different harder ideas that both use x are Epic', () => {
  check([
    ['DE001', 'tan(x×9)=5!÷(12×2x)', 'epic'], ['DE001', 'tan(9x)=log(2x)', 'epic'], ['DE001', 'x!+2^x=152', 'epic'],
    ['DE001', 'tan(9x)=5!÷120', 'rare'], ['DE001', '2^x=x²+7', 'rare'], ['DE001', 'x!=24x', 'rare'], ['DE001', 'tan(9x)=1', 'rare'],
    // Undoing each other, or doing nothing, doesn't count as two
    ['DE005', '10^(log(x))+7', 'rare'], ['DE001', 'log(10^x)=5', 'rare'], ['DE001', 'x!+sin(36x)=120', 'rare'],
    ['DE001', '2^x+sin(x−x)=32', 'rare'], ['DE006', 'x×x^(−1)', 'rare'], ['DE006', '2^x×2^(−x)', 'rare']
  ]);
});

test('powers too big for rounding are still compared properly', () => {
  for (const answer of ['25^x−5^(2x)+(5×5)/(5^2)', '(25^x+1)−5^(2x)', '56^x−7^x×8^x+1', '99^x−99^x+1']) {
    assert.equal(scoreById('DE006', answer), 'uncommon', answer);
  }
  for (const answer of [
    '25^x−5^(2x)+1.0001', '25^x−5^(2x+0.0000001)+1', '25^x−25^x×1.0000000000001+1', '1+2^(x−99)',
    '1+25^x×10^(−20)', '1+sin(180x)', 'cos(360x)'
  ]) assert.equal(scoreById('DE006', answer), 'miss', answer);
  assert.equal(scoreById('DE004', '25^x+2x+6.001−5^(2x)'), 'miss');
  // It's only 2x + 6 with something that cancels out added on
  assert.equal(scoreById('DE004', '25^x+2x+6−5^(2x)'), 'miss');
});
