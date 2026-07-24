import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  clearGscDataFixture,
  ensureTestUser,
  seedGoogleConnectionFixture,
  seedGscSyncSuccessFixture,
  selectPropertyFixture,
} from "./fixtures";

test.describe("GSC dashboard: sync flow", () => {
  let userId: string;
  let connectionId: string;
  let domainPropertyId: string;

  test.beforeEach(async () => {
    userId = await ensureTestUser();
    const seeded = await seedGoogleConnectionFixture(userId);
    connectionId = seeded.connectionId;
    domainPropertyId = seeded.domainPropertyId;
    await selectPropertyFixture(userId, domainPropertyId);
    await clearGscDataFixture(domainPropertyId);
  });

  test("queues an import, polls durable status, then shows published metric cards", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard");

    const now = new Date().toISOString();
    const queuedJob = {
      id: "00000000-0000-4000-8000-000000000001", status: "queued", syncType: "initial",
      requestedStartDate: "2026-01-01", requestedEndDate: "2026-02-25",
      actualStartDate: null, actualEndDate: null, rowsProcessed: 0, dailyRows: 0,
      queryRows: 0, pageRows: 0, queryPageRows: 0, errorCode: null, errorMessage: null,
      startedAt: null, completedAt: null, createdAt: now, currentDataset: null,
      currentStartRow: 0, currentStage: "queued", pagesProcessed: 0, heartbeatAt: null,
      nextAttemptAt: now, attemptCount: 0, maxAttempts: 5, publishedAt: null, retryable: false,
    };

    // The browser never calls Google. The POST only queues; a trusted worker
    // is represented by the deterministic status fixture below.
    await page.route("**/api/gsc/sync", async (route) => {
      const request = route.request();
      expect(request.method()).toBe("POST");
      expect(request.headers()["x-csrf-token"]).toBeTruthy();

      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ job: queuedJob, alreadyActive: false }),
      });
    });
    let statusPoll = 0;
    await page.route("**/api/gsc/sync-status", async (route) => {
      statusPoll += 1;
      if (statusPoll === 1) {
        const retrying = { ...queuedJob, status: "retry_wait", currentStage: "retry_wait",
          nextAttemptAt: new Date(Date.now() + 1_000).toISOString(), retryable: true };
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
          active: retrying, lastSucceeded: null, lastFailed: null, initialImportRequired: false,
        }) });
        return;
      }
      if (statusPoll === 2) {
        const publishing = { ...queuedJob, status: "publishing", currentStage: "publishing",
          rowsProcessed: 8, pagesProcessed: 4 };
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
          active: publishing, lastSucceeded: null, lastFailed: null, initialImportRequired: false,
        }) });
        return;
      }
      await seedGscSyncSuccessFixture(userId, domainPropertyId, connectionId);
      const succeeded = { ...queuedJob, status: "succeeded", syncType: "initial", rowsProcessed: 8,
        dailyRows: 2, queryRows: 3, pageRows: 3, completedAt: now, publishedAt: now,
        currentStage: "succeeded" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        active: null, lastSucceeded: succeeded, lastFailed: null, initialImportRequired: false,
      }) });
    });

    await page.getByRole("button", { name: "Import data" }).click();

    await expect(page.getByText("Queued for import…")).toBeVisible();
    await expect(page.getByText(/Retrying after/)).toBeVisible({ timeout: 6_000 });
    await expect(page.getByText("Publishing the completed snapshot…")).toBeVisible({ timeout: 6_000 });
    await expect(page.getByRole("button", { name: "Syncing…" })).not.toBeVisible({ timeout: 6_000 });
    await expect(page.getByText(/Last synced/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Refresh data" })).toBeVisible();

    // The "recent" fixture row falls in the current 28-day period (40
    // clicks); the "older" row falls in the comparison period (20 clicks) --
    // buildOverview sums only the current period. Scope to the nearest card
    // ancestor of the "Clicks" title itself: both the outer Performance card
    // and the chart's own axis ticks can also contain the text "40".
    const clicksCard = page
      .getByText("Clicks", { exact: true })
      .locator("xpath=ancestor::*[@data-slot='card'][1]");
    await expect(clicksCard.getByText("40", { exact: true })).toBeVisible();
  });
});
