# Puffins Whitelist (50 spots)

Clean whitelist form for the Puffins upcoming mint on Robinhood Chain.
Design uses both supplied Puffin subjects (street + scholar) and the Puffins logo.

## Rules enforced server-side (Cloudflare Pages Functions + D1)
- Hard limit **50 entries**: atomic `INSERT ... SELECT ... WHERE count < 50`, 51st gets "Whitelist is full".
- Steps: follow @PuffinRH, repost pinned post
  https://x.com/PuffinRH/status/2125941536311431471, tag a friend in it
  (checkbox attestation with direct links; X follow/repost cannot be verified
  without paid X API, so verify winners manually before mint).
- Fields: X username, tagged friend username (cannot be yourself),
  Robinhood EVM wallet (`0x` + 40 hex, zero address rejected).
- Duplicate X username or wallet blocked case-insensitively (unique indexes).
- Spots-left counter + progress bar from `GET /api/status`; form closes at 50.
- Entries are never public. Admin list/export require `ADMIN_SECRET`.

## Routes
- `/` form · `/admin.html` owner page (enter secret in the tab only)
- `GET /api/status` · `POST /api/entries`
- `GET /api/admin/entries` (Bearer secret) · `DELETE /api/admin/entries?id=N`
- `GET /api/admin/export` CSV · `GET /api/admin/export?format=wallets` wallets only

## Deploy (Git or Wrangler only — dashboard zip upload does NOT compile functions/)
1. Push this folder to a GitHub repo (e.g. `Fnkmasterflx/puffins-whitelist`).
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git →
   repo, production branch `main`, build command empty, output directory `/`.
   Project name `puffins-whitelist` → https://puffins-whitelist.pages.dev
3. Create D1 database `puffins-whitelist` (Storage & databases → D1 → Create),
   open its Console and run `schema.sql`.
4. Pages project → Settings → Bindings → Add → D1 database:
   variable name `DB`, database `puffins-whitelist`. Redeploy.
5. Pages project → Settings → Variables and Secrets → Add secret
   `ADMIN_SECRET` = a long password **the owner types in the dashboard
   himself** (never in chat). Redeploy.
6. Verify: `GET /api/status` → `{"limit":50,"count":0,"spotsLeft":50,...}`.
   Submit one test entry on the form, check it at `/admin.html` with the
   secret, export CSV, then Delete the test entry so count returns to 0.

Wrangler alternative:
```
npx wrangler d1 create puffins-whitelist   # paste id into wrangler.toml, uncomment [[d1_databases]]
npx wrangler d1 execute puffins-whitelist --remote --file=schema.sql
npx wrangler pages deploy . --project-name=puffins-whitelist
npx wrangler pages secret put ADMIN_SECRET
```

## Tests
`node --test tests/whitelist.test.mjs` — validation, duplicates, 50 cap/51st
rejected, run against real SQLite with the production schema + insert SQL.
