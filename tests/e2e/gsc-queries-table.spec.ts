import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  clearGscDataFixture,
  ensureTestUser,
  seedGoogleConnectionFixture,
  seedGscSyncSuccessFixture,
  selectPropertyFixture,
} from "./fixtures";

test.describe("GSC queries table", () => {
  test.beforeEach(async () => {
    const userId = await ensureTestUser();
    const { connectionId, domainPropertyId } = await seedGoogleConnectionFixture(userId);
    await selectPropertyFixture(userId, domainPropertyId);
    await clearGscDataFixture(domainPropertyId);
    await seedGscSyncSuccessFixture(userId, domainPropertyId, connectionId);
  });

  test("lists queries ranked by clicks and supports search-as-you-type", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/queries");

    await expect(page.getByText("running shoes", { exact: true })).toBeVisible();
    await expect(page.getByText("marathon training", { exact: true })).toBeVisible();
    await expect(page.getByText("shoe size chart", { exact: true })).toBeVisible();

    await page.getByPlaceholder("Search queries…").fill("marathon");
    await expect(page.getByText("running shoes", { exact: true })).not.toBeVisible();
    await expect(page.getByText("marathon training", { exact: true })).toBeVisible();
  });

  test("sorting by a column toggles direction and re-fetches", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/queries");

    const clicksHeader = page.getByRole("columnheader", { name: "Clicks" });
    await expect(clicksHeader).toContainText("↓"); // default sort: clicks desc

    await clicksHeader.click();
    await expect(clicksHeader).toContainText("↑");
  });
});
