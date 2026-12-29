CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  x_username TEXT NOT NULL,
  x_lower TEXT NOT NULL UNIQUE,
  friend_username TEXT NOT NULL,
  wallet TEXT NOT NULL,
  wallet_lower TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
