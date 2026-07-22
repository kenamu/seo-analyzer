import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** RLS scopes rows to the caller; pass a session-scoped client, not service-role. */
export async function listUserProperties(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase
    .from("search_console_properties")
    .select("id, site_url, property_type, permission_level, is_selected, discovered_at")
    .eq("user_id", userId)
    .order("site_url", { ascending: true });

  if (error) {
    throw new Error("Failed to load Search Console properties.");
  }
  return data ?? [];
}
