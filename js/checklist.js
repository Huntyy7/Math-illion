/**
 * js/checklist.js
 * Checklist: five rules, and one answer that should match as many of them as it can.
 * scoring.js uses this too, so it runs on the server and must not import anything from the page.
 *
 * An answer is its numbers in order, joined by commas, such as "15,6". Any answer that matches
 * a rule scores, so the bank only lists the Obsurd one.
 */
import { renderGapPad } from './fillGaps.js';

const MAX_LENGTH = 4;

/** The rarity for each number of rules matched. The hand-picked answer that matches all 5 is Obsurd. */
export const CHECKLIST_RANKS = ['miss', 'common', 'common', 'uncommon', 'rare', 'epic'];

const isWhole = Number.isInteger;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const count = (a, test) => a.filter(test).length;
const isOdd = (n) => n % 2 === 1;
const isSquare = (n) => n > 0 && isWhole(Math.sqrt(n));
const isCube = (n) => Math.round(Math.cbrt(n)) ** 3 === n;
const isDifferent = (a) => new Set(a).size === a.length;
const isBetween = (n, low, high) => n > low && n < high;
const getHcf = (a, b) => (b ? getHcf(b, a % b) : a);

function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

const term = ([b, c], n) => n * n + b * n + c;
/** The two solutions of x² + bx + c = 0 are this far apart, or NaN if there are none. */
const getSolutionGap = ([b, c]) => Math.sqrt(b * b - 4 * c);
const getPowers = ([a, b, c]) => 2 ** a * 3 ** b * 5 ** c;
/** Works in hundredths first, because 8.64 × 10 isn't exact in code. */
const getStandard = ([a, power]) => (Math.round(a * 100) * 10 ** power) / 100;
const getVolume = ([a, b, c]) => a * b * c;
/** 80 pounds up a% then down b%, in thousandths of a pound. */
const getSalePrice = ([a, b]) => 8 * (100 + a) * (100 - b);

const line = (html, extra = '') => `<div class="gap-line${extra}">${html}</div>`;
const word = (text) => `<b>${text}</b>`;
const letter = (name) => `<i class="gap-x">${name}</i>`;
const joined = (...parts) => `<span class="gap-term">${parts.join('')}</span>`;
const row = (length) => (g) => line(Array.from({ length }, (_, i) => g(i)).join(''), ' is-row');
const list = (n) => n.join(', ');
const times = (n) => (n === 1 ? '' : n);

/**
 * For each layout: `draw` places the boxes, `show` writes out an answer, and `rules` are the five
 * rules with their tests, easiest first. `check` says why an answer isn't allowed at all.
 * With `anyOrder` the numbers reach these smallest first.
 */
export const LAYOUTS = {
  fiveNumbers: {
    anyOrder: true,
    draw: row(5),
    show: list,
    rules: [
      ['Exactly one number is prime', (a) => count(a, isPrime) === 1],
      ['Exactly one number is odd', (a) => count(a, isOdd) === 1],
      ['The mean is between 6 and 8', (a) => isBetween(sum(a), 30, 40)],
      ['The range is 15', (a) => a[4] - a[0] === 15],
      ['The median is ¼ of the biggest', (a) => 4 * a[2] === a[4]]
    ]
  },
  sequence: {
    draw: (g) => line(joined(letter('n'), word('²')) + word('+') + joined(g(0), letter('n')) + word('+') + g(1)),
    show: ([b, c]) => `$n^2 + ${times(b)}n + ${c}$`,
    rules: [
      ['The 1st term is prime', (a) => isPrime(term(a, 1))],
      ['The 2nd term is prime', (a) => isPrime(term(a, 2))],
      ['The first two terms are under 10 apart', (a) => term(a, 2) - term(a, 1) < 10],
      ['The 5th term is between 60 and 120', (a) => isBetween(term(a, 5), 60, 120)],
      ['The 10th term is between 150 and 170', (a) => isBetween(term(a, 10), 150, 170)]
    ]
  },
  counters: {
    draw: (g) => line(joined('<i class="counter"></i>', word('Red'), g(0)) + joined('<i class="counter is-blue"></i>', word('Blue'), g(1)), ' is-small is-worded'),
    show: ([red, blue]) => `${red} red, ${blue} blue`,
    rules: [
      ['Between 10 and 30 counters in total', ([r, b]) => r + b >= 10 && r + b <= 30],
      ['At least 5 more red than blue', ([r, b]) => r - b >= 5],
      ['P(red) is a fraction that simplifies', ([r, b]) => getHcf(r, b) > 1],
      ['Add 4 blue: P(red) is 0.6 or less', ([r, b]) => 5 * r <= 3 * (r + b + 4)],
      ['Take two: P(both red) is $\\frac{1}{2}$ or more', ([r, b]) => 2 * r * (r - 1) >= (r + b) * (r + b - 1)]
    ]
  },
  triangle: {
    anyOrder: true,
    draw: (g) => line([0, 1, 2].map((i) => joined(g(i), word('°'))).join('')),
    show: (n) => n.map((angle) => `${angle}°`).join(', '),
    check: (a) => (sum(a) === 180 ? '' : 'Those angles don’t make a triangle.'),
    rules: [
      ['All three angles are different', isDifferent],
      ['All three are multiples of 5', (a) => a.every((n) => n % 5 === 0)],
      ['Exactly two angles are odd', (a) => count(a, isOdd) === 2],
      ['Biggest is under triple the smallest', (a) => a[2] < 3 * a[0]],
      ['They make an arithmetic sequence', (a) => a[0] + a[2] === 2 * a[1]]
    ]
  },
  ratio: {
    draw: (g) => line(g(0) + word(':') + g(1)),
    show: (n) => n.join(' : '),
    rules: [
      ['Both parts are from 50 to 100', (a) => a.every((n) => n >= 50 && n <= 100)],
      ['The first part is a multiple of 9', ([a]) => a % 9 === 0],
      ['The second part is a multiple of 10', ([, b]) => b % 10 === 0],
      ['The ratio is in its simplest form', ([a, b]) => getHcf(a, b) === 1],
      ['The first part is at least 25 bigger', ([a, b]) => a - b >= 25]
    ]
  },
  dice: {
    anyOrder: true,
    draw: (g) => `<div class="dice-faces">${[0, 1, 2, 3, 4, 5].map(g).join('')}</div>`,
    show: list,
    rules: [
      ['P(even) is $\\frac{1}{2}$', (a) => count(a, isOdd) === 3],
      ['All six faces are different', isDifferent],
      ['P(prime) is $\\frac{1}{3}$', (a) => count(a, isPrime) === 2],
      ['P(square number) is $\\frac{1}{3}$', (a) => count(a, isSquare) === 2],
      ['The mean is less than 5', (a) => sum(a) < 30]
    ]
  },
  standardForm: {
    hasPoint: true,
    draw: (g) => line(g(0) + word('×') + joined(word('10'), `<sup>${g(1)}</sup>`)),
    show: ([a, power]) => `$${a} \\times 10^{${power}}$`,
    check: ([, power]) =>
      !isWhole(power) ? 'The power must be a whole number.' : power > 20 ? 'Use a power up to 20.' : '',
    rules: [
      ['It’s in correct standard form', ([a]) => a >= 1 && a < 10],
      ['It’s a multiple of 8', (a) => getStandard(a) % 8 === 0],
      ['It’s between 80,000 and 90,000', (a) => isBetween(getStandard(a), 80000, 90000)],
      ['It isn’t a multiple of 1,000', (a) => getStandard(a) % 1000 !== 0],
      ['It’s a multiple of 9', (a) => getStandard(a) % 9 === 0]
    ]
  },
  upThenDown: {
    draw: (g) => line(joined(word('Up'), g(0), word('%')) + joined(word('Down'), g(1), word('%')), ' is-small is-worded'),
    show: ([up, down]) => `Up ${up}%, down ${down}%`,
    check: (a) => (Math.max(...a) > 100 ? 'Use percentages up to 100.' : ''),
    rules: [
      ['Both are multiples of 5', (a) => a.every((n) => n % 5 === 0)],
      ['The first percentage is bigger', ([a, b]) => a > b],
      ['They add up to less than 100', (a) => sum(a) < 100],
      ['The price drops by £20 or more', ([a, b]) => 80 * (100 + a) * b >= 200000],
      ['It ends up from £79 to £81', (a) => getSalePrice(a) >= 79000 && getSalePrice(a) <= 81000]
    ]
  },
  fourNumbers: {
    anyOrder: true,
    draw: row(4),
    show: list,
    rules: [
      ['Exactly two numbers are odd', (a) => count(a, isOdd) === 2],
      ['Exactly one number is prime', (a) => count(a, isPrime) === 1],
      ['Exactly two are cube numbers', (a) => count(a, isCube) === 2],
      ['The median is less than 6', (a) => a[1] + a[2] < 12],
      ['The mean is 33', (a) => sum(a) === 132]
    ]
  },
  quadratic: {
    draw: (g) => line(joined(letter('x'), word('²')) + word('+') + joined(g(0), letter('x')) + word('+') + g(1)),
    show: ([b, c]) => `$x^2 + ${times(b)}x + ${c}$`,
    rules: [
      ['It factorises', (a) => isWhole(getSolutionGap(a))],
      ['The last box is over double the first', ([b, c]) => c > 2 * b],
      ['When $x = 2$, it’s a multiple of 3', (a) => term(a, 2) % 3 === 0],
      ['When $x = 10$, it’s less than 400', (a) => term(a, 10) < 400],
      ['Its two solutions are exactly 7 apart', (a) => getSolutionGap(a) === 7]
    ]
  },
  cylinder: {
    draw: (g) => line(joined(word('Radius'), g(0)) + joined(word('Height'), g(1)), ' is-wordy is-worded'),
    show: ([radius, height]) => `Radius ${radius} cm, height ${height} cm`,
    rules: [
      ['The height is more than the radius', ([r, h]) => h > r],
      ['The diameter is 10 cm or less', ([r]) => 2 * r <= 10],
      ['The volume is a multiple of 6π cm³', ([r, h]) => (r * r * h) % 6 === 0],
      ['The volume is over 50π cm³', ([r, h]) => r * r * h > 50],
      ['Total surface area: 50π to 70π cm²', ([r, h]) => 2 * r * (r + h) >= 50 && 2 * r * (r + h) <= 70]
    ]
  },
  twoNumbers: {
    anyOrder: true,
    draw: (g) => line(g(0) + word('and') + g(1)),
    show: (n) => n.join(' and '),
    check: ([a, b]) => (a === b ? 'Your two numbers must be different.' : ''),
    rules: [
      ['Both are between 200 and 300', (a) => a.every((n) => isBetween(n, 200, 300))],
      ['Both are multiples of 4', (a) => a.every((n) => n % 4 === 0)],
      ['Their HCF is 4', ([a, b]) => getHcf(a, b) === 4],
      ['Their difference is a square number', ([a, b]) => isSquare(b - a)],
      ['Their sum is a multiple of 9', (a) => sum(a) % 9 === 0]
    ]
  },
  primeFactors: {
    draw: (g) => line([2, 3, 5].map((n, i) => joined(word(n), `<sup>${g(i)}</sup>`)).join(word('×'))),
    show: ([a, b, c]) => `$2^{${a}} \\times 3^{${b}} \\times 5^{${c}}$`,
    check: (a) => (Math.max(...a) > 9 ? 'Use powers from 1 to 9.' : ''),
    rules: [
      ['The three powers are all different', isDifferent],
      ['It’s a multiple of 45', ([, b]) => b >= 2],
      ['It’s less than 4,000', (a) => getPowers(a) < 4000],
      ['It has more than 20 factors', ([a, b, c]) => (a + 1) * (b + 1) * (c + 1) > 20],
      ['10 × your number is a square number', (a) => isSquare(10 * getPowers(a))]
    ]
  },
  rightTriangle: {
    anyOrder: true,
    draw: (g) => line(joined(g(0), word('cm')) + word('and') + joined(g(1), word('cm')), ' is-small is-worded'),
    show: ([a, b]) => `${a} cm and ${b} cm`,
    rules: [
      ['The sides are different lengths', isDifferent],
      ['The area is 150 cm² or more', ([a, b]) => a * b >= 300],
      ['The hypotenuse is under 35 cm', ([a, b]) => a * a + b * b < 35 ** 2],
      ['The area is a multiple of 6 cm²', ([a, b]) => (a * b) % 12 === 0],
      ['The hypotenuse is a whole number', ([a, b]) => isSquare(a * a + b * b)]
    ]
  },
  cuboid: {
    anyOrder: true,
    draw: (g) => line(g(0) + word('×') + g(1) + word('×') + g(2)),
    show: (n) => `${n.join(' × ')} cm`,
    rules: [
      ['Every length is different', isDifferent],
      ['The volume is a multiple of 12 cm³', (a) => getVolume(a) % 12 === 0],
      ['The volume is over 100 cm³', (a) => getVolume(a) > 100],
      ['A 12.5 cm pencil fits inside', ([a, b, c]) => a * a + b * b + c * c >= 12.5 ** 2],
      ['The surface area is under 200 cm²', ([a, b, c]) => 2 * (a * b + b * c + a * c) < 200]
    ]
  },
  gears: {
    draw: (g) => line(joined(word('Big'), g(0)) + joined(word('Small'), g(1)), ' is-small is-worded'),
    show: ([big, small]) => `${big} and ${small} teeth`,
    rules: [
      ['The big gear has more teeth', ([a, b]) => a > b],
      ['There are 60 to 100 teeth in total', (a) => sum(a) >= 60 && sum(a) <= 100],
      ['The big gear has over 3 times as many', ([a, b]) => a > 3 * b],
      ['The ratio big : small doesn’t simplify', (a) => getHcf(...a) === 1],
      ['Take 2 off the small gear: it’s 4 : 1', ([a, b]) => a === 4 * (b - 2)]
    ]
  },
  boxPlot: {
    draw: (g) => `
      <div class="gap-plot">
        <svg viewBox="0 0 280 34" aria-hidden="true"><path d="M28 17H84M196 17H252M28 7V27M252 7V27"/><path class="is-box" d="M84 3H196V31H84ZM140 3V31"/></svg>
        ${['Lowest', 'Lower quartile', 'Median', 'Upper quartile', 'Highest'].map((name, i) => `<span>${g(i)}<b>${name}</b></span>`).join('')}
      </div>`,
    show: list,
    check: (a) => (a.some((n, i) => n < a[i - 1]) ? 'Your numbers can’t go down from left to right.' : ''),
    rules: [
      ['The range is more than 20', (a) => a[4] - a[0] > 20],
      ['At least 75% of the data is 12 or more', (a) => a[1] >= 12],
      ['The median is nearer the upper quartile', (a) => a[3] - a[2] < a[2] - a[1]],
      ['The interquartile range is 10', (a) => a[3] - a[1] === 10],
      ['The highest is 3 times the lowest', (a) => a[4] === 3 * a[0]]
    ]
  }
};

/** Turns "6,15" into numbers, in size order if any order will do, or null if boxes are empty. */
export function readChecklist(question, answer) {
  const { hasPoint, anyOrder } = LAYOUTS[question.layout];
  const parts = String(answer ?? '').split(',');
  const format = hasPoint ? /^[1-9]\d*(\.\d{1,2})?$/ : /^[1-9]\d*$/;
  if (parts.length !== question.gaps.length) return null;
  if (parts.some((part) => !format.test(part) || part.length > MAX_LENGTH)) return null;
  const numbers = parts.map(Number);
  return anyOrder ? numbers.sort((a, b) => a - b) : numbers;
}

/** Why an answer isn't allowed, or an empty string if it is. */
export const checkChecklist = (question, numbers) => LAYOUTS[question.layout].check?.(numbers) ?? '';

/** Why a full answer couldn't be marked against the rules, such as angles that don't make a triangle. */
export function getChecklistIssue(question, answer) {
  const numbers = readChecklist(question, answer);
  return numbers ? checkChecklist(question, numbers) : '';
}

/** Which of the five rules an answer matches, or null if it isn't a full answer. */
export function getRulesMet(question, answer) {
  const numbers = readChecklist(question, answer);
  if (!numbers || checkChecklist(question, numbers)) return null;
  return LAYOUTS[question.layout].rules.map(([, isMet]) => isMet(numbers));
}

/** Writes out a saved answer in full, such as "15 red, 6 blue". */
export function showChecklist(question, answer) {
  const numbers = readChecklist(question, answer);
  return numbers ? LAYOUTS[question.layout].show(numbers) : String(answer);
}

/* =========================================
   Drawing
   ========================================= */
const hasPoint = (question) => Boolean(LAYOUTS[question.layout].hasPoint);

export const getRules = (question) => LAYOUTS[question.layout].rules.map(([text]) => text);

/** The rules and boxes. They stay in view during the countdown, so there's time to read them. */
export const renderChecklist = (question, formatText) => `
  <p class="rules-goal">Match as many as you can.</p>
  <ol class="rules" id="rules">
    ${getRules(question).map((text) =>
      `<li><span class="rule-box" aria-hidden="true"></span><span>${formatText(text)}</span></li>`).join('')}
  </ol>
  <div class="gaps is-checklist" id="gaps">
    ${LAYOUTS[question.layout].draw(
      (i) => `<button type="button" class="gap" data-action="select-gap" data-index="${i}"></button>`)}
  </div>
  <div id="gaps-hint" aria-live="polite"></div>`;

export const renderChecklistPad = (question) => renderGapPad({ nextLabel: 'Next box', hasPoint: hasPoint(question) });

/** Ticks or crosses one rule. */
export function markRule(index, isMet) {
  const item = document.getElementById('rules')?.children[index];
  if (!item || item.matches('.is-met, .is-missed')) return;
  item.classList.add(isMet ? 'is-met' : 'is-missed');
  item.firstElementChild.textContent = isMet ? '✓' : '✗';
  item.insertAdjacentHTML('beforeend', `<span class="visually-hidden">${isMet ? 'Matched' : 'Not matched'}</span>`);
}
