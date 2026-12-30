/**
 * js/howToPlay.js
 * The How to Play page, and the preview of a day's question types. To add a question type, add an entry to GUIDES: its name and time
 * limit come from the question banks, and the menu starts new rows by itself.
 */
import { escapeHtml, getPlayLabel, renderPageHeader } from './renderers.js';

const INK = '#111116';
const LINE = '#a1a1aa';
const RED = '#dc143c';
const PINK = '#fbe0e6';
const GREY = '#e8e8ed';

const box = (x, y, w, h, isPicked = false, r = 4) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${isPicked ? PINK : '#fff'}" stroke="${isPicked ? RED : LINE}" stroke-width="1.5"/>`;
const text = (x, y, value, size = 12, fill = INK) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${value}</text>`;

// `brief` is the short version shown before a day's first game. Pictures are 64 × 48. Examples are made up, so they don't give away real answers.
export const GUIDES = {
  category_recall: {
    brief: 'Name something that fits the category.',
    how: 'Type anything that fits the category.',
    question: 'Name a type of triangle',
    answer: 'Scalene',
    picture:
      box(4, 8, 56, 32) +
      `<path d="M14 33l7-14 7 14z" fill="${PINK}" stroke="${RED}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<path d="M35 20h18M35 27h13M35 34h16" stroke="${LINE}" stroke-width="2.4" stroke-linecap="round"/>`
  },
  number_gen: {
    brief: 'Give a number that follows the rule.',
    how: 'Type any number that follows the rule.',
    question: 'Write a multiple of 4',
    answer: '84',
    picture: [4, 8, 12]
      .map((n, i) => box(3 + i * 20, 14, 18, 20, i === 2) + text(12 + i * 20, 28.5, n, 12, i === 2 ? RED : INK))
      .join('')
  },
  letter_constraint: {
    brief: 'Give an answer that follows the letter rule.',
    how: 'Type an answer that follows the letter rule.',
    question: 'Name a shape that contains the letter Q',
    answer: 'Square',
    picture:
      box(4, 12, 56, 24) + text(17, 29, 'A', 14, '#71717a') + box(25, 14.5, 14, 19, true, 3) +
      text(32, 29, 'B', 14, RED) + text(47, 29, 'C', 14, '#71717a')
  },
  letter_rack: {
    brief: 'Spell a maths word from the letters.',
    how: 'Spell a maths word using only the letters shown. You can use a letter more than once.',
    question: 'A, E, G, L, N, S',
    answer: 'Angles',
    picture: [...'AEGLNS']
      .map((letter, i) => {
        const x = 6 + (i % 3) * 18;
        const y = 5 + Math.floor(i / 3) * 20;
        return box(x, y, 16, 17, i % 2 === 0, 3) + text(x + 8, y + 12.7, letter, 11.5);
      })
      .join('')
  },
  number_rack: {
    brief: 'Use the numbers to make the target.',
    how: 'Make the target. Use each number once at most, and operations as often as you like. Use all five operations for 100 points.',
    question: 'Make 10 from 2, 3, 4, 5',
    answer: '2 × 3 + 4',
    picture:
      `<rect x="17" y="2" width="30" height="16" rx="4" fill="${RED}"/>` + text(32, 14.3, '10', 12, '#fff') +
      ['2', '×', '3', '+', '4']
        .map((value, i) => box(2 + i * 12.2, 26, 11, 16, i % 2 === 1, 2.5) + text(7.5 + i * 12.2, 38, value, 10.5))
        .join('')
  },
  counterexample: {
    brief: 'Give one example that proves it wrong.',
    how: 'You’re given a statement that isn’t always true. Give one example that proves it wrong.',
    question: '“Every even number is bigger than 3”',
    answer: '2',
    picture:
      box(3, 5, 42, 26, false, 6) +
      `<path d="M12 31v8l9-8" fill="#fff" stroke="${LINE}" stroke-width="1.5" stroke-linejoin="round"/>` +
      text(24, 22, 'Every…', 10) +
      `<circle cx="49" cy="33" r="11" fill="${RED}"/><path d="M45 29l8 8m0-8l-8 8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`
  },
  grid_hunt: {
    brief: 'Find one tile that’s correct.',
    how: 'Tap one tile that’s correct, then lock it in. Watch out, as some tiles are wrong.',
    question: 'Tap a tile equal to 10',
    answer: '5 + 5',
    picture: ['8+1', '5+5', '4²', '3×4']
      .map((value, i) => {
        const x = 3 + (i % 2) * 30;
        const y = 4 + Math.floor(i / 2) * 21;
        return box(x, y, 28, 19, i === 1) + text(x + 14, y + 13.6, value, 10.5, i === 1 ? RED : INK);
      })
      .join('')
  },
  visual_grid_hunt: {
    brief: 'Find one picture that’s correct.',
    how: 'The same as Grid Hunt, but with pictures. Tap one that’s correct, then lock it in.',
    question: 'Tap a shape with four sides',
    answer: 'The parallelogram',
    picture:
      box(3, 4, 28, 19) + box(33, 4, 28, 19, true) + box(3, 25, 28, 19) + box(33, 25, 28, 19) +
      `<g fill="${GREY}" stroke="#52525b" stroke-width="1.4"><path d="M17 8l7 11H10z"/><circle cx="17" cy="34.5" r="6"/><path d="M47 28.5l6 4.4-2.3 7h-7.4L41 32.9z"/></g>` +
      `<path d="M42 18l4-9h11l-5 9z" fill="${RED}"/>`
  },
  clean_sweep: {
    brief: 'Find the correct tiles. One mistake scores 0.',
    how: [
      'Six of the 12 tiles are correct. Tap as many as you dare, then lock them in.',
      'The more you find, the more points you get, but <strong>one wrong tile scores 0</strong>. If time runs out, the tiles you’ve tapped are locked in.'
    ],
    question: 'Tap the even numbers',
    answer: '2, 6 and 8 (Uncommon)',
    picture: [2, 5, 8, 9, 6, 4]
      .map((n, i) => {
        const x = 3 + (i % 3) * 20;
        const y = 4 + Math.floor(i / 3) * 21;
        const isPicked = i % 2 === 0;
        return box(x, y, 18, 19, isPicked) + text(x + 9, y + 13.6, n, 11, isPicked ? RED : INK);
      })
      .join('')
  },
  fill_gaps: {
    brief: 'Fill in the gaps to make it true.',
    how: 'Tap a gap and type a number. Fill every gap to make it true. There are lots of right answers.',
    question: '□ × □ = 20',
    answer: '4 × 5 = 20',
    picture:
      box(2, 15, 14, 18, true, 3) + text(9, 28, '4', 11, RED) + text(20.5, 28, '×', 10) + box(25, 15, 14, 18, false, 3) +
      text(51, 28, '= 20', 9.5)
  },
  checklist: {
    brief: 'Match as many of the five rules as you can.',
    how: [
      'Read the five rules, then give one answer that matches as many as you can. You don’t need them all to score well.',
      'One or two matches is Common, three is Uncommon, four is Rare and all five is Epic. One answer that matches all five is Obsurd.'
    ],
    question: 'Even, over 10, a square number, a multiple of 3, under 20',
    answer: '18 (Rare, as it isn’t a square number)',
    picture: [true, true, false]
      .map((isMet, i) =>
        box(8, 4 + i * 14.5, 11, 11, isMet, 2.5) +
        (isMet ? `<path d="M10.6 ${9.8 + i * 14.5}l2.2 2.3 4-4.6" fill="none" stroke="${RED}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
        `<path d="M26 ${9.5 + i * 14.5}h${[30, 24, 28][i]}" stroke="${LINE}" stroke-width="2.4" stroke-linecap="round"/>`)
      .join('')
  },
  venn: {
    brief: 'Find an answer that fits the shaded part.',
    how: 'Give an answer that fits the shaded part of the circles.',
    question: 'Multiple of 5 and even number',
    answer: '30',
    picture:
      '<g fill="#fff" stroke="#71717a" stroke-width="1.7"><circle cx="24" cy="24" r="17"/><circle cx="40" cy="24" r="17"/></g>' +
      `<path d="M32 9a17 17 0 0 1 0 30a17 17 0 0 1 0-30z" fill="${PINK}" stroke="${RED}" stroke-width="1.8"/>` +
      text(32, 28, '30', 12, RED)
  },
  dynamic_eval: {
    brief: 'Build a calculation or equation that works.',
    how: [
      'Build a calculation, expression or equation that works. Harder maths scores more.',
      '<strong>One harder idea is Rare.</strong> Put one inside another, or use <var class="math-var">x</var> in two different ones, for Epic. For 36, 30 + 3! is Rare but (3!)<sup>2</sup> is Epic.',
      'For 100 points, tap <strong>Try the Obsurd Challenge</strong> under the question. It’s different for every question, and it changes each time you replay a day. You can ignore it if you like.',
      '<strong>In the challenge, everything it asks for must change your answer.</strong> If it says to include sin, then adding sin(0) or sin(180) doesn’t count, because they’re both 0. Nor does sin(20) − sin(20), because it cancels out. Multiplying by a trig value that makes 1 does count, unless its angle is 0.'
    ],
    question: 'Write a calculation that makes 10',
    answer: '√100',
    picture: box(3, 12, 58, 24) + text(32, 29, '√100 = 10', 10.5)
  }
};

const renderPicture = ({ picture }) =>
  `<svg class="guide-pic" viewBox="0 0 64 48" aria-hidden="true" text-anchor="middle">${picture}</svg>`;

/** The question types in the banks that have a guide, in the order guides are listed. */
function getTypes(questions) {
  return Object.keys(GUIDES).flatMap((type) => {
    const matches = questions.filter((question) => question.type === type);
    if (!matches.length) return [];
    const times = matches.map(({ timeLimit }) => timeLimit);
    const [min, max] = [Math.min(...times), Math.max(...times)];
    return [{ type, name: matches[0].typeLabel, time: min === max ? `${min}s` : `${min}–${max}s` }];
  });
}

const renderGuideText = ({ how, question, answer }) => `
  ${[how].flat().map((line) => `<p>${line}</p>`).join('')}
  <p class="guide-example">${question}<strong>${answer}</strong></p>`;

export function renderGuide(questions, type) {
  const { name, time } = getTypes(questions).find((entry) => entry.type === type);
  const guide = GUIDES[type];
  return `
    <h3>${escapeHtml(name)} <small>${time}</small></h3>
    ${renderPicture(guide)}
    ${renderGuideText(guide)}`;
}

/** The types of question coming up, in order. It never shows the questions themselves. */
export function renderDayPreview({ dayEntry, questions, isToday }) {
  const rows = questions
    .map(({ type, typeLabel, timeLimit }) => `
      <li>
        <details class="preview-row" name="preview">
          <summary>
            ${renderPicture(GUIDES[type])}
            <span class="preview-text">
              <strong>${escapeHtml(typeLabel)} <small>${timeLimit}s</small></strong>
              <span class="preview-brief">${GUIDES[type].brief}</span>
            </span>
            <span class="day-accordion-chevron" aria-hidden="true">▼</span>
          </summary>
          <div class="preview-more">${renderGuideText(GUIDES[type])}</div>
        </details>
      </li>`)
    .join('');

  return `
    <section class="card preview-card">
      ${isToday ? `<span class="q-type-tag">Day ${dayEntry.day}</span>` : ''}
      <h2>${isToday ? 'Today' : `Day ${dayEntry.day}`}’s Question Types</h2>
      <p class="muted">Tap one to see how it works.</p>
      <ol>${rows}</ol>
    </section>
    <div class="preview-play">
      <button type="button" class="btn btn-primary" data-action="start-day" data-day="${dayEntry.day}">
        ${getPlayLabel(null, isToday ? 'Today’s Game' : `Day ${dayEntry.day}`)}
      </button>
    </div>`;
}

export function renderHowToPlay(questions, rarityMeta) {
  const types = getTypes(questions);
  const tiles = ['common', 'uncommon', 'rare', 'epic', 'mathillion']
    .map((key) => `<li class="is-${key}"><strong>${rarityMeta[key].points}</strong>${key === 'mathillion' ? 'Obsurd' : escapeHtml(rarityMeta[key].label)}</li>`)
    .join('');

  return `
    <div class="stats-page">
      ${renderPageHeader('How to Play')}
      <section class="stats-card guide-card">
        <p>Answer <strong class="is-crimson">5 questions</strong> a day. The <strong class="is-epic">more obscure</strong> your answer, the more points you get.</p>
        <ul class="discovery-tiers">${tiles}</ul>
        <p>The <strong class="is-mathillion">Absolutely Obsurd</strong> answer is <span class="no-break">hand-picked</span>. It’s not always the most obscure answer, but it usually comes with an interesting fact!</p>
        <p>Once your answer’s in, you can’t change it. A wrong answer or a skip scores 0. Running out of time usually does too.</p>
      </section>
      <section class="stats-card guide-card">
        <div class="guide-menu" role="group" aria-label="Question types">
          ${types
            .map(({ type, name }, i) =>
              `<button type="button" data-action="show-guide" data-type="${type}" aria-pressed="${i === 0}">${renderPicture(GUIDES[type])}<span>${escapeHtml(name)}</span></button>`)
            .join('')}
        </div>
        <div id="guide-detail" class="guide-detail" aria-live="polite">${renderGuide(questions, types[0].type)}</div>
      </section>
      <section class="stats-card guide-card">
        <h3>Add Obsurd to your home screen</h3>
        <p><strong>iPhone or iPad:</strong> in Safari, tap Share, then Add to Home Screen.</p>
        <p><strong>Android:</strong> in Chrome, tap the three dots, then Add to Home screen.</p>
        <p>Your stats might not show there at first. If you have an account, log in to see the ones saved to it. If not, they’re still in your usual browser.</p>
      </section>
    </div>`;
}
