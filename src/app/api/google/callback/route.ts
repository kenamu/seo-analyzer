import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { consumeOauthState } from "@/lib/google/state";
import {
  exchangeCodeForTokens,
  getVerifiedGoogleIdentityFromIdToken,
  hasSearchConsoleReadonlyScope,
} from "@/lib/google/oauth";
import { createSearchConsoleClient } from "@/lib/google/client";
import { mapSitesListResponse } from "@/lib/google/properties";
import { encrypt } from "@/lib/security/encryption";
import { logServerError } from "@/lib/security/logger";
import {
  chooseRefreshToken,
  GoogleRefreshTokenPolicyError,
} from "@/lib/google/connection-policy";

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
    if (state) await consumeOauthState(state);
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

    if (!hasSearchConsoleReadonlyScope(tokens.scope)) {
      return integrationsErrorRedirect(request, "missing_search_console_scope");
    }

    const serviceRole = createServiceRoleClient();

    const { data: existingConnection, error: existingConnectionError } = await serviceRole
      .from("google_connections")
      .select("id, google_subject, encrypted_refresh_token")
      .eq("user_id", userId)
      .maybeSingle();

    if (existingConnectionError) {
      logServerError("google_connection_read_failed", existingConnectionError, { userId });
      return integrationsErrorRedirect(request, "connection_save_failed");
    }

    let googleIdentity;
    try {
      if (!tokens.id_token) throw new Error("Missing id_token");
      googleIdentity = await getVerifiedGoogleIdentityFromIdToken(tokens.id_token);
    } catch {
      return integrationsErrorRedirect(request, "identity_verification_failed");
    }

    const encryptedAccessToken = encrypt(tokens.access_token);
    let encryptedRefreshToken: string;
    try {
      const refreshTokenChoice = chooseRefreshToken(
        tokens.refresh_token,
        googleIdentity.subject,
        existingConnection
          ? {
              googleSubject: existingConnection.google_subject,
              encryptedRefreshToken: existingConnection.encrypted_refresh_token,
            }
          : null,
      );
      encryptedRefreshToken =
        refreshTokenChoice.kind === "new"
          ? encrypt(refreshTokenChoice.refreshToken)
          : refreshTokenChoice.encryptedRefreshToken;
    } catch (refreshTokenError) {
      if (refreshTokenError instanceof GoogleRefreshTokenPolicyError) {
        return integrationsErrorRedirect(request, refreshTokenError.code);
      }
      throw refreshTokenError;
    }

    let properties;
    try {
      const searchConsole = createSearchConsoleClient(tokens.access_token);
      const { data: sitesResponse } = await searchConsole.sites.list({});
      properties = mapSitesListResponse(sitesResponse.siteEntry ?? undefined);
    } catch (discoveryErr) {
      logServerError("google_property_discovery_failed", discoveryErr, { userId });
      return integrationsErrorRedirect(request, "property_discovery_failed");
    }

    const { error: saveError } = await serviceRole.rpc(
      "save_google_connection_and_reconcile_properties",
      {
        p_user_id: userId,
        p_google_subject: googleIdentity.subject,
        p_google_account_email: googleIdentity.email,
        p_encrypted_access_token: encryptedAccessToken,
        p_encrypted_refresh_token: encryptedRefreshToken,
        p_token_expires_at: new Date(
          tokens.expiry_date ?? Date.now() + 3600_000,
        ).toISOString(),
        p_scopes: tokens.scope!,
        p_properties: properties.map((property) => ({
          site_url: property.siteUrl,
          property_type: property.propertyType,
          permission_level: property.permissionLevel,
        })),
      },
    );

    if (saveError) {
      logServerError("google_connection_reconciliation_failed", saveError, { userId });
      return integrationsErrorRedirect(request, "connection_save_failed");
    }

    return NextResponse.redirect(new URL("/onboarding/select-property", request.url));
  } catch (err) {
    logServerError("google_callback_failed", err, { userId });
    return integrationsErrorRedirect(request, "connect_failed");
  }
}
