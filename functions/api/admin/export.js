import { requireAdmin, csvCell, getCurrentRound } from "../../_lib.js";
export async function onRequestGet({ request, env }) {
  const denied = requireAdmin(request, env); if (denied) return denied;
  const url = new URL(request.url);
  const q = Number(url.searchParams.get("round"));
  const roundId = Number.isInteger(q) && q >= 1 ? q : (await getCurrentRound(env.DB))?.id;
  const { results } = await env.DB.prepare(
    `SELECT id, round_id, x_username, friend_username, wallet,
            auth_provider, auth_handle, created_at
     FROM entries WHERE round_id = ?1 ORDER BY id ASC`
  ).bind(roundId).all();
  const lines = ["id,round_id,x_username,friend_username,wallet,auth_provider,auth_handle,created_at",
    ...results.map(r => [r.id, r.round_id, r.x_username, r.friend_username, r.wallet,
      r.auth_provider || "", r.auth_handle || "", r.created_at].map(csvCell).join(","))];
  const walletsOnly = url.searchParams.get("format") === "wallets";
  const body = walletsOnly ? results.map(r => r.wallet).join("\n") + "\n" : lines.join("\n") + "\n";
  return new Response(body, { headers: {
    "content-type": walletsOnly ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${walletsOnly ? "puffins-wallets" : "puffins-whitelist"}-round-${roundId}.${walletsOnly ? "txt" : "csv"}"`,
    "cache-control": "no-store",
  }});
}
