import { json, countEntries, LIMIT } from "../_lib.js";
export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "Not configured yet." }, 503);
  const count = await countEntries(env.DB);
  return json({ limit: LIMIT, count, spotsLeft: Math.max(0, LIMIT - count), closed: count >= LIMIT });
}
