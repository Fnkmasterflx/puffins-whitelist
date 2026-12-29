import { json, countEntries, getCurrentRound, LIMIT } from "../_lib.js";
export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "Not configured yet." }, 503);
  const round = await getCurrentRound(env.DB);
  if (!round) return json({ limit: LIMIT, count: 0, spotsLeft: LIMIT, closed: true, round: null });
  const count = await countEntries(env.DB, round.id);
  const closed = round.status !== "open" || count >= round.cap;
  return json({
    limit: round.cap,
    count,
    spotsLeft: Math.max(0, round.cap - count),
    closed,
    round: { id: round.id, name: round.name, status: round.status },
  });
}
