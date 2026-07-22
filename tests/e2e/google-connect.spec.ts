import { expect, test } from "@playwright/test";
import { loginAsTestUser } from "./helpers";

test.describe("Google connection button initiation", () => {
  test("clicking Connect Google account redirects to Google's consent screen with the expected params", async ({
    page,
  }) => {
    await loginAsTestUser(page);
    // /onboarding/connect-google always renders the connect CTA (it's gated
    // on onboarding_completed, not on whether a connection row exists), so
    // it works regardless of the seeded fixture's connection state.
    await page.goto("/onboarding/connect-google");

    // Never hit the real Google servers -- intercept and stub the consent
    // screen so this test needs no real Google credentials.
    await page.route("https://accounts.google.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<html>mock consent</html>" }),
    );

    const [request] = await Promise.all([
      page.waitForRequest((req) => req.url().includes("accounts.google.com")),
      page.getByRole("link", { name: "Connect Google account" }).click(),
    ]);

    const url = new URL(request.url());
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("include_granted_scopes")).toBe("true");
    expect(url.searchParams.get("scope") ?? "").toContain("webmasters.readonly");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("client_id")).toBeTruthy();
    expect(url.searchParams.get("redirect_uri")).toBeTruthy();
  });
});
