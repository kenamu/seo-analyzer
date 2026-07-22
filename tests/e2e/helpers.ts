import type { Page } from "@playwright/test";
import { E2E_TEST_EMAIL, E2E_TEST_PASSWORD } from "./fixtures";

/**
 * Logs in and waits for the post-login redirect to complete. Doesn't assert
 * a specific destination -- depending on the test user's onboarding_completed
 * state, that's either /dashboard or /onboarding/connect-google. Individual
 * tests should `page.goto` their specific target page after this.
 */
export async function loginAsTestUser(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_TEST_EMAIL);
  await page.getByLabel("Password").fill(E2E_TEST_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}
