import path from "node:path";
import dotenv from "dotenv";
import { ensureTestUser, seedGoogleConnectionFixture } from "./fixtures";

dotenv.config({ path: path.resolve(__dirname, "../../.env.local") });

/**
 * Requires a real SUPABASE_SERVICE_ROLE_KEY in .env.local. Creates (or
 * reuses) a confirmed test user and seeds a fake Google connection +
 * properties, so Playwright can exercise property-selection and disconnect
 * without ever calling the real Google API (per spec: "Use mocks for Google
 * API requests in automated tests").
 *
 * Degrades gracefully (warns instead of throwing) when the service-role key
 * isn't real yet, so the credential-independent specs (auth forms, protected
 * route redirects) can still run on their own.
 */
export default async function globalSetup() {
  try {
    const userId = await ensureTestUser();
    await seedGoogleConnectionFixture(userId);
  } catch (error) {
    console.warn(
      "[e2e global-setup] Skipping test-user/fixture seeding -- this requires a real " +
        "SUPABASE_SERVICE_ROLE_KEY in .env.local. Login-dependent specs will fail until " +
        "real credentials are supplied.\n" +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}
