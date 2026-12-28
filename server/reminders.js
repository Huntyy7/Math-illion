/** Emails the owner when the schedule is running out of new questions. */

import { OWNER_EMAIL } from './reports.js';

const FROM = { email: 'reports@obsurd.co.uk', name: 'Obsurd reminders' };
/**
 * The scheduler mixes in up to 3 repeated questions a day on purpose. More than that means
 * it has run out of new ones.
 */
const MAX_REPEATS = 3;
const MONDAY = 1;

/** Days after today with too many questions that players have already had. */
export function findRepetitiveDays(days, today) {
  const used = new Set();
  const found = [];
  for (const { date, questions } of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const repeats = questions.filter((id) => used.has(id)).length;
    if (date > today && repeats > MAX_REPEATS) found.push({ date, repeats });
    questions.forEach((id) => used.add(id));
  }
  return found;
}

/** How many questions of each type have never been in the schedule, fewest first. */
export function countUnused(days, questions) {
  const used = new Set(days.flatMap((day) => day.questions));
  const counts = new Map();
  for (const { id, typeLabel, retired } of questions) {
    if (retired) continue;
    counts.set(typeLabel, (counts.get(typeLabel) ?? 0) + (used.has(id) ? 0 : 1));
  }
  return [...counts].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
}

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Checks once a week, so it reminds without nagging, and stops once there are enough. */
export async function sendQuestionReminder({ days, questions, email, now }) {
  const today = new Date(now);
  if (!email || today.getUTCDay() !== MONDAY) return;
  const found = findRepetitiveDays(days, today.toISOString().slice(0, 10));
  if (!found.length) return;

  const needed = found.reduce((sum, { repeats }) => sum + repeats - MAX_REPEATS, 0);
  const unused = countUnused(days, questions);
  try {
    await email.send({
      from: FROM,
      to: OWNER_EMAIL,
      subject: 'Obsurd is running out of new questions',
      text: [
        `From ${formatDate(found[0].date)}, some days will have ${MAX_REPEATS + 1} or more questions that players have already had.`,
        `Days affected so far:\n${found.map(({ date, repeats }) => `${formatDate(date)}: ${repeats} of 5 repeated`).join('\n')}`,
        `To fix these days, add at least ${needed} new question${needed === 1 ? '' : 's'}, using a mix of types.`,
        unused.some(([, count]) => count)
          ? `New questions left that aren’t in the schedule yet:\n${unused.map(([type, count]) => `${type}: ${count}`).join('\n')}`
          : 'Every question is already in the schedule, so there are no new ones left of any type.',
        'You’ll get this every Monday until there are enough new questions. The next 3 days are always locked, so new questions can only go in after that.'
      ].join('\n\n')
    });
  } catch (error) {
    console.error('Reminder email failed', error?.code ?? error?.message);
  }
}
