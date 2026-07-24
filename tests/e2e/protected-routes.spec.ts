import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";

test.describe("Protected route behavior", () => {
  test("redirects an unauthenticated visitor from /dashboard to /login with a next param", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  });

  test("redirects an unauthenticated visitor from a nested onboarding route to /login", async ({
    page,
  }) => {
    await page.goto("/onboarding/select-property");
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects an authenticated visitor away from /login", async ({ page }) => {
    await loginAsTestUser(page);
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("logging out returns the user to a logged-out state", async ({ page }) => {
    await loginAsTestUser(page);
    await page.goto("/dashboard/settings/integrations");
    const logoutButton = page.getByRole("button", { name: "Log out" });
    await logoutButton.click();
    await expect(page).toHaveURL(/\/login/);

    const authCookies = (await page.context().cookies()).filter((cookie) =>
      cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"));
    expect(authCookies).toEqual([]);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await page.reload();
    await expect(page).toHaveURL(/\/login/);
  });

  test("a fresh browser context does not inherit a prior test session", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
