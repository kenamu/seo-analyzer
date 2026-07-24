import "server-only";
import { z } from "zod";

const rawEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1),
  GOOGLE_OAUTH_REDIRECT_URI: z.url(),
  GOOGLE_TOKEN_ENCRYPTION_KEY: z.string().refine((value) => {
    try {
      return Buffer.from(value, "base64").length === 32;
    } catch {
      return false;
    }
  }, "GOOGLE_TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded (e.g. `openssl rand -base64 32`)"),
  // Search Console data is only final after Google's own processing delay.
  // Bounded well below a year to catch obvious misconfiguration.
  GSC_DATA_DELAY_DAYS: z.coerce.number().int().min(0).max(30).default(3),
  GSC_WORKER_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32).optional(),
  GSC_SYNC_LEASE_SECONDS: z.coerce.number().int().min(90).max(3600).default(120),
  GSC_SYNC_HEARTBEAT_SECONDS: z.coerce.number().int().min(5).max(30).default(30),
  GSC_SYNC_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  GSC_SYNC_RETRY_BASE_SECONDS: z.coerce.number().int().min(1).max(3600).default(30),
  GSC_SYNC_RETRY_MAX_SECONDS: z.coerce.number().int().min(1).max(86400).default(1800),
  GSC_SYNC_MAX_PAGES_PER_RUN: z.coerce.number().int().min(1).max(20).default(2),
  GSC_SYNC_MAX_RUN_SECONDS: z.coerce.number().int().min(5).max(50).default(45),
  GSC_SYNC_COOLDOWN_SECONDS: z.coerce.number().int().min(0).max(86400).default(300),
});

export const envSchema = rawEnvSchema.superRefine((value, context) => {
  if (value.GSC_SYNC_HEARTBEAT_SECONDS * 3 > value.GSC_SYNC_LEASE_SECONDS) {
    context.addIssue({
      code: "custom",
      path: ["GSC_SYNC_HEARTBEAT_SECONDS"],
      message: "must be no more than one third of GSC_SYNC_LEASE_SECONDS",
    });
  }
  if (value.GSC_SYNC_MAX_RUN_SECONDS + 30 > value.GSC_SYNC_LEASE_SECONDS) {
    context.addIssue({
      code: "custom",
      path: ["GSC_SYNC_MAX_RUN_SECONDS"],
      message: "must leave at least 30 seconds of lease safety margin",
    });
  }
  if (value.GSC_SYNC_RETRY_BASE_SECONDS > value.GSC_SYNC_RETRY_MAX_SECONDS) {
    context.addIssue({
      code: "custom",
      path: ["GSC_SYNC_RETRY_BASE_SECONDS"],
      message: "must not exceed GSC_SYNC_RETRY_MAX_SECONDS",
    });
  }
});

export function formatEnvIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
}

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration. Check your .env.local against .env.example:\n${formatEnvIssues(parsed.error)}`,
    );
  }
  return parsed.data;
}

export const env = loadEnv();
