import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { decrypt, encrypt } from "@/lib/security/encryption";
import { refreshAccessToken } from "@/lib/google/oauth";
import { logServerError } from "@/lib/security/logger";

export class GoogleConnectionError extends Error {}

/**
 * Returns a valid (non-expired) Search Console access token for a user,
 * refreshing and re-persisting it first if needed. Always scoped by a
 * user_id derived from the verified session, via the service-role client.
 */
export async function getValidAccessToken(userId: string): Promise<string> {
  const supabase = createServiceRoleClient();

  const { data: connection, error } = await supabase
    .from("google_connections")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !connection) {
    throw new GoogleConnectionError("No Google connection found for this user.");
  }

  const expiresAt = new Date(connection.token_expires_at).getTime();
  const isExpired = expiresAt <= Date.now() + 60_000; // refresh a minute early

  if (!isExpired) {
    return decrypt(connection.encrypted_access_token);
  }

  const refreshToken = decrypt(connection.encrypted_refresh_token);

  try {
    const refreshed = await refreshAccessToken(refreshToken);
    if (!refreshed.access_token) {
      throw new Error("Google did not return a new access token.");
    }

    const newEncryptedAccessToken = encrypt(refreshed.access_token);
    // Google may not return a new refresh token on every refresh; keep the
    // existing one in that case.
    const newEncryptedRefreshToken = refreshed.refresh_token
      ? encrypt(refreshed.refresh_token)
      : connection.encrypted_refresh_token;

    const { data: updatedConnection, error: updateError } = await supabase
      .from("google_connections")
      .update({
        encrypted_access_token: newEncryptedAccessToken,
        encrypted_refresh_token: newEncryptedRefreshToken,
        token_expires_at: new Date(
          refreshed.expiry_date ?? Date.now() + 3600_000,
        ).toISOString(),
        connection_status: "connected",
        last_verified_at: new Date().toISOString(),
        last_error: null,
      })
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();

    if (updateError || !updatedConnection) {
      throw new Error("Failed to persist refreshed Google credentials.");
    }

    return refreshed.access_token;
  } catch (refreshError) {
    logServerError("google_token_refresh_failed", refreshError, { userId });

    const { error: statusError } = await supabase
      .from("google_connections")
      .update({ connection_status: "error", last_error: "Google token refresh failed." })
      .eq("user_id", userId);

    if (statusError) {
      logServerError("google_token_refresh_status_persist_failed", statusError, { userId });
      // Do not expose either persistence or provider details to callers.
      throw new GoogleConnectionError("Your Google connection could not be refreshed.");
    }

    throw new GoogleConnectionError(
      "Your Google connection needs to be reconnected. Please reconnect your account.",
    );
  }
}
