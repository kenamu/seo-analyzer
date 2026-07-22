import "server-only";
import { OAuth2Client, type Credentials, type TokenPayload } from "google-auth-library";
import { env } from "@/lib/env.server";

export const SEARCH_CONSOLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/webmasters.readonly",
];

export const SEARCH_CONSOLE_READONLY_SCOPE =
  "https://www.googleapis.com/auth/webmasters.readonly";

export type VerifiedGoogleIdentity = {
  subject: string;
  email: string;
};

export function hasSearchConsoleReadonlyScope(scope: string | null | undefined): boolean {
  return new Set((scope ?? "").split(/\s+/).filter(Boolean)).has(SEARCH_CONSOLE_READONLY_SCOPE);
}

export function extractVerifiedGoogleIdentity(payload: TokenPayload | undefined): VerifiedGoogleIdentity {
  if (!payload?.sub) {
    throw new Error("Google ID token did not include a subject claim.");
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error("Google ID token did not include a verified email claim.");
  }
  return { subject: payload.sub, email: payload.email };
}

export function createOAuth2Client(): OAuth2Client {
  return new OAuth2Client(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI,
  );
}

export function buildAuthorizationUrl(state: string): string {
  const client = createOAuth2Client();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: SEARCH_CONSOLE_SCOPES,
    state,
  });
}

export async function exchangeCodeForTokens(code: string): Promise<Credentials> {
  const client = createOAuth2Client();
  const { tokens } = await client.getToken(code);
  return tokens;
}

/** Verifies the ID token's signature/audience and returns its immutable subject and verified email. */
export async function getVerifiedGoogleIdentityFromIdToken(
  idToken: string,
): Promise<VerifiedGoogleIdentity> {
  const client = createOAuth2Client();
  const ticket = await client.verifyIdToken({
    idToken,
    audience: env.GOOGLE_OAUTH_CLIENT_ID,
  });
  return extractVerifiedGoogleIdentity(ticket.getPayload());
}

export async function revokeGoogleToken(token: string): Promise<void> {
  const client = createOAuth2Client();
  await client.revokeToken(token);
}

export async function refreshAccessToken(refreshToken: string): Promise<Credentials> {
  const client = createOAuth2Client();
  client.setCredentials({ refresh_token: refreshToken });
  const { credentials } = await client.refreshAccessToken();
  return credentials;
}
