import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreById } from './helpers.mjs';

// Examples taken from each question's tierSummaries
const EXAMPLES = {
  DE001: {
    rare: ['x+sin(0)=5'],
    epic: ['sin(6x)=0.5', 'log(2x)=1'],
    mathillion: ['√(x+4)=6×sin(30)']
  },
  DE002: {
    common: ['32+32', '8×8', '128÷2'],
    uncommon: ['6×10+4', '8²', '4³', '√4096'],
    rare: ['2⁶', '(2+2)³', '7²+15', '64+sin(0)'],
    epic: ['16^(3/2)', '(1/2)^(-6)', '√(16³)', '32÷sin(30)', '4!×2+16'],
    mathillion: ['(16×sin(30))²', '2^(3!)', '4^(log(1000))']
  },
  DE003: {
    common: ['√(9×2)', '√9×√2', '18^(1/2)', '√(10+8)', '√(36÷2)', '√18+sin(0)'],
    uncommon: ['3√2', '6√2÷2', '2√2+√2', '3×2^(1/2)', '√(3²×2)', '√(3²+3²)'],
    rare: ['√8+√2', '√50−√8', '6÷√2', '324^(1/4)', '5832^(1/6)'],
    epic: ['√(9+√81)', '∛(18√18)', '√(3!×3)', '6×sin(45)'],
    mathillion: ['3√(log(100))', '3÷cos(45)', '3÷(√2−1)−3']
  },
  DE004: {
    common: ['3x−x+6', 'x+x+6', '2x+4+2'],
    uncommon: ['2(x+3)', '(4x+12)÷2', '5x+10−3x−4'],
    rare: ['2(x+1)+4', '3(x+2)−x', '2x+√36', '2x+6+sin(0)'],
    epic: ['(x+2)²−(x+1)²+3', '(2x²+6x)÷x', '4x×sin(30)+6', '2x+3!'],
    mathillion: ['(2x²+8x+6)÷(x+1)', '4x×sin(30)+3!']
  },
  DE005: {
    common: ['x+7', '13−x'],
    uncommon: ['3x+1', '4x−2', '2x+4'],
    rare: ['x²+1', '2(x+2)', '30÷x', '√(x+97)', 'x+7+sin(0)'],
    epic: ['2^x+2', 'x!+4', '(x+1)!−14', '20×sin(10x)', '10×log(3x+1)', '√(x²+7)+2x'],
    mathillion: ['x!+2²', '2^x+log(100)', 'log(100)+x²−1']
  },
  DE006: {
    common: ['x÷x', 'x−x+1', '0×x+1'],
    uncommon: ['(x+1)÷(x+1)', 'x²÷x²', '2x−2x+1', 'x⁰'],
    rare: ['(x+1)⁰', 'x÷x+sin(0)'],
    epic: ['x×x^(-1)', '2^x×2^(-x)', '(2x+2)÷(2(x+1))'],
    mathillion: ['sin(x)²+cos(x)²', '(x²−1)÷((x−1)(x+1))', 'tan(x)÷(sin(x)÷cos(x))']
  }
};

for (const [id, tiers] of Object.entries(EXAMPLES)) {
  test(`${id}: documented examples score at their tier`, () => {
    for (const [tier, answers] of Object.entries(tiers)) {
      for (const answer of answers) assert.equal(scoreById(id, answer), tier, answer);
    }
  });
}

test('0!, 1! and unit trig/logs do not earn concept tiers', () => {
  const cases = [
    ['DE001', 'x+0!=6', 'common'],
    ['DE001', 'x²+0!=26', 'rare'],
    ['DE002', '63+0!', 'common'],
    ['DE002', '65-1!', 'common'],
    ['DE002', '2^(5+0!)', 'rare'],
    ['DE002', '63+sin(90)', 'rare'],
    ['DE002', '65+cos(180)', 'rare'],
    ['DE002', '2^(5+tan(45))', 'rare'],
    ['DE002', '63+log(10)', 'rare'],
    ['DE003', '√(17+0!)', 'common'],
    ['DE004', '2x+5+0!', 'common'],
    ['DE005', 'x+2²+2+0!', 'rare']
  ];
  for (const [id, answer, tier] of cases) assert.equal(scoreById(id, answer), tier, answer);
});

test('multiplying by 1 still counts as padding', () => {
  assert.equal(scoreById('DE003', '1×324^(1/4)'), 'uncommon');
});
