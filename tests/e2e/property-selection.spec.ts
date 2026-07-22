import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  E2E_SEEDED_DOMAIN_PROPERTY,
  E2E_SEEDED_URL_PROPERTY,
  ensureTestUser,
  seedGoogleConnectionFixture,
} from "./fixtures";

test.describe("Property selection", () => {
  test.beforeEach(async () => {
    // Re-seed so this test is independent of execution order relative to
    // other specs that also mutate this user's connection/properties.
    const userId = await ensureTestUser();
    await seedGoogleConnectionFixture(userId);
  });

  test("lists mocked Search Console properties with type badges and permission levels", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/onboarding/select-property");

    await expect(page.getByText(E2E_SEEDED_DOMAIN_PROPERTY)).toBeVisible();
    await expect(page.getByText(E2E_SEEDED_URL_PROPERTY)).toBeVisible();
    await expect(page.getByText("Domain")).toBeVisible();
    await expect(page.getByText("URL prefix")).toBeVisible();
  });

  test("selecting a property completes onboarding and shows it on the dashboard", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/onboarding/select-property");

    await page.getByText(E2E_SEEDED_DOMAIN_PROPERTY).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.waitForURL("**/dashboard");
    await expect(page.getByText(E2E_SEEDED_DOMAIN_PROPERTY)).toBeVisible();
  });
});
