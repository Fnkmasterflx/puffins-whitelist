import { json, validateEntry, insertEntry, countEntries, LIMIT } from "../_lib.js";
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Whitelist is not open yet." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid submission." }, 400); }
  const v = validateEntry(body);
  if (!v.ok) return json({ error: "Check the form and try again.", errors: v.errors }, 400);
  const result = await insertEntry(env.DB, v.value);
  if (!result.ok) return json({ error: result.error, code: result.code }, result.code === "full" ? 409 : 409);
  const count = await countEntries(env.DB);
  return json({ ok: true, message: "You are on the Puffins whitelist.", count, spotsLeft: Math.max(0, LIMIT - count) }, 201);
}
