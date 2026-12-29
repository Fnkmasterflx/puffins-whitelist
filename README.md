# Puffins Whitelist (50 spots per round)

Clean whitelist form for the Puffins upcoming mint on Robinhood Chain.
Design uses both supplied Puffin subjects (street + scholar) and the Puffins logo.
Live: https://puffins-whitelist.pages.dev/

## Bot filtering, server-side (Cloudflare Pages Functions + D1)
- **Sign in required**: X or Gmail via the existing Puffins Island Supabase
  project (Google + X providers). The access token is verified server-side
  against Supabase. One entry per signed in account per round. Signed in
  with X, the claimed handle must match the signed in X handle.
- **Turnstile** human check on submit, verified server-side with
  `TURNSTILE_SECRET`. Fails closed if not configured.
- **IP limits**: max 6 submission attempts per IP per hour, max 2 successful
  entries per IP per round. IPs are stored only as salted SHA-256 hashes.
- **Honeypot** hidden field, minimum 3 second fill time, duplicate X handle,
  wallet and account blocked per round (unique indexes).
- **Final manual check**: follow @PuffinRH, repost the pinned post
  https://x.com/PuffinRH/status/2125941536311431471 and tag a friend are
  checkbox attestations with direct links. X follow/repost cannot be
  verified without paid X API, so verify winners manually before mint and
  delete fakes in admin to reopen spots.
- Fields: X username, tagged friend username (cannot be yourself),
  Robinhood EVM wallet (`0x` + 40 hex, zero address rejected).

## Rounds
Each round caps at **50 entries** (atomic insert, 51st rejected as full).
Admin page can close the current round and open the next 50 spot round,
export CSV or wallets only per round, and delete entries. The same person
may enter again in a later round.

## Routes
- `/` form · `/admin.html` owner page (enter secret in the tab only)
- `GET /api/status` · `GET /api/config` (public keys only) · `POST /api/entries`
- `GET /api/admin/rounds` · `POST /api/admin/rounds` create/close
- `GET /api/admin/entries?round=N` · `DELETE /api/admin/entries?id=N`
- `GET /api/admin/export?round=N` CSV · `?format=wallets&round=N` wallets only

## Configuration (Cloudflare Pages > Settings > Variables and secrets)
- Secret `ADMIN_SECRET`: owner admin password, never in chat or Git.
- Secret `TURNSTILE_SECRET`: Turnstile widget secret for
  puffins-whitelist.pages.dev.
- Variable `TURNSTILE_SITE_KEY`: Turnstile site key (public).
- Variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`: public Supabase
  project values (defaults in code match the Puffins Island project).
- Supabase Auth redirect URLs must include
  `https://puffins-whitelist.pages.dev/` and
  `https://puffins-whitelist.pages.dev/**` (keep the Puffins Island URLs).
- D1 binding `DB` to database `puffins-whitelist` (in wrangler.toml).
  Fresh install: run `schema.sql`. Existing database: run
  `migration-2026-12-29.sql` once.

Deploy through Git (Fnkmasterflx/puffins-whitelist, branch main) or Wrangler.
Dashboard zip upload does NOT compile functions/.

## Tests
`node --test tests/whitelist.test.mjs` — validation, duplicates, 50 cap per
round, second round, auth parsing, Turnstile and IP limits, run against
real SQLite with the production schema + insert SQL.
