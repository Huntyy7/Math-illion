/**
 * Database layout. The server brings the database up to date itself, so there are no
 * commands to run. Never edit a step that is live: add a new one to the end instead.
 *
 * No real names, emails or IP addresses are stored. `login_attempts` keeps scrambled
 * usernames and IP addresses to slow down password guessing, and is cleared every night.
 * Deleting a player deletes everything linked to them.
 */

export const MIGRATIONS = [
  [
    `CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      device_salt TEXT NOT NULL,
      server_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      recovery_hash TEXT,
      show_on_leaderboard INTEGER NOT NULL DEFAULT 0 CHECK (show_on_leaderboard IN (0, 1)),
      best_streak_floor INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER NOT NULL
    ) STRICT`,
    // Accounts unused for 24 months are deleted
    `CREATE INDEX IF NOT EXISTS players_last_login ON players (last_login_at)`,

    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    ) STRICT`,
    `CREATE INDEX IF NOT EXISTS sessions_player ON sessions (player_id)`,
    `CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at)`,

    // server_scored is 0 for days copied in from guest play, which never count for the leaderboard
    `CREATE TABLE IF NOT EXISTS day_results (
      player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
      season INTEGER NOT NULL,
      day INTEGER NOT NULL,
      first_score INTEGER NOT NULL,
      best_score INTEGER NOT NULL,
      hit_mathillion INTEGER NOT NULL CHECK (hit_mathillion IN (0, 1)),
      on_time INTEGER NOT NULL CHECK (on_time IN (0, 1)),
      server_scored INTEGER NOT NULL CHECK (server_scored IN (0, 1)),
      details TEXT NOT NULL,
      finished_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (player_id, season, day)
    ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX IF NOT EXISTS day_results_leaderboard
      ON day_results (season, day, first_score DESC) WHERE server_scored = 1 AND on_time = 1`,

    `CREATE TABLE IF NOT EXISTS found_answers (
      player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
      season INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      rarity TEXT NOT NULL,
      answer TEXT NOT NULL,
      PRIMARY KEY (player_id, season, question_id, answer)
    ) STRICT, WITHOUT ROWID`,

    `CREATE TABLE IF NOT EXISTS login_attempts (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      resets_at INTEGER NOT NULL
    ) STRICT, WITHOUT ROWID`
  ],
  [
    // A random key only the server knows, made once by the database itself
    `CREATE TABLE server_secret (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      value TEXT NOT NULL
    ) STRICT`,
    `INSERT INTO server_secret (id, value) VALUES (1, lower(hex(randomblob(32))))`,
    // Whether the player ticked "Stay signed in"
    `ALTER TABLE sessions ADD COLUMN stay_signed_in INTEGER NOT NULL DEFAULT 0`
  ],
  [
    // A recovery code finds the account by itself, in case the username is forgotten too
    `CREATE UNIQUE INDEX players_recovery ON players (recovery_hash)`
  ],
  [
    // Leaderboard scores. board_first is empty if the first try doesn't count, and
    // board_tries is how many tries it took to reach board_best.
    'ALTER TABLE day_results ADD COLUMN board_first INTEGER',
    'ALTER TABLE day_results ADD COLUMN board_best INTEGER',
    'ALTER TABLE day_results ADD COLUMN board_tries INTEGER',
    'ALTER TABLE day_results ADD COLUMN board_runs INTEGER NOT NULL DEFAULT 0',
    `UPDATE day_results SET board_first = first_score, board_best = best_score,
       board_tries = MAX(1, details ->> 'completedRuns'),
       board_runs = MAX(1, details ->> 'completedRuns') WHERE server_scored = 1`,
    'DROP INDEX day_results_leaderboard',
    `CREATE INDEX day_results_first ON day_results (season, day, board_first DESC)
      WHERE board_first IS NOT NULL`,
    `CREATE INDEX day_results_best ON day_results (season, day, board_best DESC, board_tries)
      WHERE board_best IS NOT NULL`,

    // Running totals, so showing a week doesn't mean adding up everyone's games each time
    `CREATE TABLE week_totals (
      player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
      season INTEGER NOT NULL,
      week TEXT NOT NULL,
      total INTEGER NOT NULL,
      games INTEGER NOT NULL,
      PRIMARY KEY (player_id, season, week)
    ) STRICT, WITHOUT ROWID`,
    'CREATE INDEX week_totals_board ON week_totals (season, week, total DESC)'
  ],
  [
    // The best rarity the server has marked an answer as: 1 for Common up to 5 for Obsurd.
    // 0 means it was copied in from guest play, so it can't count for the leaderboard.
    'ALTER TABLE found_answers ADD COLUMN checked_rank INTEGER NOT NULL DEFAULT 0',
    `CREATE TABLE discovery_totals (
      player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
      season INTEGER NOT NULL,
      total INTEGER NOT NULL,
      obsurd INTEGER NOT NULL,
      PRIMARY KEY (player_id, season)
    ) STRICT, WITHOUT ROWID`,
    'CREATE INDEX discovery_totals_board ON discovery_totals (season, total DESC, obsurd DESC)'
  ],
  [
    // Anonymous totals from everyone, for improving the questions. Never linked to a player
    `CREATE TABLE question_totals (
      season INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      is_first INTEGER NOT NULL CHECK (is_first IN (0, 1)),
      played INTEGER NOT NULL,
      common INTEGER NOT NULL,
      uncommon INTEGER NOT NULL,
      rare INTEGER NOT NULL,
      epic INTEGER NOT NULL,
      mathillion INTEGER NOT NULL,
      miss INTEGER NOT NULL,
      skipped INTEGER NOT NULL,
      timed_out INTEGER NOT NULL,
      seconds INTEGER NOT NULL,
      timed INTEGER NOT NULL,
      PRIMARY KEY (season, question_id, is_first)
    ) STRICT, WITHOUT ROWID`,
    `CREATE TABLE date_totals (
      season INTEGER NOT NULL,
      date TEXT NOT NULL,
      games INTEGER NOT NULL,
      first_games INTEGER NOT NULL,
      first_score INTEGER NOT NULL,
      new_players INTEGER NOT NULL,
      PRIMARY KEY (season, date)
    ) STRICT, WITHOUT ROWID`
  ],
  [
    // `gain` is how many points replays have added to best games. All the first scores plus all
    // the gains is all the best scores, so they can be averaged without knowing who got them
    'ALTER TABLE question_totals ADD COLUMN gain INTEGER NOT NULL DEFAULT 0',
    `CREATE TABLE day_totals (
      season INTEGER NOT NULL,
      day INTEGER NOT NULL,
      first_games INTEGER NOT NULL,
      first_score INTEGER NOT NULL,
      replays INTEGER NOT NULL,
      replayers INTEGER NOT NULL,
      gain INTEGER NOT NULL,
      PRIMARY KEY (season, day)
    ) STRICT, WITHOUT ROWID`
  ]
];

/** Applies any steps the database hasn't had yet, and returns its version. */
export async function updateSchema(db, migrations = MIGRATIONS) {
  await db.prepare('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)').run();
  const row = await db.prepare('SELECT MAX(version) AS version FROM schema_version').first();
  let version = row?.version ?? 0;

  for (; version < migrations.length; version++) {
    try {
      // A batch is all or nothing. If two requests race, the version's key stops the second.
      await db.batch([
        db.prepare('INSERT INTO schema_version (version) VALUES (?)').bind(version + 1),
        ...migrations[version].map((sql) => db.prepare(sql))
      ]);
    } catch (error) {
      const applied = await db
        .prepare('SELECT 1 AS found FROM schema_version WHERE version = ?')
        .bind(version + 1)
        .first();
      if (!applied) throw error;
    }
  }
  return version;
}
