import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  clearGoogleConnectionFixture,
  E2E_SEEDED_CONNECTION_EMAIL,
  ensureTestUser,
  seedGoogleConnectionFixture,
} from "./fixtures";

test.describe("Disconnect flow", () => {
  test.beforeEach(async () => {
    const userId = await ensureTestUser();
    await seedGoogleConnectionFixture(userId);
  });

  test("disconnecting removes the connection and returns to the integrations page", async ({
    page,
  }) => {
    const userId = await ensureTestUser();
    await loginAsTestUser(page);
    await page.goto("/dashboard/settings/integrations");

    await page.route("**/api/google/disconnect", async (route) => {
      expect(route.request().method()).toBe("POST");
      expect(route.request().headers()["x-csrf-token"]).toBeTruthy();
      await clearGoogleConnectionFixture(userId);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"success":true}',
      });
    });

    await expect(page.getByText(E2E_SEEDED_CONNECTION_EMAIL)).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Disconnect Google account" }).click();

    await page.waitForURL("**/dashboard/settings/integrations**");
    await expect(page.getByText("No Google account connected yet.")).toBeVisible();
    await expect(page.getByText(E2E_SEEDED_CONNECTION_EMAIL)).not.toBeVisible();
  });
});
