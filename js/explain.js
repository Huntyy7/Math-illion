/**
 * js/explain.js
 * Why a number answer is right or wrong, for the summary. It only ever talks about the player's own
 * answer, and avoids pointing to the next right one, so a replay is still a challenge.
 * scoring.js decides the points, and nothing is shown if the two ever disagree.
 *
 * Each rule returns [isMet, reason]. A Venn has a list of rules, one for each circle in order.
 */
import { normalizeInput, normalizeText } from './scoring.js';

const fmt = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 });
const isWhole = Number.isInteger;
const upTo = (max) => Array.from({ length: max }, (_, i) => i + 1);
const hcf = (a, b) => (b ? hcf(b, a % b) : a);
const factorsOf = (n) => upTo(n).filter((d) => n % d === 0);
const isPrime = (n) => n > 1 && getFactorPair(n) === null;
const digitsOf = (n) => [...String(n)].map(Number);
const digitSum = (n) => digitsOf(n).reduce((a, b) => a + b, 0);
const reverse = (n) => [...String(n)].reverse().join('');
const powerOf = (n) => [...String(n)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
const joinWords = (list, word = 'and') =>
  list.length < 2 ? String(list[0] ?? '') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`;
const count = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
const ordinal = (n) =>
  `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** The two closest factors of a number that isn't prime, or null. */
function getFactorPair(n) {
  for (let d = Math.floor(Math.sqrt(n)); d > 1; d--) if (n % d === 0) return [d, n / d];
  return null;
}

/** 360 becomes 2³ × 3² × 5. */
function primeFactors(n) {
  const parts = [];
  for (let d = 2; n > 1; d++) {
    let power = 0;
    for (; n % d === 0; n /= d) power++;
    if (power) parts.push([d, power]);
  }
  return parts;
}
const showFactors = (n) =>
  primeFactors(n).map(([d, power]) => (power > 1 ? `${d}${powerOf(power)}` : d)).join(' × ');

/* =========================================
   Reasons that several questions share
   ========================================= */
function prime(n) {
  if (n === 1) return [false, '1 only has one factor, so it isn’t prime'];
  const pair = getFactorPair(n);
  if (pair) return [false, `${pair[0]} × ${pair[1]} = ${fmt(n)}, so it isn’t prime`];
  return [true, `The only factors of ${n} are 1 and ${n}, so it’s prime`];
}

const notPrime = (n) => {
  const [isMet, reason] = prime(n);
  return [!isMet && n > 1, reason];
};

const multipleOf = (k) => (n) =>
  n % k === 0
    ? [true, `${k} × ${fmt(n / k)} = ${fmt(n)}`]
    : [false, n < k ? `${n} is smaller than ${k}` : `${fmt(n)} ÷ ${k} leaves a remainder of ${n % k}`];

const factorOf = (total) => (n) =>
  total % n === 0
    ? [true, `${fmt(total)} ÷ ${fmt(n)} = ${fmt(total / n)}`]
    : [false, n > total ? `${fmt(n)} is bigger than ${fmt(total)}` : `${fmt(total)} ÷ ${fmt(n)} leaves a remainder of ${fmt(total % n)}`];

const even = (n) => [n % 2 === 0, `It ends in ${n % 10}, so it’s ${n % 2 ? 'odd' : 'even'}`];
const odd = (n) => [n % 2 === 1, even(n)[1]];

const palindrome = (n) =>
  reverse(n) === String(n)
    ? [true, `${n} is the same backwards`]
    : [false, `Backwards, it’s ${reverse(n)}`];

/** `at(i)` is the ith number of a list that goes up, and `show(i)` is how it's worked out. */
const inList = (at, show, explainMiss, first = 1) => (n) => {
  let i = first;
  while (at(i) < n) i++;
  return at(i) === n ? [true, show(i)] : [false, explainMiss(n)];
};

/** A term of an + b, with n starting from 1. */
const linear = (a, b) => (n) => {
  const i = (n - b) / a;
  const [sign, undo] = b < 0 ? ['−', '+'] : ['+', '−'];
  const add = Math.abs(b);
  if (n < a + b) return [false, 'It’s smaller than the first term'];
  return isWhole(i)
    ? [true, `${a} × ${i} ${sign} ${add} = ${n}, so it’s the ${ordinal(i)} term`]
    : [false, `${n} ${undo} ${add} = ${n - b}, and ${multipleOf(a)(n - b)[1]}`];
};

const showDigitSum = (n) => (n < 10 ? `Its only digit is ${n}` : `${digitsOf(n).join(' + ')} = ${digitSum(n)}`);

const exactFactors = (total) => (n) => {
  const list = factorsOf(n);
  const reason = n === 1 ? 'Its only factor is 1'
    : list.length <= 6 ? `Its factors are ${joinWords(list)}` : `It has ${list.length} factors`;
  return [list.length === total, reason];
};

const interiorAngle = (n) => {
  const outside = 180 - n;
  const sides = 360 / outside;
  if (n >= 180) return [false, 'Every angle in a regular polygon is less than 180°'];
  if (isWhole(sides) && sides > 2) return [true, `The exterior angle is 180° − ${n}° = ${outside}°, and 360 ÷ ${outside} = ${sides} sides`];
  return [false, `The exterior angle would be ${outside}°, and 360 ÷ ${outside} isn’t a whole number of sides`];
};

const obtuse = (n) => [n > 90 && n < 180, n > 90 && n < 180 ? `${n}° is between 90° and 180°` : `${n}° isn’t between 90° and 180°`];

/* =========================================
   One rule for each question
   ========================================= */
const COINS = [200, 100, 50, 20, 10, 5, 2, 1];
const showCoin = (p) => (p < 100 ? `${p}p` : `£${p / 100}`);

const NUMBER_RULES = {
  NG001: (n) => {
    const [isMet, reason] = prime(n);
    // A bigger factor could be a rare prime they haven't found yet
    const smallest = upTo(n).find((d) => d > 1 && n % d === 0);
    return [isMet, isMet || n === 1 ? reason : `${smallest} goes into ${n}, so it isn’t prime`];
  },
  NG002: inList((i) => i * i, (i) => `${i} × ${i} = ${i * i}`,
    (n) => `√${n} is about ${Math.sqrt(n).toFixed(2)}, which isn’t a whole number`),
  NG003: factorOf(360),
  NG004: inList((i) => i ** 3, (i) => `${i} × ${i} × ${i} = ${i ** 3}`,
    (n) => `The cube root is about ${Math.cbrt(n).toFixed(2)}, which isn’t a whole number`),
  NG005: inList((i) => (i * (i + 1)) / 2, (i) => (i < 5
    ? upTo(i).join(' + ') + (i > 1 ? ` = ${(i * (i + 1)) / 2}` : ' is the first one')
    : `1 + 2 + 3 + … + ${i} = ${(i * (i + 1)) / 2}`), () => 'Adding 1 + 2 + 3 and so on jumps past it'),
  NG006: (n) => {
    let [a, b] = [1, 1];
    if (n === 1) return [true, 'The sequence starts 1, 1, 2, 3, 5'];
    while (a + b < n) [a, b] = [b, a + b];
    return a + b === n
      ? [true, `${fmt(a)} + ${fmt(b)} = ${fmt(n)}, and ${fmt(a)} and ${fmt(b)} are the two terms before it`]
      : [false, 'Adding the last two terms each time jumps past it'];
  },
  NG007: interiorAngle,
  NG008: inList((i) => 2 ** i, (i) => `2${powerOf(i)} = ${2 ** i}`,
    (n) => (isPrime(n) ? `${n} is prime, so you can’t make it from 2s` : `${n} = ${showFactors(n)}, and it should be all 2s`), 0),
  NG009: (n) => {
    const parts = primeFactors(n);
    if (n === 1) return [false, '1 has no prime factors'];
    if (parts.length === 2 && parts.every(([, power]) => power === 1)) {
      return [true, `${parts[0][0]} × ${parts[1][0]} = ${n}, and both are prime`];
    }
    return [false, isPrime(n) ? `${n} is prime, so it’s only 1 × ${n}` : `As a product of primes, ${n} = ${showFactors(n)}`];
  },
  NG010: (n) => {
    const root = Math.sqrt(n);
    if (isWhole(root) && isPrime(root)) return [true, `Its factors are 1, ${root} and ${fmt(n)}, because it’s a prime number squared (${root}²)`];
    return [false, exactFactors(3)(n)[1]];
  },
  NG011: linear(7, 1),
  NG012: inList((i) => i * i + i, (i) => `${i}² + ${i} = ${i * i + i}`,
    (n) => `n² + n is the same as n × (n + 1), and no two numbers in a row multiply to make ${n}`),
  NG013: (n) =>
    n % 180 === 0
      ? [true, `(${n / 180 + 2} − 2) × 180 = ${fmt(n)}, so it’s a polygon with ${n / 180 + 2} sides`]
      : [false, `The sum is always a multiple of 180, and ${multipleOf(180)(n)[1]}`],
  NG014: (n) => {
    const face = n / 6;
    const side = Math.sqrt(face);
    if (isWhole(side)) return [true, `6 faces of ${side} × ${side} gives 6 × ${fmt(face)} = ${fmt(n)}`];
    return [false, isWhole(face)
      ? `Each face would be ${fmt(n)} ÷ 6 = ${fmt(face)}, which isn’t a square number`
      : `A cube has 6 equal faces, and ${multipleOf(6)(n)[1]}`];
  },
  NG015: (n) =>
    n % 12 === 0
      ? [true, `There are 12 parts, and ${n} ÷ 12 = ${n / 12}. That’s ${n / 4} : ${n / 3} : ${(5 * n) / 12}`]
      : [false, `There are 12 parts, and ${multipleOf(12)(n)[1]}`],
  NG016: (n) => [n % 25 === 0, `12% of ${n} is ${fmt(0.12 * n)}, so it goes up to ${fmt(1.12 * n)}`],
  NG017: (n) =>
    n % 3 === 0
      ? [true, `There would be ${(2 * n) / 3} red out of ${(5 * n) / 3}, which is 2/5`]
      : [false, `Red to blue must be 2 : 3, and ${multipleOf(3)(n)[1]}`],
  NG018: (n) => {
    const other = primeFactors(n).map(([d]) => d).filter((d) => d > 3);
    if (n === 1) return [false, 'You need at least one 2 or 3'];
    if (n < 4) return [true, `It’s just one ${n}`];
    if (isPrime(n)) return [false, `${n} is prime, so you can’t make it from 2s and 3s`];
    return [!other.length, other.length ? `${fmt(n)} = ${showFactors(n)}, so you’d need ${joinWords(other)} too` : `${showFactors(n)} = ${fmt(n)}`];
  },
  NG019: (n) => {
    const side = upTo(25).find((a) => a * (50 - a) === n);
    if (side) return [true, `${side} cm by ${50 - side} cm: ${side} × ${50 - side} = ${n}, and 2 × (${side} + ${50 - side}) = 100`];
    return [false, n > 625
      ? 'That’s too big for a perimeter of 100 cm'
      : `The two sides add up to 50, and no pair like that multiplies to make ${n}`];
  },
  NG020: (n) => {
    const hours = 240 / n;
    if (n <= 10) return [false, 'It needs to be above 10 km/h'];
    return [isWhole(hours), isWhole(hours) ? `240 ÷ ${n} = ${count(hours, 'hour')}` : `240 ÷ ${n} isn’t a whole number of hours`];
  },
  NG021: (n) => {
    const common = hcf(n, 30);
    return common === 6
      ? [true, n === 6 ? '6 goes into both 6 and 30, and nothing bigger goes into 6' : `${n} = 6 × ${n / 6} and 30 = 6 × 5, and ${n / 6} and 5 only share the factor 1`]
      : [false, `The highest common factor of ${n} and 30 is ${common}`];
  },
  NG022: (n) => {
    const root = Math.sqrt(n);
    const rounded = Math.round(root);
    return [rounded === 13, isWhole(root) ? `√${n} = ${root} exactly` : `√${n} is about ${root.toFixed(2)}, which rounds to ${rounded}`];
  },
  NG023: (n) => {
    const other = primeFactors(n).map(([d]) => d).filter((d) => d !== 2 && d !== 5);
    if (n === 1) return [true, '1/1 = 1'];
    return other.length
      ? [false, `${n}${isPrime(n) ? ' is prime' : ` = ${showFactors(n)}`}. It only stops if the prime factors are just 2s and 5s`]
      : [true, `1/${n} = ${Number((1 / n).toFixed(12))}`];
  },
  NG024: (n) => {
    for (const a of COINS) for (const b of COINS) for (const c of COINS) {
      if (a + b + c === n) return [true, `${showCoin(a)} + ${showCoin(b)} + ${showCoin(c)} = ${n < 100 ? `${n}p` : `£${(n / 100).toFixed(2)}`}`];
    }
    return [false, n > 600 ? 'That’s more than three £2 coins' : 'No three coins add up to this'];
  },
  NG025: (n) => {
    const root = Math.sqrt(n);
    if (isWhole(root)) return [false, `√${n} = ${root}, so there’s no surd left`];
    const outside = upTo(Math.floor(root)).filter((k) => n % (k * k) === 0).at(-1);
    return outside > 1
      ? [true, `√${n} = √${outside ** 2} × √${n / outside ** 2} = ${outside}√${n / outside ** 2}`]
      : [false, `No square number bigger than 1 goes into ${n}, so √${n} can’t be simplified`];
  },
  NG026: (n) => {
    if (n < 9) return [false, 'Even a triangular prism has more than that'];
    return n % 3 === 0
      ? [true, `If each end has ${n / 3} sides, that’s ${n / 3} edges on each end and ${n / 3} joining them: 3 × ${n / 3} = ${n}`]
      : [false, 'No prism has that many edges'];
  },
  NG027: (n) => {
    const top = n / hcf(n, 100);
    const [isMet] = prime(top);
    if (n > 100) return [false, 'It needs to be 100% or less'];
    const fraction = top === n ? `${n}% = ${n}/100, which doesn’t simplify` : `${n}% = ${n}/100 = ${top}/${100 / hcf(n, 100)}`;
    return [isMet, `${fraction}, and ${top} is${isMet ? '' : 'n’t'} prime`];
  },
  NG028: (n) => {
    const common = hcf(n, 30);
    return common === 1
      ? [true, `30 = 2 × 3 × 5, and none of those goes into ${n}`]
      : [false, `Both sides divide by ${common}, so it simplifies to ${n / common} : ${30 / common}`];
  },
  NG029: (n) => {
    if (n < 5) return [false, 'It needs 4 red counters and some blue ones'];
    const isMet = n * (n - 1) < 1200;
    return [isMet, isMet
      ? `P(both red) = 4/${n} × 3/${n - 1} = 12/${n * (n - 1)}, which is more than 1/100`
      : 'With that many counters, P(both red) is less than 1/100'];
  },

  CE001: (n) => {
    if (n % 10 !== 3) return [false, `${fmt(n)} doesn’t end in 3`];
    const [isMet, reason] = notPrime(n);
    return [isMet, isMet ? `It ends in 3, but ${reason}` : `${reason}, which fits the statement`];
  },
  CE002: (n) => {
    if (n % 9) return [false, `It isn’t a multiple of 9: ${multipleOf(9)(n)[1]}`];
    const total = digitSum(n);
    const adding = showDigitSum(n);
    return [total !== 9, total !== 9 ? `9 × ${n / 9} = ${n}, but ${adding}` : `${adding}, which fits the statement`];
  },
  CE003: (n) => {
    const root = Math.sqrt(n);
    const total = factorsOf(n).length;
    return isWhole(root)
      ? [true, n === 1 ? '1 only has one factor' : `It has ${total} factors, which is odd. Factors come in pairs, but ${root} pairs with itself`]
      : [false, `It has ${total} factors, which is even, so it fits the statement`];
  },
  CE004: (n) => {
    const [isMet, reason] = prime(n);
    if (!isMet) return [false, `${reason} to start with`];
    const back = Number(reverse(n));
    const [isBackPrime, backReason] = prime(back);
    if (back === n) return [false, `It’s still ${n} when you reverse it, and it’s prime`];
    return [!isBackPrime, `${n} is prime, ${isBackPrime ? `and so is ${back}` : `but reversed it’s ${back}. ${backReason}`}`];
  },
  CE005: (n) => {
    if (n % 11) return [false, `It isn’t a multiple of 11: ${multipleOf(11)(n)[1]}`];
    const [isSame] = palindrome(n);
    return [!isSame, isSame ? `${n} is the same backwards, which fits the statement` : `11 × ${n / 11} = ${n}, but backwards it’s ${reverse(n)}`];
  },
  CE006: (n) => {
    for (const k of [4, 6]) if (n % k) return [false, `It isn’t a multiple of ${k}: ${multipleOf(k)(n)[1]}`];
    return n % 24
      ? [true, `4 × ${n / 4} = ${n} and 6 × ${n / 6} = ${n}, but ${multipleOf(24)(n)[1]}`]
      : [false, `24 × ${n / 24} = ${n}, which fits the statement`];
  },
  CE007: (n) => {
    if (n % 2 === 0) return [false, `${n} is even, and the statement is about odd numbers`];
    const [isMet, reason] = prime(n);
    return [!isMet, isMet ? `${reason}, which fits the statement` : `${n} is odd, but ${reason}`];
  },
  CE008: (n) => {
    const [isMet, reason] = prime(4 * n + 1);
    return [!isMet, `4 × ${n} + 1 = ${4 * n + 1}. ${reason}`];
  },
  CE009: (n) => {
    if (n < 3) return [false, 'A polygon needs at least 3 sides'];
    const angle = 180 - 360 / n;
    return [!isWhole(angle), `Each angle is 180 − (360 ÷ ${n}) = ${isWhole(angle) ? `${angle}°, which fits the statement` : `${angle.toFixed(2)}…°`}`];
  },
  CE010: (n) => {
    const total = digitSum(n);
    const adding = showDigitSum(n);
    if (total % 2) return [false, `${adding}, which is odd`];
    return [n % 2 === 1, n % 2 ? `${adding}, which is even, but ${n} is odd` : `${n} is even, which fits the statement`];
  },
  CE011: (n) => {
    if (n % 10 !== 4) return [false, `${n} doesn’t end in 4`];
    return [n % 4 !== 0, n % 4 ? `It ends in 4, but ${multipleOf(4)(n)[1]}` : `4 × ${n / 4} = ${n}, which fits the statement`];
  },
  CE012: (n) => {
    if (n % 2) return [false, `${n} is odd, and the statement is about even numbers`];
    return [n % 4 !== 0, `Half of ${n} is ${n / 2}, which is ${n % 4 ? 'odd' : 'even, so it fits the statement'}`];
  },
  CE015: (n) => {
    if (n % 7) return [false, `There are 7 parts, and ${multipleOf(7)(n)[1]}`];
    return [n % 2 === 0, `${(3 * n) / 7} boys and ${(4 * n) / 7} girls makes ${n}, which is ${n % 2 ? 'odd, so it fits the statement' : 'even'}`];
  },
  CE016: (n) => {
    if (n <= 70) return [false, `The mean ${n < 70 ? 'goes down' : 'stays the same'}, and the statement is about when it goes up`];
    if (n > 90) return [false, 'The mean and the median both go up, which fits the statement'];
    return [true, `The mean goes up, but the median ${n < 90 ? 'goes down' : 'stays the same'}`];
  }
};

/* =========================================
   One rule for each circle of a Venn
   ========================================= */
/** Compares a with b, in a sentence that's true either way. */
const compare = (isMet, a, b, unit = '') => [isMet, `${fmt(a)}${unit} is ${a > b ? 'more' : a < b ? 'less' : 'the same, not more or less'}${a === b ? '' : ` than ${fmt(b)}${unit}`}`];

/** Never gives the mean itself, because working it out is the question. */
const againstMean = (n, mean) => `${n} is ${n > mean ? 'higher than' : n < mean ? 'lower than' : 'the same as'} the mean`;

/** Compares a probability of `part` out of n with 1 out of `k`. */
const againstFraction = (event, part, n, k, test) => {
  const scaled = part * k;
  return [test(scaled, n), `P(${event}) is ${part}/${n}, which is ${scaled < n ? 'less than' : scaled > n ? 'more than' : 'exactly'} 1/${k}`];
};

const VENN_RULES = {
  V002: [multipleOf(3), factorOf(3600)],
  V004: [
    (n) => (n % 2 && n > 150 ? [false, `${n} is more than 150`] : odd(n)),
    notPrime
  ],
  V005: [
    palindrome,
    (n) => (n < 10 || n > 1000 ? [false, `${fmt(n)} isn’t between 10 and 1,000`] : multipleOf(3)(n))
  ],
  V008: [
    (n) => {
      const a = upTo(Math.floor(Math.sqrt(n / 2))).find((k) => isWhole(Math.sqrt(n - k * k)));
      return a ? [true, `${a}² + ${Math.sqrt(n - a * a)}² = ${a * a} + ${n - a * a} = ${n}`] : [false, `No two square numbers add up to ${n}`];
    },
    (n) => (n % 2 === 0 && n >= 200 ? [false, `${fmt(n)} isn’t less than 200`] : even(n))
  ],
  V009: [exactFactors(4), (n) => [n <= 100, `${fmt(n)} is${n <= 100 ? '' : 'n’t'} between 1 and 100`]],
  V010: [linear(2, 3), linear(3, 1)],
  V012: [
    (n) => (n % 5 ? [false, `There are 5 parts, and ${multipleOf(5)(n)[1]}`] : [true, `${n} ÷ 5 = ${n / 5}, so it’s ${(2 * n) / 5} : ${(3 * n) / 5}`]),
    (n) => [n % 4 === 0, `A quarter of ${n} is ${fmt(n / 4)}`]
  ],
  V013: [linear(3, 2), linear(5, -1)],
  V014: [
    obtuse,
    (n) => {
      const k = [6, 7].find((d) => n % d === 0);
      return k ? multipleOf(k)(n) : [false, `Neither 6 nor 7 goes into ${n}`];
    }
  ],
  V015: [even, (n) => [digitSum(n) === 10, showDigitSum(n)]],
  V016: [
    (n) => [n > 40, againstMean(n, 40)],
    multipleOf(4)
  ],
  V023: [
    (n) => {
      const a = upTo(12).find((k) => n % k === 0 && n / k <= 12);
      return a ? [true, `${a} × ${n / a} = ${n}`] : [false, `No two numbers up to 12 multiply to make ${n}`];
    },
    (n) => compare(n > 40, n, 40)
  ],
  V024: [multipleOf(7), even, (n) => [String(n).includes('5'), n < 10 ? `Its only digit is ${n}` : `Its digits are ${joinWords(digitsOf(n))}`]],
  V025: [multipleOf(4), multipleOf(6), multipleOf(10)],
  V028: [
    (n) => [n < 130, againstMean(n, 130)],
    (n) => {
      const sorted = [40, 60, 290, n].sort((a, b) => a - b);
      const median = (sorted[1] + sorted[2]) / 2;
      return [median > 60, `The median ${median > 60 ? 'goes up' : median < 60 ? 'goes down' : 'stays the same'}`];
    },
    (n) => [(390 + n) % 4 === 0, `The new mean is ${fmt((390 + n) / 4)}`]
  ],
  V029: [obtuse, multipleOf(10), interiorAngle],
  V030: [
    (n) => [3 * n - 5 > 40, `3 × ${n} − 5 = ${String(3 * n - 5).replace('-', '−')}`],
    (n) => [n * n < 1000, `${n}² = ${fmt(n * n)}`],
    linear(4, 1)
  ],
  V031: [
    (n) => [n > 18, `${n} km/h is ${n > 18 ? 'faster than' : n < 18 ? 'slower than' : 'exactly'} 5 m/s`],
    (n) => [n % 6 === 0, `It goes ${n % 6 ? 'about ' : ''}${fmt(n / 6)} km in 10 minutes`],
    (n) => [n < 112, `${n} km/h is ${n < 112 ? 'slower than' : n > 112 ? 'faster than' : 'exactly'} 70 mph`]
  ],
  V032: [
    (n) => againstFraction('even', Math.floor(n / 2), n, 2, (a, b) => a < b),
    (n) => againstFraction('multiple of 3', Math.floor(n / 3), n, 3, (a, b) => a === b),
    (n) => againstFraction('square number', Math.floor(Math.sqrt(n)), n, 5, (a, b) => a < b)
  ]
};

/* =========================================
   Fractions
   ========================================= */
const showDecimal = ([a, b]) => {
  const value = a / b;
  return isWhole(value * 1e6) ? `${a}/${b} = ${value}` : `${a}/${b} = ${value.toFixed(4).slice(0, -1)}…`;
};
const simplified = ([a, b]) => {
  const common = hcf(a, b);
  return common === 1 ? null : `${a}/${b} simplifies to ${a / common}/${b / common}`;
};
/** Whether it's a terminating decimal, and how you can tell. */
const terminates = ([a, b]) => {
  const isMet = primeFactors(b / hcf(a, b)).every(([d]) => d === 2 || d === 5);
  return [isMet, `${showDecimal([a, b])}${isMet ? '' : ', which goes on forever'}`];
};
const recurs = (value) => {
  const [isMet, reason] = terminates(value);
  return [!isMet, reason];
};
const isBetween = (low, high) => ([a, b]) => [a / b > low && a / b < high, showDecimal([a, b])];

const FRACTION_RULES = {
  V003: [
    isBetween(0.5, 0.75),
    ([a, b]) => {
      const simpler = simplified([a, b]);
      if (b > 25) return [false, `${b} is more than 25`];
      return [!simpler, simpler ?? `${a} and ${b} only share the factor 1, and ${b} is ${b === 25 ? 'exactly 25' : 'less than 25'}`];
    }
  ],
  V006: [
    terminates,
    ([, b]) => [b >= 10 && b <= 25, `${b} is${b >= 10 && b <= 25 ? '' : 'n’t'} between 10 and 25`]
  ],
  V011: [
    ([a, b]) => [a / b > 1 / 6, `${showDecimal([a, b])}, and 1/6 = 0.166…`],
    ([a, b]) => [a / b < 1 / 2, `${showDecimal([a, b])}, and 1/2 = 0.5`]
  ],
  V026: [
    isBetween(0.5, 1),
    recurs,
    ([, b]) => [b <= 15, `${b} is ${b < 15 ? 'less than 15' : b > 15 ? 'more than 15' : 'exactly 15'}`]
  ]
};

/** Leaves decimals, fractions and reversed numbers such as 011 as they are, and keeps × and ÷ on one line. */
const tidy = (text) =>
  text.replace(/(?<![\d./,])[1-9]\d{3,}(?!\/)/g, (digits) => fmt(digits)).replace(/ ([×÷]) /g, '\u00a0$1\u00a0');

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Every number up to 99 in words, with a space rather than a hyphen. */
const NUMBER_WORDS = upTo(99).map((n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim()));

/** For V019: a prime number, in words, with an N in its spelling. */
function explainNumberWord(answer) {
  const word = normalizeText(answer);
  const n = NUMBER_WORDS.indexOf(word) + 1;
  if (!n) return null;
  const hasN = word.includes('n');
  return [prime(n), [hasN, `“${word.replace(' ', '-')}” ${hasN ? 'has an N in it' : 'doesn’t have an N in it'}`]];
}

/** "It needs to be less than 500", for answers past the limit in the question. */
function checkLimit({ prompt }, n) {
  const [, words, text] = prompt.match(/(less than|under|(?<!add )up to) ([\d,]+)/) ?? [];
  if (!text) return null;
  const limit = Number(text.replace(/,/g, ''));
  if (words === 'up to' ? n <= limit : n < limit) return null;
  return `It needs to be ${words === 'up to' ? 'no more' : 'less'} than ${fmt(limit)}`;
}

/**
 * `{ checks, reason }`, where `checks` has a [isMet, reason] for each circle of a Venn. Either can be
 * missing. Returns null if there's nothing to say.
 */
export function explainAnswer(question, answer, isRight) {
  const { id, inputMode, exactlyTwo } = question;
  if (id === 'V019') {
    const checks = explainNumberWord(answer);
    return checks?.every(([isMet]) => isMet) === isRight ? { checks } : null;
  }
  const typed = normalizeInput(answer, inputMode, question.answerFormat);
  let value;
  let extra = null;
  if (FRACTION_RULES[id]) {
    const [, a, b] = typed.match(/^(\d{1,4})\/(\d{1,4})$/) ?? [];
    if (!Number(a) || !Number(b)) return null;
    value = [Number(a), Number(b)];
    extra = simplified(value);
    if (!extra && id === 'V006' && value[0] >= value[1]) extra = 'It needs to be a proper fraction, so less than 1';
    if (!extra && id === 'V011' && value[1] > 12) extra = 'The denominator needs to be 12 or less';
  } else {
    if (!NUMBER_RULES[id] && !VENN_RULES[id]) return null;
    value = Number(typed);
    if (/^\d+\.\d+$/.test(typed)) return isRight ? null : { reason: 'It needs to be a whole number' };
    if (!/^\d{1,7}$/.test(typed) || !value) return null;
    extra = checkLimit(question, value);
  }

  const rules = FRACTION_RULES[id] ?? VENN_RULES[id];
  if (rules) {
    const checks = rules.map((rule) => rule(value));
    const met = checks.filter(([isMet]) => isMet).length;
    const fits = !extra && (exactlyTwo ? met === 2 : met === checks.length);
    if (fits !== isRight) return null;
    if (exactlyTwo && met === 3) extra ??= 'It fits all three circles, not exactly two';
    const isSaid = checks.some(([, reason]) => reason === extra);
    return { checks: checks.map(([ok, reason]) => [ok, tidy(reason)]), reason: isSaid ? null : extra };
  }

  if (extra) return isRight ? null : { reason: extra };
  const [isMet, reason] = NUMBER_RULES[id](value);
  return isMet === isRight && reason ? { reason: tidy(reason) } : null;
}
