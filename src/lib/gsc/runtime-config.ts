import "server-only";
import { env } from "@/lib/env.server";

export const GSC_LEASE_SAFETY_SECONDS = 30;
export const GSC_PUBLICATION_SAFETY_SECONDS = 45;

export type GscRuntimeConfig = {
  leaseSeconds: number;
  heartbeatSeconds: number;
  maxRunSeconds: number;
  maxPagesPerRun: number;
  publicationSafetySeconds: number;
};

export function getGscRuntimeConfig(): GscRuntimeConfig {
  return {
    leaseSeconds: env.GSC_SYNC_LEASE_SECONDS,
    heartbeatSeconds: env.GSC_SYNC_HEARTBEAT_SECONDS,
    maxRunSeconds: env.GSC_SYNC_MAX_RUN_SECONDS,
    maxPagesPerRun: env.GSC_SYNC_MAX_PAGES_PER_RUN,
    publicationSafetySeconds: GSC_PUBLICATION_SAFETY_SECONDS,
  };
}
