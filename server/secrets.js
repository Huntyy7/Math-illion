/**
 * Password, login and recovery code protection.
 *
 * The player's device does the slow part: 600,000 rounds of PBKDF2 on the password, which
 * never leaves the device. It sends the result, the "auth key". The server hashes that
 * again, so a stolen copy of the database can't be used to log in.
 */

const SERVER_ROUNDS = 25000;
const encoder = new TextEncoder();

// No 0, O, 1, I, L or U, so codes are easy to copy down
const RECOVERY_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_LENGTH = 20;

const toHex = (buffer) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

export const randomHex = (bytes) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

export const sha256 = async (text) =>
  toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

export async function hmac(secret, text) {
  const key = await crypto.subtle.importKey(
    'raw', fromHex(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

export async function hashAuthKey(authKey, salt) {
  const key = await crypto.subtle.importKey('raw', fromHex(authKey), 'PBKDF2', false, ['deriveBits']);
  return toHex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: SERVER_ROUNDS }, key, 256
    )
  );
}

/** Takes the same time wherever the first difference is. */
export function isSame(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

/** About 98 bits of randomness, so a plain hash is enough to store it safely. */
export function createRecoveryCode() {
  let code = '';
  while (code.length < RECOVERY_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Skipping the top of the range keeps every letter equally likely
    if (byte < 240) code += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
  }
  return code.match(/.{5}/g).join('-');
}

export const hashRecoveryCode = (code) =>
  sha256(String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
