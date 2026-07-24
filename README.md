# SEO Analyzer (Phase 2)

A SEO analytics SaaS with account authentication, a separate encrypted Google Search Console
connection, and durable Search Analytics ingestion/reporting. The user-facing sync request only
queues work; bounded imports run through a trusted database-backed worker endpoint.

## Architecture

- **Application session**: Supabase Auth via `@supabase/ssr`, cookie-based. This is the only
  thing that authenticates a request to this app.
- **Google Search Console access**: a completely separate, custom server-side OAuth 2.0 flow.
  Google's access/refresh tokens are encrypted at rest and only ever touched by server-side code
  using the Supabase **service-role** client. They are never used as, or influence, the app
  session, and never reach the browser.

```
src/
  proxy.ts                     # session refresh + route protection (Next.js 16 "proxy", formerly middleware)
  app/
    (auth)/                    # signup, login, forgot/reset password pages + Server Actions
    auth/confirm/, auth/callback/   # Supabase email-link and PKCE code handlers
    dashboard/                  # protected dashboard + settings/integrations
    onboarding/                 # connect-google, select-property
    api/google/                 # authorize, callback, properties, disconnect route handlers
  lib/
    supabase/                   # browser / server / middleware / service-role clients
    google/                     # OAuth, token encryption/refresh, Search Console client, state
    security/                   # encryption, CSRF, rate-limit, safe-redirect, structured logging
    validation/                 # Zod schemas
supabase/migrations/            # numbered SQL migrations (schema, RLS, functions)
tests/
  unit/                         # Vitest: pure logic
  integration/                  # Vitest: route handlers + proxy, with a mocked Supabase client
  e2e/                          # Playwright: real browser, mocked Google endpoints
```

## Environment variables

Copy `.env.example` to `.env.local` and fill in every value. See inline comments in that file for
where each one comes from. Never commit `.env.local`.

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public. Supabase project settings → API. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret.** Server-only. Never expose to the browser. |
| `NEXT_PUBLIC_APP_URL` | Must match whatever origin/port you actually run on (used to build OAuth redirect URIs and validate CSRF origin). |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | From a Google Cloud **Web application** OAuth client. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Must exactly match an Authorized redirect URI on that OAuth client. |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | 32 random bytes, base64. Generate with `openssl rand -base64 32`. |

The app validates all of these at startup (`src/lib/env.server.ts`) and fails fast with a clear
message if anything is missing or malformed.

## Supabase setup

1. Create a Supabase project (or use the Supabase MCP tools, if available, to do this for you).
2. Apply the migrations in `supabase/migrations/` in order, either via the Supabase CLI
   (`supabase db push`) or the Supabase MCP `apply_migration` tool.
3. Copy the project URL and anon/publishable key into `.env.local`.
4. Copy the **service_role** secret key (Project Settings → API) into `.env.local`. Never expose
   this key to the browser or commit it.
5. **Email templates** (Authentication → Email Templates): this app expects `token_hash`-style
   confirmation links, handled by `/auth/confirm`. Update the "Confirm signup" and "Reset
   Password" templates' links to:
   ```
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/onboarding/connect-google
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password
   ```
   (`/auth/callback` exists alongside this for PKCE `code`-based flows — e.g. if you later add
   Supabase-mediated OAuth sign-in — but isn't used by the default email templates above.)
6. Run `get_advisors` (security + performance) after any schema change and resolve anything above
   INFO level. As shipped, the schema has zero WARN/ERROR findings.

## Google Cloud setup

1. Create (or use) a Google Cloud project. Enable the **Google Search Console API**.
2. Create an OAuth 2.0 Client ID of type **Web application**.
3. Add an Authorized redirect URI matching `GOOGLE_OAUTH_REDIRECT_URI` exactly, e.g.
   `http://localhost:3000/api/google/callback` for local dev, and your production URL's
   equivalent for deployment.
4. Under OAuth consent screen, add the scope `.../auth/webmasters.readonly` (plus the default
   `openid`, `email`, `profile` scopes).
5. While the app is in "Testing" publishing status, add every Google account you'll test with as
   a test user, or the consent screen will reject them.
6. Copy the Client ID and Client Secret into `.env.local`.

## Local development

```bash
npm install
npm run dev
```

Visit `http://localhost:3000` (or whatever port you actually run on — keep `NEXT_PUBLIC_APP_URL`
and `GOOGLE_OAUTH_REDIRECT_URI` in sync with it).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Production build. |
| `npm start` | Run the production build. |
| `npm run lint` | ESLint. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | Vitest unit + integration tests (mocked Supabase client, no network, no real credentials needed). |
| `npm run test:db` | Applies every migration to disposable PostgreSQL 16 and runs real grants, RLS, ownership, transaction, and reconciliation tests. Requires Docker. |
| `npm run test:e2e` | Playwright e2e tests. Requires a running dev server and a **real** `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` for the login-dependent specs (see below) — Google itself is always mocked, never called for real. |

### About the e2e test fixtures

`tests/e2e/global-setup.ts` and `tests/e2e/fixtures.ts` create a dedicated confirmed test user
and seed a **fake** Google connection + two fake Search Console properties directly via the
service-role client, so the property-selection and disconnect specs never call the real Google
API. This needs a real `SUPABASE_SERVICE_ROLE_KEY`; without one, those specs (and any spec that
needs to log in) fail at setup with a clear warning, while the credential-independent specs
(signup/login/forgot-password validation, unauthenticated route protection) still run normally.

## Deploying to Vercel

1. Push this repo to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Add every variable from `.env.example` in Vercel's Project Settings → Environment Variables,
   using your production Supabase project and a production Google OAuth client (with a
   `GOOGLE_OAUTH_REDIRECT_URI` matching your production domain).
3. Set `NEXT_PUBLIC_APP_URL` to your production URL.
4. Deploy. Run the Supabase migrations against your production project before or during rollout.
5. On Vercel Pro/Enterprise, set `CRON_SECRET`; the committed one-minute Vercel Cron invokes
   `GET /api/internal/gsc-worker` with that bearer secret. External/manual schedulers may use
   GET or POST with `GSC_WORKER_SECRET`. See [the Phase 2 operations runbook](docs/phase2-operations.md).

## Known Phase 1 limitations

See `PHASE-1-CHECKLIST.md` for the full list. The two worth knowing up front:

- **Rate limiting is in-memory**, correct on a single Node process but not correctness-guaranteed
  across multiple concurrent serverless instances (each has separate memory and resets on cold
  start). On platforms without a distinguishing client IP per request (e.g. plain local dev),
  all requests can share one bucket.
- Google Search Console **data ingestion and analysis are Phase 2** — this phase only gets you to
  a selected, connected property.

## Troubleshooting

- **"Invalid environment configuration" at startup**: check the printed list against
  `.env.example`; something is missing or malformed (commonly the encryption key not being
  exactly 32 bytes when base64-decoded).
- **Google consent screen says the app is blocked / access denied**: your Google Cloud OAuth
  consent screen is still in "Testing" mode and the account you're using isn't listed as a test
  user — add it under OAuth consent screen → Test users.
- **Email confirmation / password reset links 404 or show "link invalid"**: check the Supabase
  email template URLs match the `/auth/confirm?token_hash=...&type=...` format documented above,
  and that `NEXT_PUBLIC_APP_URL` matches the origin you're actually running on.
- **`/api/google/callback` redirects back to integrations with an error code**: the code maps to
  a specific failure (expired/reused state, Google denied consent, no refresh token granted,
  etc.) — see `src/lib/google/error-messages.ts` for the full list and their causes.
- **Playwright e2e login-dependent specs fail immediately**: you need a real
  `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` for `tests/e2e/global-setup.ts` to create the test
  user — see "About the e2e test fixtures" above.
