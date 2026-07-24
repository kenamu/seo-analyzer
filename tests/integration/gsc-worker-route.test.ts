import { beforeEach, describe, expect, it, vi } from "vitest";

const runWorkerInvocation = vi.fn();
const isAuthorizedWorkerRequest = vi.fn();

vi.mock("@/lib/gsc/worker-service", () => ({ runWorkerInvocation }));
vi.mock("@/lib/gsc/worker-auth", () => ({ isAuthorizedWorkerRequest }));

const { GET, POST } = await import("@/app/api/internal/gsc-worker/route");

describe("trusted GSC worker route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAuthorizedWorkerRequest.mockReturnValue(true);
    runWorkerInvocation.mockResolvedValue({ outcome: "idle", pagesProcessed: 0 });
  });

  it.each([
    ["GET", GET],
    ["POST", POST],
  ])("supports authorized %s scheduler invocations", async (method, handler) => {
    const response = await handler(new Request("http://local/api/internal/gsc-worker", { method }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "idle", pagesProcessed: 0 });
    expect(runWorkerInvocation).toHaveBeenCalledOnce();
  });

  it.each([
    ["GET", GET],
    ["POST", POST],
  ])("rejects unauthorized %s scheduler invocations", async (method, handler) => {
    isAuthorizedWorkerRequest.mockReturnValue(false);
    const response = await handler(new Request("http://local/api/internal/gsc-worker", { method }));
    expect(response.status).toBe(401);
    expect(runWorkerInvocation).not.toHaveBeenCalled();
  });

  it("returns a sanitized lease-lost worker outcome", async () => {
    runWorkerInvocation.mockResolvedValue({
      outcome: "lease_lost",
      jobId: "job-id",
      pagesProcessed: 1,
      status: "lease_lost",
    });
    const response = await POST(new Request("http://local/api/internal/gsc-worker", { method: "POST" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      outcome: "lease_lost",
      jobId: "job-id",
      pagesProcessed: 1,
      status: "lease_lost",
    });
  });
});
