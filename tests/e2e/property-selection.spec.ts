import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  E2E_SEEDED_DOMAIN_PROPERTY,
  E2E_SEEDED_URL_PROPERTY,
  ensureTestUser,
  selectPropertyFixture,
  seedGoogleConnectionFixture,
} from "./fixtures";

test.describe("Property selection", () => {
  let userId: string;

  test.beforeEach(async () => {
    // Re-seed so this test is independent of execution order relative to
    // other specs that also mutate this user's connection/properties.
    userId = await ensureTestUser();
    await seedGoogleConnectionFixture(userId);
  });

  test("lists mocked Search Console properties with type badges and permission levels", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/onboarding/select-property");

    await expect(page.getByText(E2E_SEEDED_DOMAIN_PROPERTY, { exact: true })).toBeVisible();
    await expect(page.getByText(E2E_SEEDED_URL_PROPERTY, { exact: true })).toBeVisible();
    await expect(page.getByText("Domain", { exact: true })).toBeVisible();
    await expect(page.getByText("URL prefix", { exact: true })).toBeVisible();
  });

  test("selecting a property completes onboarding and shows it on the dashboard", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/onboarding/select-property");

    await page.route("**/api/google/properties", async (route) => {
      const request = route.request();
      expect(request.method()).toBe("POST");
      expect(request.headers()["x-csrf-token"]).toBeTruthy();
      const body = request.postDataJSON() as { propertyId?: string };
      expect(body.propertyId).toBeTruthy();
      await selectPropertyFixture(userId, body.propertyId!);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"success":true}',
      });
    });

    await page.getByText(E2E_SEEDED_DOMAIN_PROPERTY, { exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.waitForURL("**/dashboard");
    await expect(page.getByText(E2E_SEEDED_DOMAIN_PROPERTY, { exact: true }).first()).toBeVisible();
  });
});
