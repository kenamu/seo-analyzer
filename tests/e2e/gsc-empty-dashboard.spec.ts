import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  E2E_SEEDED_DOMAIN_PROPERTY,
  clearGscDataFixture,
  ensureTestUser,
  seedGoogleConnectionFixture,
  selectPropertyFixture,
} from "./fixtures";

test.describe("GSC dashboard: no data imported yet", () => {
  test.beforeEach(async () => {
    const userId = await ensureTestUser();
    const { domainPropertyId } = await seedGoogleConnectionFixture(userId);
    await selectPropertyFixture(userId, domainPropertyId);
    await clearGscDataFixture(domainPropertyId);
  });

  test("shows the no-data state with an Import button, no metric cards", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard");

    await expect(page.getByText("No Search Console data has been imported yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Import data" })).toBeVisible();

    await expect(page.getByText(E2E_SEEDED_DOMAIN_PROPERTY, { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Clicks", { exact: true })).not.toBeVisible();
  });
});
