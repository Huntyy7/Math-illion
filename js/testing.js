/**
 * The public test before launch. At launch, change this to false at the same time as
 * SIGN_UPS_OPEN in wrangler.jsonc. It clears both yellow notes and opens the account messages.
 */
export const IS_PUBLIC_TESTING = true;

export const HOME_TEST_NOTE = IS_PUBLIC_TESTING
  ? `<p class="test-note"><strong>Public testing:</strong> scores save on this device and will be wiped at launch. Accounts aren’t open yet. Spotted a problem? <button type="button" data-open="report">Report a bug</button></p>`
  : '';

export const LEADERBOARD_TEST_NOTE = IS_PUBLIC_TESTING
  ? `<p class="test-note"><strong>Leaderboards open at launch.</strong> Any scores here are from testing.</p>`
  : '';
