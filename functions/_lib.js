export const LIMIT = 50;
export const PINNED = "https://x.com/PuffinRH/status/2125941536311431471";
export const FOLLOW = "https://x.com/PuffinRH";
// Public Supabase project values (publishable key is safe in browsers).
// Env vars SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY override these.
export const SUPABASE_URL_DEFAULT = "https://tximkbhhilsumonkkpti.supabase.co";
export const SUPABASE_PUBLISHABLE_DEFAULT =
  "sb_publishable_sQ3w3d3VO9y2BynKgEc1Dg_-L7qMPqH";
export const MAX_ATTEMPTS_PER_IP_HOUR = 6;
export const MAX_SUCCESS_PER_IP_ROUND = 2;
export const MIN_FORM_MS = 3000;

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

export function cleanHandle(v) {
  if (typeof v !== "string") return null;
  const h = v.trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "").split(/[/?#]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(h) ? h : null;
}

export function cleanWallet(v) {
  if (typeof v !== "string") return null;
  const w = v.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(w)) return null;
  if (/^0x0{40}$/i.test(w)) return null;
  return w;
}

export function validateEntry(body) {
  const errors = {};
  const x = cleanHandle(body?.xUsername);
  const friend = cleanHandle(body?.friendUsername);
  const wallet = cleanWallet(body?.wallet);
  if (!x) errors.xUsername = "Enter a valid X username.";
  if (!friend) errors.friendUsername = "Enter the friend you tagged.";
  if (x && friend && x.toLowerCase() === friend.toLowerCase())
    errors.friendUsername = "Tag a friend, not yourself.";
  if (!wallet) errors.wallet = "Enter a valid Robinhood EVM wallet (0x + 40 hex characters).";
  if (body?.followed !== true) errors.followed = "Follow @PuffinRH first.";
  if (body?.reposted !== true) errors.reposted = "Repost the pinned post first.";
  if (body?.tagged !== true) errors.tagged = "Tag your friend in the pinned post first.";
  if (body?.website) errors.form = "Submission rejected."; // honeypot
  if (typeof body?.elapsedMs === "number" && body.elapsedMs < MIN_FORM_MS)
    errors.form = "That was too fast. Take a second and try again.";
  return { ok: Object.keys(errors).length === 0, errors, value: { x, friend, wallet } };
}

// ---------- rounds ----------
export async function getCurrentRound(db) {
  const open = await db
    .prepare("SELECT * FROM rounds WHERE status = 'open' ORDER BY id DESC LIMIT 1")
    .first();
  if (open) return open;
  return db.prepare("SELECT * FROM rounds ORDER BY id DESC LIMIT 1").first();
}

export async function countEntries(db, roundId) {
  const row = roundId
    ? await db.prepare("SELECT COUNT(*) AS n FROM entries WHERE round_id = ?1").bind(roundId).first()
    : await db.prepare("SELECT COUNT(*) AS n FROM entries").first();
  return Number(row?.n || 0);
}

export const INSERT_SQL = `INSERT INTO entries
  (round_id, x_username, x_lower, friend_username, wallet, wallet_lower,
   auth_user_id, auth_provider, auth_handle, ip_hash, created_at)
SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11
WHERE (SELECT COUNT(*) FROM entries WHERE round_id = ?1) <
      (SELECT cap FROM rounds WHERE id = ?1 AND status = 'open')`;

export async function insertEntry(db, e) {
  try {
    const res = await db.prepare(INSERT_SQL)
      .bind(
        e.roundId, e.x, e.x.toLowerCase(), e.friend, e.wallet, e.wallet.toLowerCase(),
        e.authUserId || null, e.authProvider || null, e.authHandle || null,
        e.ipHash || null, new Date().toISOString()
      )
      .run();
    const changes = res?.meta?.changes ?? res?.changes ?? 0;
    if (!changes) return { ok: false, code: "full", error: "This round is full. All 50 spots are taken." };
    return { ok: true };
  } catch (err) {
    const msg = String(err?.message || err);
    if (/UNIQUE|unique|constraint/i.test(msg)) {
      if (/auth_user/i.test(msg)) return { ok: false, code: "duplicate_auth", error: "That signed in account already entered this round." };
      if (/wallet/i.test(msg)) return { ok: false, code: "duplicate_wallet", error: "That wallet is already on the list for this round." };
      if (/x_lower|x_username/i.test(msg)) return { ok: false, code: "duplicate_x", error: "That X username is already on the list for this round." };
      return { ok: false, code: "duplicate", error: "That account, X username or wallet already entered this round." };
    }
    throw err;
  }
}

// ---------- IP limits ----------
export function clientIp(request) {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return null;
}

export async function hashIp(ip, salt) {
  if (!ip) return null;
  const data = new TextEncoder().encode(ip + "|" + (salt || "puffins-whitelist"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function countRecentAttempts(db, ipHash, now = Date.now()) {
  if (!ipHash) return 0;
  const since = new Date(now - 60 * 60 * 1000).toISOString();
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip_hash = ?1 AND created_at >= ?2")
    .bind(ipHash, since).first();
  return Number(row?.n || 0);
}

export async function recordAttempt(db, ipHash, roundId, success) {
  if (!ipHash) return;
  await db.prepare("INSERT INTO attempts (ip_hash, round_id, success, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(ipHash, roundId || null, success ? 1 : 0, new Date().toISOString()).run();
}

export async function countIpSuccess(db, ipHash, roundId) {
  if (!ipHash) return 0;
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM entries WHERE ip_hash = ?1 AND round_id = ?2")
    .bind(ipHash, roundId).first();
  return Number(row?.n || 0);
}

// ---------- Turnstile ----------
export async function verifyTurnstile(token, secret, ip, fetchFn = fetch) {
  if (!secret) return { ok: false, code: "not_configured", error: "Verification is not configured yet." };
  if (!token || typeof token !== "string")
    return { ok: false, code: "missing", error: "Complete the human check and try again." };
  const form = new URLSearchParams({ secret: String(secret).trim(), response: token });
  // No remoteip: optional, and mobile/in-app browsers often submit from
  // a different IP than the challenge was solved on, causing rejects.
  let data;
  try {
    const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    data = await r.json();
  } catch {
    return { ok: false, code: "verify_failed", error: "Human check could not be verified. Try again." };
  }
  if (!data?.success) {
    const codes = Array.isArray(data?.["error-codes"])
      ? data["error-codes"].join(",") : "";
    return { ok: false, code: "rejected",
      error: "Human check failed. Wait for the check to finish, then try again." +
        (codes ? " (" + codes + ")" : "") };
  }
  return { ok: true };
}

// ---------- Supabase auth (X / Gmail sign in) ----------
export function parseAuthUser(user) {
  if (!user?.id) return null;
  const meta = user.user_metadata || {};
  const appMeta = user.app_metadata || {};
  let provider = appMeta.provider || (Array.isArray(appMeta.providers) ? appMeta.providers[0] : null) || "email";
  if (provider === "twitter") provider = "x";
  const identityData = Array.isArray(user.identities)
    ? user.identities.map(i => i.identity_data || {})
    : [];
  const handleCandidates = [
    meta.user_name, meta.preferred_username, meta.username,
    ...identityData.flatMap(d => [d.user_name, d.preferred_username, d.username]),
  ];
  let authHandle = null;
  for (const c of handleCandidates) {
    const h = cleanHandle(typeof c === "string" ? c : "");
    if (h) { authHandle = h; break; }
  }
  return { authUserId: user.id, authProvider: provider, authHandle };
}

export async function verifySupabaseToken(token, env, fetchFn = fetch) {
  if (!token) return { ok: false, code: "no_auth", error: "Sign in with X or Gmail first." };
  const base = (env.SUPABASE_URL || SUPABASE_URL_DEFAULT).replace(/\/$/, "");
  const key = env.SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_DEFAULT;
  let r;
  try {
    r = await fetchFn(base + "/auth/v1/user", {
      headers: { apikey: key, authorization: "Bearer " + token },
    });
  } catch {
    return { ok: false, code: "auth_unreachable", error: "Sign in check failed. Try again." };
  }
  if (!r.ok) return { ok: false, code: "bad_auth", error: "Your sign in expired. Sign in again." };
  const user = await r.json().catch(() => null);
  const parsed = parseAuthUser(user);
  if (!parsed) return { ok: false, code: "bad_auth", error: "Your sign in expired. Sign in again." };
  return { ok: true, ...parsed };
}

// ---------- admin ----------
function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a), bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export function requireAdmin(request, env) {
  if (!env.ADMIN_SECRET) return json({ error: "Admin is not configured yet." }, 503);
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token || !timingSafeEqual(token, env.ADMIN_SECRET))
    return json({ error: "Unauthorized." }, 401);
  return null;
}

export function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
