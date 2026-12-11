-- Cloudflare D1 schema for AutoStrike Flight daily game plays
CREATE TABLE IF NOT EXISTS flight_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date_key TEXT NOT NULL,
  puzzle_number INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  altitude INTEGER NOT NULL,
  total_points INTEGER NOT NULL,
  dialed_count INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 1,
  rounds_json TEXT NOT NULL,
  country TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(date_key, player_id)
);

CREATE INDEX IF NOT EXISTS idx_flight_games_date_altitude
  ON flight_games(date_key, altitude DESC);
CREATE INDEX IF NOT EXISTS idx_flight_games_created_at
  ON flight_games(created_at DESC);
