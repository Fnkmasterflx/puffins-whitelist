import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  validateEntry, insertEntry, countEntries, getCurrentRound, LIMIT,
  parseAuthUser, verifyTurnstile, verifySupabaseToken,
  countRecentAttempts, recordAttempt, countIpSuccess, hashIp,
} from "../functions/_lib.js";

// D1-shaped adapter over real SQLite, so the exact INSERT_SQL + schema run.
function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  return {
    sqlite,
    prepare(sql) {
      return {
        _args: [],
        bind(...args) { this._args = args; return this; },
        async run() {
          const info = sqlite.prepare(sql).run(...this._args);
          return { meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
        },
        async first() { return sqlite.prepare(sql).get(...this._args); },
        async all() { return { results: sqlite.prepare(sql).all(...this._args) }; },
      };
    },
  };
}
const wallet = i => "0x" + i.toString(16).padStart(40, "0");
const good = { xUsername: "@Deity", friendUsername: "@friend_1", wallet: wallet(1), followed: true, reposted: true, tagged: true, elapsedMs: 9000 };
const entry = (i, roundId = 1) => ({
  x: "user" + i, friend: "friend" + i, wallet: wallet(i), roundId,
  authUserId: "auth-" + roundId + "-" + i, authProvider: "google", authHandle: null, ipHash: "ip" + i,
});

test("validation accepts good entry, rejects bad wallet/handle/self-tag/unchecked/honeypot/too fast", () => {
  assert.equal(validateEntry(good).ok, true);
  assert.equal(validateEntry({ ...good, wallet: "0x123" }).ok, false);
  assert.equal(validateEntry({ ...good, wallet: wallet(0) }).ok, false);
  assert.equal(validateEntry({ ...good, xUsername: "bad handle!" }).ok, false);
  assert.equal(validateEntry({ ...good, friendUsername: "@deity" }).ok, false);
  assert.equal(validateEntry({ ...good, reposted: false }).ok, false);
  assert.equal(validateEntry({ ...good, website: "spam" }).ok, false);
  assert.equal(validateEntry({ ...good, elapsedMs: 400 }).ok, false);
});

test("duplicate X, wallet and signed in account blocked per round", async () => {
  const db = makeDb();
  assert.equal((await insertEntry(db, entry(1))).ok, true);
  assert.equal((await insertEntry(db, { ...entry(2), x: "USER1" })).code, "duplicate_x");
  assert.equal((await insertEntry(db, { ...entry(3), wallet: wallet(1).toUpperCase().replace("0X", "0x") })).code, "duplicate_wallet");
  assert.equal((await insertEntry(db, { ...entry(4), authUserId: "auth-1-1" })).code, "duplicate_auth");
  assert.equal(await countEntries(db, 1), 1);
});

test("hard limit 50 in round 1, 51st rejected, round 2 opens fresh 50", async () => {
  const db = makeDb();
  for (let i = 1; i <= LIMIT; i++) {
    assert.equal((await insertEntry(db, entry(i))).ok, true, "entry " + i);
  }
  const over = await insertEntry(db, entry(51));
  assert.equal(over.ok, false);
  assert.equal(over.code, "full");
  assert.equal(await countEntries(db, 1), 50);

  // close round 1, open round 2 like the admin endpoint does
  db.sqlite.exec("UPDATE rounds SET status='closed' WHERE status='open'");
  db.sqlite.exec("INSERT INTO rounds (name, cap, status, created_at) VALUES ('Round 2', 50, 'open', '2026-12-29T00:00:00Z')");
  const round = await getCurrentRound(db);
  assert.equal(round.name, "Round 2");
  // same X handle and wallet may enter the new round
  assert.equal((await insertEntry(db, { ...entry(1, 2), authUserId: "auth-1-1" })).ok, true);
  assert.equal(await countEntries(db, 2), 1);
  assert.equal(await countEntries(db, 1), 50);
});

test("closed round rejects inserts", async () => {
  const db = makeDb();
  db.sqlite.exec("UPDATE rounds SET status='closed'");
  const r = await insertEntry(db, entry(1));
  assert.equal(r.ok, false);
  assert.equal(r.code, "full");
});

test("auth parsing: X handle, Gmail provider, token verification", async () => {
  const xUser = parseAuthUser({
    id: "u1", app_metadata: { provider: "x" },
    user_metadata: { user_name: "oxd_duo" }, identities: [],
  });
  assert.deepEqual(xUser, { authUserId: "u1", authProvider: "x", authHandle: "oxd_duo" });
  const gUser = parseAuthUser({
    id: "u2", app_metadata: { provider: "google" }, user_metadata: {}, identities: [],
  });
  assert.equal(gUser.authProvider, "google");
  assert.equal(gUser.authHandle, null);
  assert.equal(parseAuthUser(null), null);

  const okFetch = async () => ({ ok: true, json: async () => ({ id: "u3", app_metadata: { provider: "google" } }) });
  assert.equal((await verifySupabaseToken("tok", {}, okFetch)).ok, true);
  const badFetch = async () => ({ ok: false, json: async () => ({}) });
  assert.equal((await verifySupabaseToken("tok", {}, badFetch)).ok, false);
  assert.equal((await verifySupabaseToken("", {}, okFetch)).code, "no_auth");
});

test("turnstile verification fails closed", async () => {
  assert.equal((await verifyTurnstile("tok", null, null)).code, "not_configured");
  assert.equal((await verifyTurnstile("", "secret", null)).code, "missing");
  const okFetch = async () => ({ json: async () => ({ success: true }) });
  assert.equal((await verifyTurnstile("tok", "secret", "1.2.3.4", okFetch)).ok, true);
  const badFetch = async () => ({ json: async () => ({ success: false }) });
  assert.equal((await verifyTurnstile("tok", "secret", null, badFetch)).code, "rejected");
});

test("IP attempt and success counting", async () => {
  const db = makeDb();
  const ipHash = await hashIp("203.0.113.7", "salt");
  assert.equal(ipHash.length, 64);
  assert.notEqual(ipHash, await hashIp("203.0.113.8", "salt"));
  for (let i = 0; i < 6; i++) await recordAttempt(db, ipHash, 1, false);
  assert.equal(await countRecentAttempts(db, ipHash), 6);
  assert.equal(await countRecentAttempts(db, "other"), 0);
  await insertEntry(db, { ...entry(1), ipHash });
  await insertEntry(db, { ...entry(2), ipHash });
  assert.equal(await countIpSuccess(db, ipHash, 1), 2);
  assert.equal(await countIpSuccess(db, ipHash, 2), 0);
});
