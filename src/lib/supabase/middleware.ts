import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env.server";
import { ensureCsrfCookie } from "@/lib/security/csrf";
import type { Database } from "./database.types";

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding"];
const AUTH_ONLY_WHEN_LOGGED_OUT = ["/login", "/signup"];

/**
 * Refreshes the Supabase session cookie and applies route-level access
 * control. Called from proxy.ts on every non-static request.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getClaims() verifies the JWT locally (or against the auth server for
  // symmetric-secret projects) rather than trusting an unverified cookie.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims);

  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (isProtected && !isAuthenticated) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname);
    const redirectResponse = NextResponse.redirect(url);
    ensureCsrfCookie(request, redirectResponse);
    return redirectResponse;
  }

  const isAuthOnlyWhenLoggedOut = AUTH_ONLY_WHEN_LOGGED_OUT.includes(pathname);
  if (isAuthOnlyWhenLoggedOut && isAuthenticated) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    const redirectResponse = NextResponse.redirect(url);
    ensureCsrfCookie(request, redirectResponse);
    return redirectResponse;
  }

  ensureCsrfCookie(request, response);
  return response;
}
