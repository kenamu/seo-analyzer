import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import { E2E_SEEDED_CONNECTION_EMAIL, ensureTestUser, seedGoogleConnectionFixture } from "./fixtures";

test.describe("Disconnect flow", () => {
  test.beforeEach(async () => {
    const userId = await ensureTestUser();
    await seedGoogleConnectionFixture(userId);
  });

  test("disconnecting removes the connection and returns to the integrations page", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/settings/integrations");

    await expect(page.getByText(E2E_SEEDED_CONNECTION_EMAIL)).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Disconnect Google account" }).click();

    await page.waitForURL("**/dashboard/settings/integrations**");
    await expect(page.getByText("No Google account connected yet.")).toBeVisible();
    await expect(page.getByText(E2E_SEEDED_CONNECTION_EMAIL)).not.toBeVisible();
  });
});
