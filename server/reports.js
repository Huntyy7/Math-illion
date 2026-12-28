/** Bug reports. They are emailed to the owner and never saved in the database. */

import { countAttempt, getSecret } from './accounts.js';
import { ApiError } from './http.js';
import { getUkTime } from './rounds.js';

const FROM = { email: 'reports@obsurd.co.uk', name: 'Obsurd bug reports' };
export const OWNER_EMAIL = 'obsurd.support@gmail.com';
const MAX_LENGTHS = { problem: 1000, where: 100, device: 100 };

/** Tidies text from a report. Control characters are removed, but new lines are kept. */
function readText(body, name) {
  const value = body[name] ?? '';
  if (typeof value !== 'string' || value.length > MAX_LENGTHS[name]) {
    throw new ApiError(400, 'bad_request');
  }
  return value.replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, '').trim();
}

/** Nothing here says who sent the report, and the IP address is only used to limit how many. */
export async function sendReport(ctx) {
  const { db, body, now, network, email } = ctx;
  const problem = readText(body, 'problem');
  const where = readText(body, 'where');
  const device = readText(body, 'device');
  const { lastDay = null } = body;
  if (!problem) throw new ApiError(400, 'empty_report');
  if (lastDay !== null && !(Number.isInteger(lastDay) && lastDay > 0 && lastDay < 10000)) {
    throw new ApiError(400, 'bad_request');
  }
  if (!email) throw new ApiError(503, 'report_not_sent');

  const secret = await getSecret(db);
  await countAttempt(ctx, secret, 'reportsByNetwork', network);
  await countAttempt(ctx, secret, 'reports', 'all');

  const { date, minutes } = getUkTime(new Date(now));
  const time = [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
  try {
    await email.send({
      from: FROM,
      to: OWNER_EMAIL,
      subject: `Obsurd bug report, ${date} ${time}`,
      text: [
        `What went wrong:\n${problem}`,
        `Which question or page: ${where || 'Not given'}`,
        `Device: ${device || 'Not given'}`,
        `Last day played: ${lastDay ?? 'None'}`,
        'You can’t reply to this. If it includes personal details, delete it once you’ve noted the bug. If it suggests someone may be at risk, keep it and tell your safeguarding lead straight away, or call 999 if they’re in immediate danger.'
      ].join('\n\n')
    });
  } catch (error) {
    // Only the error is logged, never what the player wrote
    console.error('Report email failed', error?.code ?? error?.message);
    throw new ApiError(503, 'report_not_sent');
  }
  return { ok: true };
}
