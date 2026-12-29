import {
  json, validateEntry, insertEntry, countEntries, getCurrentRound,
  clientIp, hashIp, countRecentAttempts, recordAttempt, countIpSuccess,
  verifyTurnstile, verifySupabaseToken,
  MAX_ATTEMPTS_PER_IP_HOUR, MAX_SUCCESS_PER_IP_ROUND,
} from "../_lib.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Whitelist is not open yet." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid submission." }, 400); }

  const round = await getCurrentRound(env.DB);
  if (!round || round.status !== "open")
    return json({ error: "This round is closed. Watch @PuffinRH for the next round.", code: "closed" }, 409);

  const ip = clientIp(request);
  const ipHash = await hashIp(ip, env.ADMIN_SECRET);

  // IP attempt throttle (few attempts per IP per hour)
  if (ipHash && (await countRecentAttempts(env.DB, ipHash)) >= MAX_ATTEMPTS_PER_IP_HOUR)
    return json({ error: "Too many attempts from this connection. Try again in an hour.", code: "ip_limit" }, 429);
  await recordAttempt(env.DB, ipHash, round.id, false);

  // Form validation + honeypot + minimum fill time
  const v = validateEntry(body);
  if (!v.ok) return json({ error: "Check the form and try again.", errors: v.errors }, 400);

  // Must be signed in with X or Gmail; token verified server-side
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const auth = await verifySupabaseToken(token, env);
  if (!auth.ok) return json({ error: auth.error, code: auth.code }, 401);

  // Signed in with X: the claimed handle must be the signed in handle
  if (auth.authProvider === "x" && auth.authHandle &&
      auth.authHandle.toLowerCase() !== v.value.x.toLowerCase())
    return json({
      error: "Your X username must match the X account you signed in with (@" + auth.authHandle + ").",
      code: "handle_mismatch",
    }, 400);

  // Max successful entries per IP in this round
  if (ipHash && (await countIpSuccess(env.DB, ipHash, round.id)) >= MAX_SUCCESS_PER_IP_ROUND)
    return json({ error: "This connection already claimed its spots in this round.", code: "ip_success_limit" }, 429);

  // Turnstile human check, verified server-side
  const human = await verifyTurnstile(body?.turnstileToken, env.TURNSTILE_SECRET, ip);
  if (!human.ok) return json({ error: human.error, code: human.code }, human.code === "not_configured" ? 503 : 400);

  const result = await insertEntry(env.DB, {
    ...v.value,
    roundId: round.id,
    authUserId: auth.authUserId,
    authProvider: auth.authProvider,
    authHandle: auth.authHandle,
    ipHash,
  });
  if (!result.ok) return json({ error: result.error, code: result.code }, 409);

  await recordAttempt(env.DB, ipHash, round.id, true);
  const count = await countEntries(env.DB, round.id);
  return json({
    ok: true,
    message: "You are on the Puffins whitelist for " + round.name + ".",
    round: { id: round.id, name: round.name },
    count,
    spotsLeft: Math.max(0, round.cap - count),
  }, 201);
}
