import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";

/**
 * Server-side Supabase client bound to the request's auth cookies. RLS applies:
 * this client can only ever read the signed-in guardian's own rows.
 */
export function createClient() {
  const cookieStore = cookies();
  const env = serverEnv();

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[],
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component where mutation isn't allowed; the
          // middleware refreshes the session instead. Safe to ignore.
        }
      },
    },
  });
}
