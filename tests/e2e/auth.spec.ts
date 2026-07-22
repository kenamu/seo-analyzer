import { expect, test } from "@playwright/test";

test.describe("Signup form", () => {
  test("shows an inline error when passwords don't match", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Full name").fill("New User");
    await page.getByLabel("Email", { exact: true }).fill(`new-user-${Date.now()}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("ValidPassword123");
    await page.getByLabel("Confirm password").fill("DifferentPassword123");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText("Passwords do not match.")).toBeVisible();
  });

  test("submits successfully and shows the check-your-email confirmation", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Full name").fill("New User");
    await page.getByLabel("Email", { exact: true }).fill(`new-user-${Date.now()}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("ValidPassword123");
    await page.getByLabel("Confirm password").fill("ValidPassword123");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText("Check your email", { exact: true })).toBeVisible();
  });
});

test.describe("Login form", () => {
  test("shows a generic error for invalid credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nonexistent-user@example.com");
    await page.getByLabel("Password").fill("WrongPassword123");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page.getByText("Invalid email or password.")).toBeVisible();
  });
});

test.describe("Forgot password form", () => {
  test("shows a generic success message regardless of whether the email exists", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("whoever@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();

    await expect(page.getByText("Check your email", { exact: true })).toBeVisible();
    await expect(
      page.getByText("If an account exists for that email, we've sent a password reset link."),
    ).toBeVisible();
  });
});
