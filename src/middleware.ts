import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase auth session on every request and guards the guardian
 * dashboard. The public scan/reveal routes are intentionally NOT guarded — they
 * are anonymous by design and serve only the whitelisted safe payload.
 *
 * This must never hard-fail: a thrown error in Edge middleware turns into a
 * site-wide 500 (MIDDLEWARE_INVOCATION_FAILED) on every route. So we guard
 * against missing config and wrap the Supabase call in try/catch. The dashboard
 * layout performs its own server-side auth check, so a degraded middleware
 * never exposes guardian data.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase isn't configured (e.g. env vars not set in the deployment),
  // don't crash every request. Public pages keep working; the dashboard's own
  // server-side guard still blocks unauthenticated access.
  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[],
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const isDashboard = request.nextUrl.pathname.startsWith("/dashboard");
    if (isDashboard && !user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(url);
    }
  } catch (err) {
    // Never 500 the whole site because session refresh failed.
    console.error("[middleware] session refresh failed", err);
    return response;
  }

  return response;
}

export const config = {
  // Run on everything except static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
