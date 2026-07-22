import "server-only";
import { randomBytes } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const STATE_TTL_MS = 10 * 60 * 1000;

/** Issues a fresh, single-use OAuth state for a user, clearing any stale states first. */
export async function createOauthState(userId: string): Promise<string> {
  const supabase = createServiceRoleClient();

  // Best-effort cleanup of previous attempts; not required for correctness
  // since consumeOauthState() re-checks expiry and consumed_at anyway.
  await supabase.from("oauth_states").delete().eq("user_id", userId);

  const state = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + STATE_TTL_MS).toISOString();

  const { error } = await supabase.from("oauth_states").insert({
    state,
    user_id: userId,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error(`Failed to create OAuth state: ${error.message}`);
  }

  return state;
}

/**
 * Atomically checks-and-consumes a state value in a single UPDATE, so
 * concurrent callers with the same state can never both succeed. Returns the
 * bound user_id, or null if the state is missing, expired, or already used.
 */
export async function consumeOauthState(state: string): Promise<{ userId: string } | null> {
  if (!state) return null;

  const supabase = createServiceRoleClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("oauth_states")
    .update({ consumed_at: nowIso })
    .eq("state", state)
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("user_id")
    .maybeSingle();

  if (error || !data) return null;

  return { userId: data.user_id };
}
