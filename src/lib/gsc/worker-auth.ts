import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env.server";

export function isAuthorizedWorkerRequest(request: Request): boolean {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const supplied = createHash("sha256").update(authorization.slice(7)).digest();
  const expectedSecrets = [env.GSC_WORKER_SECRET, env.CRON_SECRET].filter(
    (value): value is string => Boolean(value),
  );
  let authorized = false;
  for (const secret of expectedSecrets) {
    const expected = createHash("sha256").update(secret).digest();
    authorized = timingSafeEqual(supplied, expected) || authorized;
  }
  return authorized;
}
