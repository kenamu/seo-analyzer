import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";
import {
  clearGscDataFixture,
  ensureTestUser,
  seedGoogleConnectionFixture,
  seedGscSyncFailureFixture,
  selectPropertyFixture,
} from "./fixtures";

test.describe("GSC dashboard: sync failure", () => {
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
    await seedGscSyncFailureFixture(userId, domainPropertyId, connectionId);
  });

  test("shows a sanitized error and a working Retry button, never stuck on Syncing", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard");

    await expect(page.getByText(/Last sync failed/)).toBeVisible();
    const retryButton = page.getByRole("button", { name: "Retry sync" });
    await expect(retryButton).toBeVisible();

    // The route returns 200 with a job that is already terminal ("failed")
    // -- exactly the case that previously left the UI stuck showing
    // "Syncing..." forever, since a synchronous sync's response job is
    // never actually "queued"/"running" once the request has returned.
    await page.route("**/api/gsc/sync", async (route) => {
      const now = new Date().toISOString();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          job: {
            id: "00000000-0000-4000-8000-000000000002",
            status: "failed",
            syncType: "manual",
            requestedStartDate: "2026-01-01",
            requestedEndDate: "2026-02-25",
            actualStartDate: null,
            actualEndDate: null,
            rowsProcessed: 0,
            dailyRows: 0,
            queryRows: 0,
            pageRows: 0,
            queryPageRows: 0,
            errorCode: "google_unavailable",
            errorMessage:
              "Google's Search Console API is temporarily unavailable. Please try again shortly.",
            startedAt: now,
            completedAt: now,
            createdAt: now,
          },
          alreadyActive: false,
        }),
      });
    });

    await retryButton.click();

    await expect(page.getByRole("button", { name: "Syncing…" })).not.toBeVisible();
    await expect(page.getByText(/Last sync failed/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry sync" })).toBeVisible();
  });
});
