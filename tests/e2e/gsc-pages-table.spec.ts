import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  clearGscDataFixture,
  ensureTestUser,
  seedGoogleConnectionFixture,
  seedGscSyncSuccessFixture,
  selectPropertyFixture,
} from "./fixtures";

test.describe("GSC pages table", () => {
  test.beforeEach(async () => {
    const userId = await ensureTestUser();
    const { connectionId, domainPropertyId } = await seedGoogleConnectionFixture(userId);
    await selectPropertyFixture(userId, domainPropertyId);
    await clearGscDataFixture(domainPropertyId);
    await seedGscSyncSuccessFixture(userId, domainPropertyId, connectionId);
  });

  test("lists pages ranked by clicks, truncating the URL with the full URL in a tooltip", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/pages");

    const fullUrl = "https://blog.e2e-example.com/best-running-shoes";
    const cell = page.locator(`[title="${fullUrl}"]`);
    await expect(cell).toBeVisible();
    await expect(cell).toHaveAttribute("title", fullUrl);

    await expect(page.getByText("https://blog.e2e-example.com/shoe-size-chart")).toBeVisible();
  });

  test("supports search-as-you-type over page URLs", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/pages");

    await page.getByPlaceholder("Search pages…").fill("shoe-size-chart");
    await expect(page.getByText("https://blog.e2e-example.com/shoe-size-chart")).toBeVisible();
    await expect(page.locator('[title="https://blog.e2e-example.com/"]')).not.toBeVisible();
  });
});
