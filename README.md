# Obsurd
A daily GCSE maths game where rarer answers score more.

## Restarting the game for launch
1. In `data/config.json`, add 1 to `season`. This clears everyone's saved scores, streaks and discoveries, but keeps usernames.
2. In GitHub Actions, run **Auto-Schedule Daily Questions** with `reset_apply` and the new start date.

3. In the same pull request as step 1, set `IS_PUBLIC_TESTING` in `js/testing.js` to `false` and `SIGN_UPS_OPEN` in `wrangler.jsonc` to `yes`. This clears the yellow testing notes and opens accounts. A test fails if the two don't match. Also remove the testing sentence from `privacy.html`.

Do them together, so old scores don't appear against the new Day 1.

## Changing the code
After changing `index.html` or anything in `js/` or `css/`, run `npm run build-id`. It saves a fingerprint of the code in `js/build.js` and `data/config.json`; a test fails if it's missed. If a player's browser has old code when they open the game, the two don't match, so `js/updateCode.js` fetches the new code and reloads.

## Privacy
- `privacy.html` is the public privacy notice. Update it, and its date, before collecting any new data or using a new outside service.
- KaTeX 0.16.11 (the maths display code) is kept in `lib/katex`, so players' browsers contact only the site's own host. A test fails if a page loads anything from another site.

## Logo
The homepage logo is drawn in `index.html` so its cards can move (`js/logo.js`). `img/logo.svg` is the still copy for `privacy.html`; change both together. `img/icon.svg` and the two PNGs are the browser tab and phone home screen icons.

## Server
Cloudflare deploys the server from this repository when `main` changes, using `wrangler.jsonc` and `server/`. In the game, `js/account.js` handles accounts and `js/accountView.js` draws their screens.
- `server/rounds.js` scores rounds with the game's own `js/scoring.js`, from answers rather than points.
- `server/accounts.js` handles sign up, log in, recovery codes, data download and account deletion. Passwords never reach the server. Sign-ups stay closed until `SIGN_UPS_OPEN` in `wrangler.jsonc` is `yes`. Until then, only someone with the private test code can sign up. It's a secret called `TEST_CODE` in Cloudflare, to delete at launch.
- Test Mode only shows for one account. Its username is a secret called `TESTER` in Cloudflare, so change that too if the username changes. It must be a secret, as deploying replaces plain text variables.
- `server/progress.js` saves rounds to accounts and merges in guest stats, using the day rules in `js/stats.js`.
- `server/leaderboard.js` ranks accounts that have joined the leaderboard. `js/leaderboardView.js` draws the page.
- `server/totals.js` adds up anonymous results, sent by `js/totals.js`. Only the `TESTER` account can see them, on the Player Totals page (`js/totalsView.js`), and that account's own games aren't counted.
- `server/schema.js` is the database layout. The server applies new steps itself, so add steps to the end and never edit live ones.
- `server/questions.js` lists the question banks. A new bank file must be added there as well as in `data/config.json`; a test fails if it's missed.
- Opening the server's address shows whether the database and scoring are working.

## Copyright
© 2026 Obsurd. All rights reserved. See `LICENSE` for what is and isn’t allowed.
