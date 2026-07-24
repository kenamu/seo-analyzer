// Baseline, schema-valid dummy env vars so any module that imports
// env.server.ts (directly or transitively) can load without throwing.
// Individual tests that need to exercise validation failures use
// `envSchema` directly instead of mutating process.env.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://test-project.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY ??= "test-service-role-key";
process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000";
process.env.GOOGLE_OAUTH_CLIENT_ID ??= "test-client-id";
process.env.GOOGLE_OAUTH_CLIENT_SECRET ??= "test-client-secret";
process.env.GOOGLE_OAUTH_REDIRECT_URI ??= "http://localhost:3000/api/google/callback";
process.env.GOOGLE_TOKEN_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.GSC_WORKER_SECRET ??= "test-worker-secret-with-at-least-32-characters";
