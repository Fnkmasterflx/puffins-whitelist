import { json, requireAdmin, LIMIT } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  if (!env.DB) return json({ error: "Not configured." }, 503);
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.name, r.cap, r.status, r.created_at, r.closed_at,
            (SELECT COUNT(*) FROM entries e WHERE e.round_id = r.id) AS count
     FROM rounds r ORDER BY r.id DESC`
  ).all();
  return json({ rounds: results });
}

// POST {action:"create", name?, cap?} closes any open round, opens a new one.
// POST {action:"close", id} closes that round.
export async function onRequestPost({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  if (!env.DB) return json({ error: "Not configured." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const now = new Date().toISOString();

  if (body?.action === "close") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id < 1) return json({ error: "Valid round id required." }, 400);
    const res = await env.DB.prepare(
      "UPDATE rounds SET status = 'closed', closed_at = ?1 WHERE id = ?2"
    ).bind(now, id).run();
    return json({ ok: true, closed: res?.meta?.changes ?? 0 });
  }

  if (body?.action === "create") {
    const cap = Number.isInteger(body.cap) && body.cap >= 1 && body.cap <= 1000 ? body.cap : LIMIT;
    const last = await env.DB.prepare("SELECT COALESCE(MAX(id),0) AS n FROM rounds").first();
    const name = typeof body.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 60)
      : "Round " + (Number(last?.n || 0) + 1);
    await env.DB.prepare(
      "UPDATE rounds SET status = 'closed', closed_at = ?1 WHERE status = 'open'"
    ).bind(now).run();
    const res = await env.DB.prepare(
      "INSERT INTO rounds (name, cap, status, created_at) VALUES (?1, ?2, 'open', ?3)"
    ).bind(name, cap, now).run();
    return json({ ok: true, round: { id: res?.meta?.last_row_id, name, cap, status: "open" } }, 201);
  }

  return json({ error: "Unknown action." }, 400);
}
