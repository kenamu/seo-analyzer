import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Stand-in for @supabase/ssr's createServerClient: reads a `test-auth`
// cookie via the *real* cookies.getAll() wiring that lib/supabase/middleware
// passes in, so this test exercises the actual cookie-forwarding code path,
// not just a hardcoded bypass.
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    options: { cookies: { getAll: () => { name: string; value: string }[] } },
  ) => ({
    auth: {
      getClaims: async () => {
        const authed = options.cookies.getAll().some((c) => c.name === "test-auth");
        return { data: authed ? { claims: { sub: "user-1" } } : null };
      },
    },
  }),
}));

const { proxy } = await import("@/proxy");

function request(path: string, { authed = false } = {}) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: authed ? { cookie: "test-auth=1" } : {},
  });
}

describe("proxy route protection", () => {
  it("redirects unauthenticated visitors away from /dashboard to /login with a next param", async () => {
    const response = await proxy(request("/dashboard"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/dashboard");
  });

  it("redirects unauthenticated visitors away from nested /dashboard/* routes", async () => {
    const response = await proxy(request("/dashboard/settings/integrations"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/dashboard/settings/integrations");
  });

  it("redirects unauthenticated visitors away from /onboarding/*", async () => {
    const response = await proxy(request("/onboarding/connect-google"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
  });

  it("does not redirect unauthenticated visitors on /login", async () => {
    const response = await proxy(request("/login"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not redirect authenticated visitors away from /dashboard", async () => {
    const response = await proxy(request("/dashboard", { authed: true }));
    expect(response.headers.get("location")).toBeNull();
  });

  it("redirects authenticated visitors away from /login to /dashboard", async () => {
    const response = await proxy(request("/login", { authed: true }));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/dashboard");
  });

  it("redirects authenticated visitors away from /signup to /dashboard", async () => {
    const response = await proxy(request("/signup", { authed: true }));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/dashboard");
  });

  it("leaves public routes untouched for authenticated visitors", async () => {
    const response = await proxy(request("/", { authed: true }));
    expect(response.headers.get("location")).toBeNull();
  });
});
