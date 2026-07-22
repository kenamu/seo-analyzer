import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env.server";
import type { Database } from "./database.types";

/**
 * Full-privilege client that bypasses RLS. Only ever use inside server-only
 * code, and always scope queries by a user_id derived from a verified
 * session — never from a client-supplied value.
 */
export function createServiceRoleClient() {
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
