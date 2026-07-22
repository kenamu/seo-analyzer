import "server-only";

export class GoogleRefreshTokenPolicyError extends Error {
  constructor(
    readonly code: "no_refresh_token" | "refresh_token_account_mismatch",
  ) {
    super(code);
  }
}

export type ExistingGoogleIdentity = {
  googleSubject: string | null;
  encryptedRefreshToken: string;
} | null;

export type RefreshTokenChoice =
  | { kind: "new"; refreshToken: string }
  | { kind: "preserved"; encryptedRefreshToken: string };

export function chooseRefreshToken(
  newRefreshToken: string | null | undefined,
  newGoogleSubject: string,
  existing: ExistingGoogleIdentity,
): RefreshTokenChoice {
  if (newRefreshToken) {
    return { kind: "new", refreshToken: newRefreshToken };
  }
  if (!existing) {
    throw new GoogleRefreshTokenPolicyError("no_refresh_token");
  }
  if (!existing.googleSubject || existing.googleSubject !== newGoogleSubject) {
    throw new GoogleRefreshTokenPolicyError("refresh_token_account_mismatch");
  }
  return { kind: "preserved", encryptedRefreshToken: existing.encryptedRefreshToken };
}
