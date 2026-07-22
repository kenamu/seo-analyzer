const GOOGLE_CONNECT_ERROR_MESSAGES: Record<string, string> = {
  google_denied: "You declined Google's permission request. You can try again anytime.",
  state_invalid: "That connection attempt expired or was already used. Please try again.",
  state_mismatch: "That connection attempt doesn't match your session. Please try again.",
  token_exchange_failed: "We couldn't complete the connection with Google. Please try again.",
  no_refresh_token:
    "Google didn't grant offline access. Please try again and accept all requested permissions.",
  identity_verification_failed: "We couldn't verify the connected Google account. Please try again.",
  connection_save_failed: "We couldn't save your Google connection. Please try again.",
  connect_failed: "Something went wrong connecting your Google account. Please try again.",
  rate_limited: "Too many attempts. Please wait a minute and try again.",
};

export function getGoogleConnectErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return GOOGLE_CONNECT_ERROR_MESSAGES[code] ?? GOOGLE_CONNECT_ERROR_MESSAGES.connect_failed;
}
