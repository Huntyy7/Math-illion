/**
 * Math-illion Backup Codes
 * Turns this device's stats into a text code, and checks codes before they are restored.
 *
 * MTH1- = gzipped JSON (gzip also detects damaged codes), MTH0- = plain JSON for older browsers.
 * Login details are never included.
 */

import { normalizeImportedStats } from './stats.js';

const MAX_CODE_LENGTH = 2_000_000;
const MAX_JSON_LENGTH = 10_000_000;

const DAMAGED = 'That code is incomplete or damaged. Copy the whole code and try again.';

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function gunzip(bytes) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    text += decoder.decode(value, { stream: true });
    if (text.length > MAX_JSON_LENGTH) throw new Error('Too large');
  }
}

export async function createBackupCode(stats) {
  const { version, season, playerId, playerName, bestStreakFloor, days, foundAnswers } = stats;
  const json = JSON.stringify({
    version,
    season,
    playerId,
    playerName,
    bestStreakFloor,
    days,
    foundAnswers,
    savedAt: new Date().toISOString()
  });
  const bytes = new TextEncoder().encode(json);

  if (typeof CompressionStream !== 'function') return `MTH0-${toBase64Url(bytes)}`;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return `MTH1-${toBase64Url(new Uint8Array(await new Response(stream).arrayBuffer()))}`;
}

/** Returns { stats, savedAt }, or throws an Error whose message can be shown to the player. */
export async function readBackupCode(input, season) {
  const code = String(input ?? '').replace(/\s+/g, '');
  if (!code) throw new Error('Paste a backup code first.');

  const match = code.length <= MAX_CODE_LENGTH && code.match(/^MTH(\d+)-([\w-]+)$/i);
  if (!match) throw new Error('That isn’t a Math-illion backup code. They start with “MTH”.');
  if (Number(match[1]) > 1) {
    throw new Error('That code is from a newer version of Math-illion. Refresh the page and try again.');
  }
  if (match[1] === '1' && typeof DecompressionStream !== 'function') {
    throw new Error('This browser is too old to read that code. Update it or try another browser.');
  }

  let raw;
  try {
    const bytes = fromBase64Url(match[2]);
    raw = JSON.parse(match[1] === '1' ? await gunzip(bytes) : new TextDecoder().decode(bytes));
  } catch {
    throw new Error(DAMAGED);
  }

  const stats = normalizeImportedStats(raw);
  if (!stats) throw new Error(DAMAGED);
  if (stats.season !== season) {
    throw new Error('That backup is from before the game was restarted, so it can’t be restored.');
  }
  const savedAt = Number.isFinite(Date.parse(raw.savedAt))
    ? new Date(raw.savedAt).toISOString()
    : null;
  return { stats, savedAt };
}
