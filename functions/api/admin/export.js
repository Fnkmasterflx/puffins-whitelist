import { requireAdmin, csvCell } from "../../_lib.js";
export async function onRequestGet({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  const { results } = await env.DB.prepare(
    "SELECT id, x_username, friend_username, wallet, created_at FROM entries ORDER BY id ASC"
  ).all();
  const lines = ["id,x_username,friend_username,wallet,created_at",
    ...results.map(r => [r.id, r.x_username, r.friend_username, r.wallet, r.created_at].map(csvCell).join(","))];
  const walletsOnly = new URL(request.url).searchParams.get("format") === "wallets";
  const body = walletsOnly ? results.map(r => r.wallet).join("\n") + "\n" : lines.join("\n") + "\n";
  return new Response(body, { headers: {
    "content-type": walletsOnly ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${walletsOnly ? "puffins-wallets.txt" : "puffins-whitelist.csv"}"`,
    "cache-control": "no-store",
  }});
}
