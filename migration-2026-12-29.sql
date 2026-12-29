-- Live D1 migration 2026-12-29: rounds (50 cap each), sign-in identity, IP limits.
-- Safe with existing entries: they are copied into Round 1.
CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  cap INTEGER NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  closed_at TEXT
);
INSERT INTO rounds (name, cap, status, created_at)
SELECT 'Round 1', 50, 'open', strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM rounds);

CREATE TABLE IF NOT EXISTS entries_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL REFERENCES rounds(id),
  x_username TEXT NOT NULL,
  x_lower TEXT NOT NULL,
  friend_username TEXT NOT NULL,
  wallet TEXT NOT NULL,
  wallet_lower TEXT NOT NULL,
  auth_user_id TEXT,
  auth_provider TEXT,
  auth_handle TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (round_id, x_lower),
  UNIQUE (round_id, wallet_lower),
  UNIQUE (round_id, auth_user_id)
);
INSERT OR IGNORE INTO entries_new
  (id, round_id, x_username, x_lower, friend_username, wallet, wallet_lower, created_at)
SELECT id, (SELECT MIN(id) FROM rounds), x_username, x_lower, friend_username,
       wallet, wallet_lower, created_at FROM entries;
DROP TABLE entries;
ALTER TABLE entries_new RENAME TO entries;

CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  round_id INTEGER,
  success INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_ip_time ON attempts (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS entries_ip_round ON entries (ip_hash, round_id);
