import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { consumeOauthState } from "@/lib/google/state";
import { exchangeCodeForTokens, getVerifiedEmailFromIdToken, SEARCH_CONSOLE_SCOPES } from "@/lib/google/oauth";
import { createSearchConsoleClient } from "@/lib/google/client";
import { mapSitesListResponse } from "@/lib/google/properties";
import { encrypt } from "@/lib/security/encryption";
import { logServerError } from "@/lib/security/logger";

function integrationsErrorRedirect(request: NextRequest, code: string) {
  const url = new URL("/dashboard/settings/integrations", request.url);
  url.searchParams.set("error", code);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const googleError = searchParams.get("error");
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (googleError) {
    // Google sends e.g. `access_denied` when the user declines consent.
    return integrationsErrorRedirect(request, "google_denied");
  }

  if (!code || !state) {
    return integrationsErrorRedirect(request, "invalid_request");
  }

  try {
    const consumed = await consumeOauthState(state);
    if (!consumed) {
      return integrationsErrorRedirect(request, "state_invalid");
    }
    if (consumed.userId !== userId) {
      return integrationsErrorRedirect(request, "state_mismatch");
    }

    let tokens;
    try {
      tokens = await exchangeCodeForTokens(code);
    } catch {
      return integrationsErrorRedirect(request, "token_exchange_failed");
    }

    if (!tokens.access_token) {
      return integrationsErrorRedirect(request, "token_exchange_failed");
    }

    const serviceRole = createServiceRoleClient();

    const { data: existingConnection } = await serviceRole
      .from("google_connections")
      .select("id, encrypted_refresh_token")
      .eq("user_id", userId)
      .maybeSingle();

    if (!tokens.refresh_token && !existingConnection) {
      // No refresh token and nothing to fall back on: without offline access
      // we can't maintain this connection past the current token's lifetime.
      return integrationsErrorRedirect(request, "no_refresh_token");
    }

    let googleAccountEmail: string;
    try {
      if (!tokens.id_token) throw new Error("Missing id_token");
      googleAccountEmail = await getVerifiedEmailFromIdToken(tokens.id_token);
    } catch {
      return integrationsErrorRedirect(request, "identity_verification_failed");
    }

    const encryptedAccessToken = encrypt(tokens.access_token);
    const encryptedRefreshToken = tokens.refresh_token
      ? encrypt(tokens.refresh_token)
      : existingConnection!.encrypted_refresh_token;

    const { data: connection, error: upsertError } = await serviceRole
      .from("google_connections")
      .upsert(
        {
          user_id: userId,
          google_account_email: googleAccountEmail,
          encrypted_access_token: encryptedAccessToken,
          encrypted_refresh_token: encryptedRefreshToken,
          token_expires_at: new Date(tokens.expiry_date ?? Date.now() + 3600_000).toISOString(),
          scopes: tokens.scope ?? SEARCH_CONSOLE_SCOPES.join(" "),
          connection_status: "connected",
          last_verified_at: new Date().toISOString(),
          last_error: null,
        },
        { onConflict: "user_id" },
      )
      .select("id")
      .single();

    if (upsertError || !connection) {
      return integrationsErrorRedirect(request, "connection_save_failed");
    }

    try {
      const searchConsole = createSearchConsoleClient(tokens.access_token);
      const { data: sitesResponse } = await searchConsole.sites.list({});
      const properties = mapSitesListResponse(sitesResponse.siteEntry ?? undefined);

      if (properties.length > 0) {
        await serviceRole.from("search_console_properties").upsert(
          properties.map((property) => ({
            user_id: userId,
            google_connection_id: connection.id,
            site_url: property.siteUrl,
            property_type: property.propertyType,
            permission_level: property.permissionLevel,
            discovered_at: new Date().toISOString(),
          })),
          { onConflict: "user_id,site_url" },
        );
      }
    } catch (discoveryErr) {
      // Connection is saved even if discovery fails; the user can retry from
      // the property selection page (see /api/google/properties GET).
      logServerError("google_property_discovery_failed", discoveryErr, { userId });
    }

    return NextResponse.redirect(new URL("/onboarding/select-property", request.url));
  } catch (err) {
    logServerError("google_callback_failed", err, { userId });
    return integrationsErrorRedirect(request, "connect_failed");
  }
}
