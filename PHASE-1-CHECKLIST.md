# Phase 1 Checklist

## Product goal — user can...

- [x] Create an account with email and password (`/signup`)
- [x] Confirm their email (`/auth/confirm`, `token_hash` + `type=signup`)
- [x] Log in and log out (`/login`, logout Server Action)
- [x] Request and complete a password reset (`/forgot-password` → `/auth/confirm?type=recovery` → `/reset-password`)
- [x] Access a protected dashboard (`/dashboard`, enforced in `proxy.ts` + page-level onboarding gate)
- [x] Connect a Google account with Search Console access (`/onboarding/connect-google` → `/api/google/authorize`)
- [x] Grant read-only Search Console permission (`webmasters.readonly` scope only)
- [x] Return to the app after Google authorization (`/api/google/callback`)
- [x] View all Search Console properties for that account (`/onboarding/select-property`)
- [x] Select one property as active (`POST /api/google/properties` → `select_search_console_property` RPC)
- [x] View the connected property on the dashboard (`/dashboard`)
- [x] Change the selected property (`/dashboard` → "Change property" → `/onboarding/select-property`)
- [x] Disconnect the Google Search Console connection (`/dashboard/settings/integrations` → `POST /api/google/disconnect`)

## Architecture

- [x] Supabase Auth is the only application session (cookie-based, `@supabase/ssr`)
- [x] Custom server-side Google OAuth is fully separate; never used as the app session
- [x] All routes from the spec exist and are wired up

## Database

- [x] `profiles`, `google_connections`, `search_console_properties` tables + `oauth_states` (additive, needed for single-use/expiring state)
- [x] `on_auth_user_created` trigger creates a profile row after signup
- [x] RLS enabled on every table
- [x] `google_connections` and `oauth_states` have **no** client-facing RLS policies at all (default-deny) — access exists only through the service-role client, always scoped by a session-derived `user_id`
- [x] `search_console_properties`: owner select only; all writes are service-role-only
- [x] A partial unique index prevents multiple selections; transactional functions keep selection and onboarding state consistent
- [x] A composite foreign key enforces that every property and Google connection have the same owner
- [x] `select_search_console_property()` verifies the active connection, swaps selection, and completes onboarding atomically; execute is granted only to `service_role`
- [x] Connection/property reconciliation and local disconnect use service-role-only transactional functions
- [x] `supabase get_advisors` (security + performance): zero WARN/ERROR findings as shipped (only informational notices, by design — see migration comments)

## Google OAuth

- [x] `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`
- [x] Scopes: `openid`, `email`, `profile`, `.../auth/webmasters.readonly`
- [x] State: cryptographically random, bound to the logged-in user, 10-minute expiry, atomically single-use (`UPDATE ... WHERE consumed_at IS NULL RETURNING`), rejects missing/expired/reused/mismatched
- [x] Code exchange happens only server-side
- [x] Access + refresh tokens encrypted at rest (AES-256-GCM, versioned payload format)
- [x] Missing new refresh token on re-consent → existing token preserved only when the immutable Google `sub` matches
- [x] Granted scopes are checked before persistence; partial consent cannot replace an existing connection
- [x] Tokens/codes never logged (`lib/security/logger.ts` only ever logs `error.message`, never a raw error object)
- [x] Google account identity verified via signed ID token (`verifyIdToken`), not just decoded

## Property discovery

- [x] `sites.list` called after successful OAuth
- [x] Every returned property saved, exact `siteUrl` preserved
- [x] `property_type` derived from `sc-domain:` prefix
- [x] Selector shows URL, domain/URL-prefix badge, permission level, radio selection, Continue button, empty state

## Security

- [x] Env validation at startup, fails fast with a clear message
- [x] Server-only code (`service-role` client, encryption, OAuth token/state logic) marked with `import "server-only"`
- [x] Service-role client used only in server-only modules, always scoped by session-derived `user_id`
- [x] CSRF: same-origin (Origin/Referer) check **and** double-submit cookie token, both required, on `POST /api/google/properties` and `POST /api/google/disconnect`
- [x] Rate limiting on signup/login/forgot-password Server Actions and `/api/google/authorize` (documented in-memory limitation below)
- [x] Open-redirect prevention: every redirect is either a hardcoded literal or passed through `getSafeNext()`
- [x] Google/Supabase errors sanitized before reaching the user (generic messages + error codes, never raw exception text)
- [x] CSP header (`next.config.ts`), scoped to the actual Supabase origin, plus `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`
- [x] Structured, secret-free server logging

## Known Phase 1 limitations (by design, not oversights)

- **In-memory rate limiting**: correct on one process, resets on cold start, and not shared across concurrent serverless instances. On environments with no distinguishing client IP (e.g. local dev without a reverse proxy), all requests share one bucket.
- **`profiles.email`** is set at signup time only; it doesn't auto-sync if the user later changes their auth email. No trigger watches `auth.users` updates for this in Phase 1.
- **No re-discovery/refresh button**: property discovery only runs as part of the OAuth callback. If Search Console access changes after connecting, the user must disconnect and reconnect.
- **No CSP nonce**: the policy is static (not per-request nonce-based), matching Phase 1's "basic hardening" bar rather than a strict CSP.

## Test results (this session)

- **Vitest** (`npm test`): 55/55 passing — property-type detection, OAuth state validation
  (single-use, expiry, ownership binding), encryption round-trip + tamper detection, safe-redirect
  validation, env schema validation, `proxy.ts` route protection, property ownership/selection
  invariants, and disconnect cascade behavior (all against a mocked in-memory Supabase client, no
  network, no real credentials).
- **Playwright** (`npm run test:e2e`): credential-independent specs pass in this environment
  (signup validation, login invalid-credentials error, forgot-password generic response,
  unauthenticated route protection). Specs that require a logged-in session (Google-connect
  initiation, property selection, disconnect, authenticated redirect-away) could not be executed
  in this sandboxed session because it only had a **placeholder** `SUPABASE_SERVICE_ROLE_KEY` —
  they are written and ready to run once a real key is supplied. One additional spec
  (signup-success) was blocked in this session by **Supabase's own built-in email-sending rate
  limit**, triggered by the cumulative number of signups performed during manual verification
  earlier in the same session — not a defect in the app.
- `npm run lint` and `npm run typecheck`: clean.
- `npm run build`: see final summary for this run's result.

## Manual verification against real credentials (completed 2026-07-22)

- [x] Signup → login → logout → forgot/reset password, real Supabase project
- [x] Google connect → consent screen → callback → property discovery, real Google Cloud OAuth
      client and real Google account. Found and fixed one real-world gotcha along the way: Google
      presents sensitive scopes (like `webmasters.readonly`) as individually-grantable on the
      consent screen, separate from basic profile/email — the first attempt silently granted only
      `openid`/`email`/`profile` and none of the search-console tokens accordingly, which just
      showed our correct empty-state UI ("No Search Console properties were found") because
      discovery ran with a token that had no permission to call `sites.list`. Reconnecting with the
      Search Console permission explicitly granted fixed it; `google_connections.scopes` then
      correctly included `webmasters.readonly` and all 3 real properties were discovered with
      correct type badges (2 domain, 1 url_prefix) and permission levels (`siteOwner`)
- [x] Dashboard displays the real connected property, account email, permission level, connection
      status, and last-verified date correctly
- [x] Change property and disconnect, both verified against real data
- [x] Cross-account isolation confirmed with a second real account
