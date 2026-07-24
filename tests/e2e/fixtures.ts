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

let testUserPromise: Promise<string> | null = null;

/** Creates (or reuses) a confirmed e2e test user once per Playwright process. */
export function ensureTestUser(): Promise<string> {
  testUserPromise ??= ensureTestUserOnce();
  return testUserPromise;
}

async function ensureTestUserOnce(): Promise<string> {
  const supabase = getServiceRoleClient();
  // Resolve the stable fixture through PostgREST, not Auth Admin. Repeated
  // Admin calls made remote JWKS rotation part of every test's setup even
  // though the user already existed.
  const { data: existing, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", E2E_TEST_EMAIL)
    .maybeSingle();
  if (profileError) throw new Error(`Failed to resolve e2e profile: ${profileError.message}`);
  if (existing) return existing.id;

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

  const { data: properties, error: propertyError } = await supabase
    .from("search_console_properties")
    .insert([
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
    ])
    .select("id, site_url");
  if (propertyError || !properties) {
    throw new Error(`Failed to seed e2e properties: ${propertyError?.message}`);
  }

  const domainPropertyId = properties.find((p) => p.site_url === E2E_SEEDED_DOMAIN_PROPERTY)!.id;
  const urlPropertyId = properties.find((p) => p.site_url === E2E_SEEDED_URL_PROPERTY)!.id;

  return { connectionId: connection.id as string, domainPropertyId, urlPropertyId };
}

/**
 * Deletes every GSC sync job and metric row for a property -- keeps each GSC
 * spec independent of execution order and of any other spec's fixture data.
 */
export async function clearGscDataFixture(propertyId: string) {
  const supabase = getServiceRoleClient();
  for (const table of [
    "gsc_sync_jobs",
    "gsc_daily_metrics",
    "gsc_query_metrics",
    "gsc_page_metrics",
    "gsc_query_page_metrics",
  ] as const) {
    const { error } = await supabase.from(table).delete().eq("search_console_property_id", propertyId);
    if (error) throw new Error(`Failed to clear e2e ${table}: ${error.message}`);
  }
}

/**
 * Stands in for a completed sync: a succeeded gsc_sync_jobs row plus a
 * handful of daily/query/page metric rows across the real 56-day window
 * (relative to the actual current date, matching computeSyncWindow's
 * default 3-day delay) -- exactly what a real sync would have written.
 */
export async function seedGscSyncSuccessFixture(
  userId: string,
  propertyId: string,
  connectionId: string,
) {
  const supabase = getServiceRoleClient();
  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 3);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 55);
  const toDateString = (d: Date) => d.toISOString().slice(0, 10);

  const { error: jobError } = await supabase.from("gsc_sync_jobs").insert({
    user_id: userId,
    search_console_property_id: propertyId,
    google_connection_id: connectionId,
    sync_type: "manual",
    status: "succeeded",
    requested_start_date: toDateString(start),
    requested_end_date: toDateString(end),
    actual_start_date: toDateString(start),
    actual_end_date: toDateString(end),
    rows_processed: 8,
    daily_rows: 2,
    query_rows: 3,
    page_rows: 3,
    query_page_rows: 0,
    started_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
  });
  if (jobError) throw new Error(`Failed to seed e2e sync job: ${jobError.message}`);

  const recent = toDateString(end);
  const older = toDateString(start);

  const { error: dailyError } = await supabase.from("gsc_daily_metrics").insert([
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      clicks: 40,
      impressions: 500,
      ctr: 0.08,
      position: 3,
    },
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: older,
      clicks: 20,
      impressions: 400,
      ctr: 0.05,
      position: 5,
    },
  ]);
  if (dailyError) throw new Error(`Failed to seed e2e daily metrics: ${dailyError.message}`);

  const { error: queryError } = await supabase.from("gsc_query_metrics").insert([
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      query: "running shoes",
      clicks: 25,
      impressions: 300,
      ctr: 0.083,
      position: 2,
    },
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      query: "marathon training",
      clicks: 10,
      impressions: 150,
      ctr: 0.067,
      position: 4,
    },
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      query: "shoe size chart",
      clicks: 5,
      impressions: 50,
      ctr: 0.1,
      position: 6,
    },
  ]);
  if (queryError) throw new Error(`Failed to seed e2e query metrics: ${queryError.message}`);

  const { error: pageError } = await supabase.from("gsc_page_metrics").insert([
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      page: "https://blog.e2e-example.com/best-running-shoes",
      clicks: 30,
      impressions: 350,
      ctr: 0.086,
      position: 2,
    },
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      page: "https://blog.e2e-example.com/",
      clicks: 8,
      impressions: 100,
      ctr: 0.08,
      position: 3,
    },
    {
      user_id: userId,
      search_console_property_id: propertyId,
      metric_date: recent,
      page: "https://blog.e2e-example.com/shoe-size-chart",
      clicks: 2,
      impressions: 50,
      ctr: 0.04,
      position: 5,
    },
  ]);
  if (pageError) throw new Error(`Failed to seed e2e page metrics: ${pageError.message}`);
}

/** Stands in for a sync that ran and failed after Google returned an error. */
export async function seedGscSyncFailureFixture(
  userId: string,
  propertyId: string,
  connectionId: string,
) {
  const supabase = getServiceRoleClient();
  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 3);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 55);
  const toDateString = (d: Date) => d.toISOString().slice(0, 10);

  const { error } = await supabase.from("gsc_sync_jobs").insert({
    user_id: userId,
    search_console_property_id: propertyId,
    google_connection_id: connectionId,
    sync_type: "manual",
    status: "failed",
    requested_start_date: toDateString(start),
    requested_end_date: toDateString(end),
    rows_processed: 0,
    error_code: "google_unavailable",
    error_message: "Google's Search Console API is temporarily unavailable. Please try again shortly.",
    started_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to seed e2e failed sync job: ${error.message}`);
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
