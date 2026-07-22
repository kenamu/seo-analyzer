import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { verifyCsrfProtectedRequest } from "@/lib/security/csrf";
import { decrypt } from "@/lib/security/encryption";
import { revokeGoogleToken } from "@/lib/google/oauth";
import { logServerError } from "@/lib/security/logger";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  if (!(await verifyCsrfProtectedRequest(request))) {
    return NextResponse.json({ error: "invalid_csrf" }, { status: 403 });
  }

  const serviceRole = createServiceRoleClient();

  const { data: connection, error: connectionError } = await serviceRole
    .from("google_connections")
    .select("encrypted_refresh_token")
    .eq("user_id", userId)
    .maybeSingle();

  if (connectionError) {
    logServerError("google_disconnect_connection_read_failed", connectionError, { userId });
    return NextResponse.json({ error: "disconnect_failed" }, { status: 500 });
  }

  if (connection) {
    try {
      await revokeGoogleToken(decrypt(connection.encrypted_refresh_token));
    } catch (revocationError) {
      // Revocation is best-effort. Local credentials must still be removed.
      logServerError("google_token_revocation_failed", revocationError, { userId });
    }
  }

  const { error: disconnectError } = await serviceRole.rpc("disconnect_google_connection", {
    p_user_id: userId,
  });

  if (disconnectError) {
    logServerError("google_disconnect_transaction_failed", disconnectError, { userId });
    return NextResponse.json({ error: "disconnect_failed" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
