import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ConnectionSummary = {
  id: string;
  google_account_email: string;
  connection_status: string;
  last_verified_at: string | null;
  last_error: string | null;
  created_at: string;
};

/**
 * Reads only the non-secret columns of a user's Google connection via the
 * service-role client (google_connections has no client-facing RLS policies
 * at all). Never select or forward encrypted_access_token /
 * encrypted_refresh_token here.
 */
export async function getConnectionSummary(userId: string): Promise<ConnectionSummary | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("google_connections")
    .select("id, google_account_email, connection_status, last_verified_at, last_error, created_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("Failed to load Google connection summary.");
  }
  return data;
}
