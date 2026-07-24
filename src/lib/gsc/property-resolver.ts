import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hasSearchConsoleReadonlyScope } from "@/lib/google/oauth";

export type ResolvedSyncTarget = {
  propertyId: string;
  siteUrl: string;
  googleConnectionId: string;
  connectionStatus: string;
  hasRequiredScope: boolean;
};

/**
 * Loads the user's selected property and its owning Google connection in one
 * pass. There is exactly one selected property per user (enforced at the
 * database level since Phase 1), so this never accepts or trusts a
 * client-supplied property id -- every /api/gsc/* route resolves "my active
 * property" server-side instead.
 */
export async function resolveSyncTarget(userId: string): Promise<ResolvedSyncTarget | null> {
  const supabase = createServiceRoleClient();

  const { data: property, error: propertyError } = await supabase
    .from("search_console_properties")
    .select("id, site_url, google_connection_id")
    .eq("user_id", userId)
    .eq("is_selected", true)
    .maybeSingle();

  if (propertyError) {
    throw new Error("Failed to load the selected Search Console property.");
  }
  if (!property) return null;

  const { data: connection, error: connectionError } = await supabase
    .from("google_connections")
    .select("id, connection_status, scopes")
    .eq("id", property.google_connection_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (connectionError) {
    throw new Error("Failed to load the Google connection for the selected property.");
  }
  if (!connection) return null;

  return {
    propertyId: property.id,
    siteUrl: property.site_url,
    googleConnectionId: connection.id,
    connectionStatus: connection.connection_status,
    hasRequiredScope: hasSearchConsoleReadonlyScope(connection.scopes),
  };
}
