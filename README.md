# Math-illion
GCSE maths game based on Krillion

## Restarting the game for launch
1. In `data/config.json`, add 1 to `season`. This clears everyone's saved scores, streaks and discoveries, but keeps usernames.
2. In GitHub Actions, run **Auto-Schedule Daily Questions** with `reset_apply` and the new start date.

Do both together, so old scores don't appear against the new Day 1.
