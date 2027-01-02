/**
 * js/fillGaps.js
 * Fill the Gaps: drawing each question, showing an answer, and saying what's wrong with one.
 * scoring.js uses this too, so it runs on the server and must not import anything from the page.
 *
 * An answer is its numbers in order, joined by commas, such as "48,25". `anyOrder` is how many
 * gaps at the start can be swapped round. The bank lists every right answer.
 */

const MAX_DIGITS = 4;

const money = (n) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const count = (n) => n.toLocaleString('en-GB');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const getHcf = (a, b) => (b ? getHcf(b, a % b) : a);

const line = (html, isSmall = false) => `<div class="gap-line${isSmall ? ' is-small' : ''}">${html}</div>`;
const word = (text) => `<b>${text}</b>`;
const X = '<i class="gap-x">x</i>';

/** A picture with gaps on top. `spots` are the middles of the gaps, on a 320 by 232 grid. */
const shape = (svg, spots, g) => `
  <div class="gap-shape">
    <svg viewBox="0 0 320 232" aria-hidden="true">${svg}</svg>
    ${spots.map(([x, y], i) => `<span style="left:${x / 3.2}%;top:${y / 2.32}%">${g(i)}</span>`).join('')}
  </div>
  <p class="gap-scale">Not drawn accurately</p>`;

/**
 * For each layout: `draw` places the gaps, `show` writes out an answer, and `explain` says why
 * an answer is wrong. An explanation must never give away a formula or a method.
 */
const LAYOUTS = {
  percent: {
    draw: (g, { target }) => line(g(0) + word('%') + word('of') + g(1) + word(`= ${target}`)),
    show: ([p, n]) => `${p}% of ${count(n)}`,
    explain: ([p, n], { target }) => `${p}% of ${count(n)} is ${count((p * n) / 100)}, not ${target}.`
  },
  cuboid: {
    draw: (g, { target }) => shape(
      '<path d="M66 78H206V182H66Z"/><path class="is-light" d="M66 78L118 36H258L206 78Z"/>' +
      `<path class="is-dark" d="M206 78L258 36V140L206 182Z"/><text x="136" y="137">${target} cm³</text>`,
      [[136, 206], [34, 130], [262, 176]], g),
    show: (n) => n.join(' × '),
    explain: ([a, b, c], { target }) => `That box’s volume is ${count(a * b * c)} cm³, not ${target}\u00a0cm³.`
  },
  fractions: {
    draw: (g) => {
      const part = (i) => `<span class="gap-frac"><b>1</b><i></i>${g(i)}</span>`;
      return line(part(0) + word('+') + part(1) + word('=') + part(2));
    },
    show: ([a, b, c]) => `1/${a} + 1/${b} = 1/${c}`,
    explain: ([a, b, c]) => `1/${a} + 1/${b} isn’t 1/${c}.`
  },
  trapezium: {
    draw: (g, { target }) => shape(
      '<path d="M106 48H214L274 178H46Z"/><path class="is-dashed" d="M126 48V178M126 164H140V178"/>' +
      `<text x="194" y="120">${target} cm²</text>`,
      [[160, 26], [160, 202], [126, 112]], g),
    show: ([a, b, h]) => `Parallel sides ${a} and ${b}, height ${h}`,
    explain: ([a, b, h], { target }) =>
      a === b
        ? 'The top and bottom must be different lengths.'
        : `That trapezium’s area is ${count(((a + b) * h) / 2)} cm², not ${target}\u00a0cm².`
  },
  mean: {
    draw: (g, { given }) => line(word(`${given} ,`) + g(0) + word(',') + g(1) + word(',') + g(2), true),
    show: (n, { given }) => [given, ...n].join(', '),
    explain: (n, { given, target }) =>
      Math.min(...n) < given
        ? `${given} must be the smallest number.`
        : `The mean of ${[given, ...n].join(', ')} is ${count((given + n[0] + n[1] + n[2]) / 4)}, not ${target}.`
  },
  bracket: {
    draw: (g) => line(g(0) + word('(') + `<span class="gap-term">${g(1)}${X}</span>` + word('+') + g(2) + word(')'), true),
    show: ([a, b, c]) => `$${a}(${b === 1 ? '' : b}x + ${c})$`,
    explain: ([a, b, c], { given, target }) =>
      a === 1
        ? 'The number outside the bracket must be more than 1.'
        : `When $x = ${given}$, that’s worth ${count(a * (b * given + c))}, not ${target}.`
  },
  recurring: {
    draw: (g) => line(
      `<span class="gap-frac is-wide">${g(0)}<i></i>${g(1)}</span>` + word('= 0.') + `<span class="gap-dot">${g(2)}</span>`),
    show: ([a, b, c]) => `$\\frac{${a}}{${b}} = 0.\\dot{${c}}$`,
    explain: ([a, b, c]) => {
      if (a >= b) return 'The numerator must be smaller than the denominator.';
      return c > 9 ? 'The last gap must be one digit.' : `${a}/${b} isn’t 0.${String(c).repeat(3)}…`;
    }
  },
  ratio: {
    draw: (g) => line(g(0) + word(':') + g(1)),
    show: (n) => n.join(' : '),
    explain: ([a, b], { target }) =>
      getHcf(a, b) > 1
        ? `${a} : ${b} can be simplified.`
        : `In the ratio ${a} : ${b}, ${money(target)} splits into ${money((target * a) / (a + b))} and ${money((target * b) / (a + b))}.`
  },
  lcm: {
    draw: (g) => line(g(0) + word('and') + g(1)),
    show: (n) => n.join(' and '),
    explain: ([a, b], { target }) =>
      `The lowest common multiple of ${a} and ${b} is ${count((a * b) / getHcf(a, b))}, not ${target}.`
  },
  isosceles: {
    draw: (g) => shape(
      '<path d="M36 186L160 30L284 186Z"/><path class="is-tick" d="M91 103L105 115M215 115L229 103"/>',
      [[160, 86], [92, 160], [228, 160]], g),
    show: (n) => n.map((angle) => `${angle}°`).join(', '),
    explain: ([a, b, c]) => {
      if (a + b + c !== 180) return 'Those three angles don’t make a triangle.';
      if (b !== c) return 'Those angles don’t match the marked sides.';
      return a === b ? 'That one is equilateral.' : 'Every angle must be a multiple of 3.';
    }
  },
  outcomes: {
    draw: (g) => `
      <div class="gap-rows">
        <p>You flip ${g(0)} coins</p><p>and roll ${g(1)} dice.</p><p>Outcomes: ${g(2)}</p>
      </div>`,
    show: ([coins, dice, n]) => `${plural(coins, 'coin')} and ${dice} dice: ${count(n)}`,
    explain: ([coins, dice, n]) => {
      const total = 2 ** coins * 6 ** dice;
      return total > 10000
        ? 'That makes more than 10,000 outcomes.'
        : `${plural(coins, 'coin')} and ${dice} dice have ${count(total)} outcomes, not ${count(n)}.`;
    }
  },
  roots: {
    draw: (g) => line(word('√') + g(0) + word('× √') + g(1) + word('=') + g(2), true),
    show: ([a, b, c]) => `√${a} × √${b} = ${c}`,
    explain: ([a, b, c]) =>
      a === b ? 'The first two numbers must be different.' : `√${a} × √${b} isn’t ${c}.`
  },
  sale: {
    draw: (g) => line(word('£') + g(0) + word('with') + g(1) + word('% off')),
    show: ([price, off]) => `${money(price)} with ${off}% off`,
    explain: ([price, off], { target }) =>
      off >= 100
        ? 'The discount must be less than 100%.'
        : `${money(price)} with ${off}% off is ${money((price * (100 - off)) / 100)}, not ${money(target)}.`
  },
  sequence: {
    draw: (g, { target }) => line(g(0) + word(',') + g(1) + word(',') + g(2) + word(`, ${target}`), true),
    show: (n, { target }) => [...n, target].join(', '),
    explain: ([a, b, c], { target }) =>
      a + b !== c
        ? `${a} + ${b} is ${a + b}, so the third term can’t be ${c}.`
        : `${b} + ${c} is ${b + c}, not ${target}.`
  },
  powers: {
    draw: (g) => line(g(0) + '<sup>3</sup>' + word('+') + g(1) + word('=') + g(2) + '<sup>2</sup>', true),
    show: ([a, b, c]) => `${a}³ + ${b} = ${c}²`,
    explain: ([a, b, c]) => `${a}³ + ${b} isn’t equal to ${c}².`
  },
  journey: {
    draw: (g) => `
      <div class="gap-rows">
        <p>${g(0)} hours ${g(1)} min</p><p>at ${g(2)} km/h</p>
      </div>`,
    show: ([hours, minutes, speed]) => `${hours} h ${minutes} min at ${speed} km/h`,
    explain: ([hours, minutes, speed], { target }) =>
      minutes > 59
        ? 'Use 1 to 59 minutes.'
        : `In that time at ${speed} km/h, the train travels ${count(Math.round((hours * 60 + minutes) * speed / 6) / 10)} km, not ${target}\u00a0km.`
  },
  goals: {
    draw: (g) => `
      <div class="gap-table">
        <b>Goals</b>${[0, 1, 2, 3, 4].map((n) => `<b>${n}</b>`).join('')}
        <b>Matches</b>${[0, 1, 2, 3, 4].map(g).join('')}
      </div>`,
    show: (n) => n.join(', '),
    explain: (n, { target }) => {
      const matches = n.reduce((a, b) => a + b, 0);
      const goals = n.reduce((total, x, i) => total + x * i, 0);
      return matches !== 15
        ? `That’s ${count(matches)} matches, not 15.`
        : `That’s a mean of ${count(Math.round((goals / matches) * 100) / 100)} goals, not ${target}.`;
    }
  }
};

/** Turns "25,48" into numbers, with any that can be swapped put in order, or null if gaps are empty. */
export function readGaps(question, answer) {
  const parts = String(answer ?? '').split(',');
  if (parts.length !== question.gaps.length) return null;
  if (parts.some((part) => !/^[1-9]\d*$/.test(part) || part.length > MAX_DIGITS)) return null;
  const numbers = parts.map(Number);
  const swappable = numbers.splice(0, question.anyOrder ?? 0).sort((a, b) => a - b);
  return [...swappable, ...numbers];
}

export function explainGaps(question, numbers) {
  if (question.max && Math.max(...numbers) > question.max) {
    return `Use whole numbers up to ${question.max}.`;
  }
  return LAYOUTS[question.layout].explain(numbers, question);
}

/** Writes out a saved answer in full, such as "48% of 25". */
export function showGaps(question, answer) {
  const numbers = readGaps(question, answer);
  return numbers ? LAYOUTS[question.layout].show(numbers, question) : String(answer);
}

/* =========================================
   Drawing and Typing
   ========================================= */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'delete', '0', 'next'];

/** The keypad and submit button. Checklist uses this too. */
export function renderGapPad({ nextLabel = 'Next gap', hasPoint = false } = {}) {
  const labels = { delete: 'Delete', next: nextLabel, '.': '. (point)' };
  const keys = hasPoint ? [...KEYS, '.'] : KEYS;
  return `
  <div class="gap-pad" id="gap-pad">
    <div class="gap-keys">
      ${keys.map((key) =>
        `<button type="button" class="key-btn${labels[key] ? ' key-fn' : ''}" data-action="gap-key" data-key="${key}">${labels[key] ?? key}</button>`).join('')}
    </div>
    <button class="btn btn-primary" type="button" id="submit-btn" data-action="submit-answer" disabled>Lock in answer</button>
  </div>`;
}

export const renderGaps = (question) => `
  <div class="gaps" id="gaps">
    ${LAYOUTS[question.layout].draw(
      (i) => `<button type="button" class="gap" data-action="select-gap" data-index="${i}"></button>`, question)}
  </div>
  <div id="gaps-hint" aria-live="polite"></div>
  ${renderGapPad()}`;

export const createGaps = (question) => ({ values: (question.gaps ?? []).map(() => ''), selected: 0 });

export const isGapsFull = ({ values }) => values.every((value) => value && !value.endsWith('.'));

/** Applies a key to the selected gap. `gaps` is changed in place. */
export function pressGapKey(gaps, key) {
  const { values, selected } = gaps;
  if (key === 'delete') values[selected] = values[selected].slice(0, -1);
  else if (key === 'next') gaps.selected = (selected + 1) % values.length;
  else if (key === '.') {
    if (values[selected] && !values[selected].includes('.')) values[selected] += key;
  } else if (values[selected].length < MAX_DIGITS && (key !== '0' || values[selected])) values[selected] += key;
}

export function updateGaps(question, gaps, isLocked = false) {
  document.querySelectorAll('#gaps .gap').forEach((button) => {
    const i = Number(button.dataset.index);
    button.textContent = gaps.values[i];
    button.disabled = isLocked;
    button.classList.toggle('is-selected', i === gaps.selected && !isLocked);
    button.setAttribute('aria-label', `${question.gaps[i]}: ${gaps.values[i] || 'empty'}`);
  });
  document.querySelectorAll('#gap-pad .key-btn').forEach((button) => {
    button.disabled = isLocked;
  });
  document.getElementById('submit-btn').disabled = isLocked || !isGapsFull(gaps);
}
