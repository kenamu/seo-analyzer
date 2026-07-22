import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env.server";

export const CSRF_COOKIE = "csrf_token";
const HEADER_NAME = "x-csrf-token";

/**
 * Ensures a csrf_token cookie exists on the response, generating one if the
 * incoming request doesn't already have it. Call from proxy.ts, which is the
 * only place in the request lifecycle allowed to set cookies ahead of a page
 * render (Server Components can only read cookies, not write them).
 */
export function ensureCsrfCookie(request: NextRequest, response: NextResponse) {
  if (request.cookies.get(CSRF_COOKIE)?.value) return;

  const token = randomBytes(32).toString("base64url");
  response.cookies.set(CSRF_COOKIE, token, {
    httpOnly: false, // must be readable by client JS to echo back as a header
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

/** Reads the csrf_token cookie set by proxy.ts. Call from a Server Component rendering a form that will POST to a CSRF-protected route. */
export async function getCsrfToken(): Promise<string> {
  const cookieStore = await cookies();
  return cookieStore.get(CSRF_COOKIE)?.value ?? "";
}

/**
 * Verifies a state-changing request against CSRF: the Origin (or Referer)
 * header must match this app's own origin, AND the `x-csrf-token` header
 * must match the csrf_token cookie (double-submit). Both must pass.
 */
export async function verifyCsrfProtectedRequest(request: Request): Promise<boolean> {
  const appOrigin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  const sourceOrigin = origin ?? (referer ? new URL(referer).origin : null);
  if (sourceOrigin !== appOrigin) return false;

  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(CSRF_COOKIE)?.value;
  const headerToken = request.headers.get(HEADER_NAME);

  return Boolean(cookieToken) && cookieToken === headerToken;
}
