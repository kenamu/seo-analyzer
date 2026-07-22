import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createOauthState } from "@/lib/google/state";
import { buildAuthorizationUrl } from "@/lib/google/oauth";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request-ip";
import { logServerError } from "@/lib/security/logger";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const ip = await getClientIp();
  const { allowed } = checkRateLimit(`google-authorize:${ip}`, {
    limit: 10,
    windowMs: 60_000,
  });
  if (!allowed) {
    const url = new URL("/dashboard/settings/integrations", request.url);
    url.searchParams.set("error", "rate_limited");
    return NextResponse.redirect(url);
  }

  try {
    const state = await createOauthState(userId);
    const authorizationUrl = buildAuthorizationUrl(state);
    return NextResponse.redirect(authorizationUrl);
  } catch (err) {
    logServerError("google_authorize_failed", err, { userId });
    const url = new URL("/dashboard/settings/integrations", request.url);
    url.searchParams.set("error", "connect_failed");
    return NextResponse.redirect(url);
  }
}
