export const LIMIT = 50;
export const PINNED = "https://x.com/PuffinRH/status/2125941536311431471";
export const FOLLOW = "https://x.com/PuffinRH";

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
  return { ok: Object.keys(errors).length === 0, errors, value: { x, friend, wallet } };
}

export const INSERT_SQL = `INSERT INTO entries (x_username, x_lower, friend_username, wallet, wallet_lower, created_at)
SELECT ?1, ?2, ?3, ?4, ?5, ?6
WHERE (SELECT COUNT(*) FROM entries) < ${LIMIT}`;

export async function insertEntry(db, { x, friend, wallet }) {
  try {
    const res = await db.prepare(INSERT_SQL)
      .bind(x, x.toLowerCase(), friend, wallet, wallet.toLowerCase(), new Date().toISOString())
      .run();
    const changes = res?.meta?.changes ?? res?.changes ?? 0;
    if (!changes) return { ok: false, code: "full", error: "Whitelist is full. All 50 spots are taken." };
    return { ok: true };
  } catch (e) {
    const msg = String(e?.message || e);
    if (/UNIQUE|unique|constraint/i.test(msg)) {
      if (/wallet/i.test(msg)) return { ok: false, code: "duplicate_wallet", error: "That wallet is already on the list." };
      if (/x_lower|x_username/i.test(msg)) return { ok: false, code: "duplicate_x", error: "That X username is already on the list." };
      return { ok: false, code: "duplicate", error: "That X username or wallet is already on the list." };
    }
    throw e;
  }
}

export async function countEntries(db) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM entries").first();
  return Number(row?.n || 0);
}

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
