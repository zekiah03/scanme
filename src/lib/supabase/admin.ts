import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

/**
 * Service-role client. BYPASSES RLS — server-only, never sent to the browser.
 *
 * In this app the admin client is used ONLY to invoke the locked-down public
 * RPCs (public_scan_payload / public_record_notification / public_reveal_payload)
 * and to read scan_events for the notification email. Those RPCs themselves
 * whitelist columns, so even here the "Relay, not Reveal" boundary holds.
 *
 * Do not use this client to render anything to an anonymous finder beyond what
 * the RPCs return.
 */
export function createAdminClient() {
  const env = serverEnv();
  return createSupabaseClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
