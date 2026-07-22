import "server-only";
import { google } from "googleapis";

/** Builds a Search Console API client authenticated with an already-valid access token. */
export function createSearchConsoleClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.searchconsole({ version: "v1", auth });
}
