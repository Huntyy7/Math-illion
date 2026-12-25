# Math-illion
GCSE maths game based on Krillion

## Restarting the game for launch
1. In `data/config.json`, add 1 to `season`. This clears everyone's saved scores, streaks and discoveries, but keeps usernames.
2. In GitHub Actions, run **Auto-Schedule Daily Questions** with `reset_apply` and the new start date.

Do both together, so old scores don't appear against the new Day 1.

## Privacy
- `privacy.html` is the public privacy notice. Update it, and its date, before collecting any new data or using a new outside service.
- KaTeX 0.16.11 (the maths display code) is kept in `lib/katex`, so players' browsers contact only the site's own host. A test fails if a page loads anything from another site.

## Server
Cloudflare deploys the server from this repository when `main` changes, using `wrangler.jsonc` and `server/`. For now `server/index.js` is only a temporary password hashing test. The game doesn't use it yet.
