import { json, requireAdmin } from "../../_lib.js";
export async function onRequestGet({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  if (!env.DB) return json({ error: "Not configured." }, 503);
  const { results } = await env.DB.prepare(
    "SELECT id, x_username, friend_username, wallet, created_at FROM entries ORDER BY id ASC"
  ).all();
  return json({ count: results.length, entries: results });
}
export async function onRequestDelete({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return json({ error: "Valid id required." }, 400);
  const res = await env.DB.prepare("DELETE FROM entries WHERE id = ?1").bind(id).run();
  return json({ ok: true, deleted: res?.meta?.changes ?? 0 });
}
