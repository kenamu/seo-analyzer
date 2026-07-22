import "server-only";
import { OAuth2Client, type Credentials } from "google-auth-library";
import { env } from "@/lib/env.server";

export const SEARCH_CONSOLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/webmasters.readonly",
];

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

/** Verifies the ID token's signature and audience, returning the account's verified email. */
export async function getVerifiedEmailFromIdToken(idToken: string): Promise<string> {
  const client = createOAuth2Client();
  const ticket = await client.verifyIdToken({
    idToken,
    audience: env.GOOGLE_OAUTH_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload?.email) {
    throw new Error("Google ID token did not include an email claim.");
  }
  return payload.email;
}

export async function refreshAccessToken(refreshToken: string): Promise<Credentials> {
  const client = createOAuth2Client();
  client.setCredentials({ refresh_token: refreshToken });
  const { credentials } = await client.refreshAccessToken();
  return credentials;
}
