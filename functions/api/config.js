import { json, SUPABASE_URL_DEFAULT, SUPABASE_PUBLISHABLE_DEFAULT } from "../_lib.js";
// Public config only. Turnstile site key and Supabase publishable key are
// designed to be visible in browsers. Secrets never leave the server.
export async function onRequestGet({ env }) {
  return json({
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
    supabaseUrl: env.SUPABASE_URL || SUPABASE_URL_DEFAULT,
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_DEFAULT,
  });
}
