import { json, requireAdmin, getCurrentRound } from "../../_lib.js";

async function resolveRoundId(request, env) {
  const q = Number(new URL(request.url).searchParams.get("round"));
  if (Number.isInteger(q) && q >= 1) return q;
  const round = await getCurrentRound(env.DB);
  return round?.id || null;
}

export async function onRequestGet({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  if (!env.DB) return json({ error: "Not configured." }, 503);
  const roundId = await resolveRoundId(request, env);
  const { results } = await env.DB.prepare(
    `SELECT id, round_id, x_username, friend_username, wallet,
            auth_provider, auth_handle, created_at
     FROM entries WHERE round_id = ?1 ORDER BY id ASC`
  ).bind(roundId).all();
  return json({ roundId, count: results.length, entries: results });
}

export async function onRequestDelete({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return json({ error: "Valid id required." }, 400);
  const res = await env.DB.prepare("DELETE FROM entries WHERE id = ?1").bind(id).run();
  return json({ ok: true, deleted: res?.meta?.changes ?? 0 });
}
