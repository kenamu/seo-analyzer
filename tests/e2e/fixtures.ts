import { createClient } from "@supabase/supabase-js";

export const E2E_TEST_EMAIL = "e2e-test-user@example.com";
export const E2E_TEST_PASSWORD = "E2ETestPassword123";

export const E2E_SEEDED_CONNECTION_EMAIL = "seeded-google-account@example.com";
export const E2E_SEEDED_DOMAIN_PROPERTY = "sc-domain:e2e-example.com";
export const E2E_SEEDED_URL_PROPERTY = "https://blog.e2e-example.com/";

function getServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required to run e2e tests.",
    );
  }
  return createClient(url, serviceRoleKey);
}

/** Creates (or reuses) a confirmed e2e test user. Idempotent. */
export async function ensureTestUser(): Promise<string> {
  const supabase = getServiceRoleClient();

  const { data: existingUsers, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) throw new Error(`Failed to list e2e users: ${listError.message}`);
  const existing = existingUsers?.users.find((u) => u.email === E2E_TEST_EMAIL);
  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(existing.id, {
      password: E2E_TEST_PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`Failed to normalize e2e test user: ${error?.message}`);
    }
    return data.user.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: E2E_TEST_EMAIL,
    password: E2E_TEST_PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw new Error(`Failed to create e2e test user: ${error?.message}`);
  }
  return data.user.id;
}

/**
 * Resets the test user to a known state with a fake Google connection and
 * two properties -- standing in for real Google Search Console data so
 * Playwright never needs to call the real Google API. Idempotent; safe to
 * call again from within an individual spec's beforeEach.
 */
export async function seedGoogleConnectionFixture(userId: string) {
  const supabase = getServiceRoleClient();

  const { error: deleteError } = await supabase
    .from("google_connections")
    .delete()
    .eq("user_id", userId);
  if (deleteError) throw new Error(`Failed to clear e2e connection: ${deleteError.message}`);

  const { error: profileResetError } = await supabase
    .from("profiles")
    .update({ onboarding_completed: false })
    .eq("id", userId);
  if (profileResetError) throw new Error(`Failed to reset e2e profile: ${profileResetError.message}`);

  const { data: connection, error: connectionError } = await supabase
    .from("google_connections")
    .insert({
      user_id: userId,
      google_account_email: E2E_SEEDED_CONNECTION_EMAIL,
      encrypted_access_token: "v1:test.test.test",
      encrypted_refresh_token: "v1:test.test.test",
      token_expires_at: new Date(Date.now() + 3600_000).toISOString(),
      scopes: "openid email profile https://www.googleapis.com/auth/webmasters.readonly",
    })
    .select("id")
    .single();

  if (connectionError || !connection) {
    throw new Error(`Failed to seed e2e google_connections row: ${connectionError?.message}`);
  }

  const { error: propertyError } = await supabase.from("search_console_properties").insert([
    {
      user_id: userId,
      google_connection_id: connection.id,
      site_url: E2E_SEEDED_DOMAIN_PROPERTY,
      property_type: "domain",
      permission_level: "siteOwner",
    },
    {
      user_id: userId,
      google_connection_id: connection.id,
      site_url: E2E_SEEDED_URL_PROPERTY,
      property_type: "url_prefix",
      permission_level: "siteFullUser",
    },
  ]);
  if (propertyError) throw new Error(`Failed to seed e2e properties: ${propertyError.message}`);
}

/** Resets the test user to have no Google connection at all. */
export async function clearGoogleConnectionFixture(userId: string) {
  const supabase = getServiceRoleClient();
  const { error: connectionError } = await supabase
    .from("google_connections")
    .delete()
    .eq("user_id", userId);
  if (connectionError) throw new Error(`Failed to clear e2e connection: ${connectionError.message}`);
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ onboarding_completed: false })
    .eq("id", userId);
  if (profileError) throw new Error(`Failed to reset e2e profile: ${profileError.message}`);
}

/** Test-only service-role mutation after Playwright validates the browser request contract. */
export async function selectPropertyFixture(userId: string, propertyId: string) {
  const supabase = getServiceRoleClient();
  const { error: clearError } = await supabase
    .from("search_console_properties")
    .update({ is_selected: false })
    .eq("user_id", userId);
  if (clearError) throw new Error(`Failed to clear e2e selection: ${clearError.message}`);

  const { error: selectError } = await supabase
    .from("search_console_properties")
    .update({ is_selected: true })
    .eq("id", propertyId)
    .eq("user_id", userId);
  if (selectError) throw new Error(`Failed to set e2e selection: ${selectError.message}`);

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ onboarding_completed: true })
    .eq("id", userId);
  if (profileError) throw new Error(`Failed to complete e2e onboarding: ${profileError.message}`);
}
