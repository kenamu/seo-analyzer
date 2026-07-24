import { describe, expect, it } from "vitest";
import { env } from "@/lib/env.server";
import { isAuthorizedWorkerRequest } from "@/lib/gsc/worker-auth";

describe("worker endpoint authentication", () => {
  it("accepts only the exact server-side bearer secret", () => {
    expect(isAuthorizedWorkerRequest(new Request("http://local", { headers: { authorization: `Bearer ${env.GSC_WORKER_SECRET}` } }))).toBe(true);
    expect(isAuthorizedWorkerRequest(new Request("http://local", { headers: { authorization: "Bearer wrong" } }))).toBe(false);
    expect(isAuthorizedWorkerRequest(new Request("http://local"))).toBe(false);
  });

  it("rejects query-string secrets", () => {
    expect(isAuthorizedWorkerRequest(
      new Request(`http://local?secret=${encodeURIComponent(env.GSC_WORKER_SECRET)}`),
    )).toBe(false);
  });
});
