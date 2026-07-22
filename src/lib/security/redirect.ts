/**
 * Only allow redirecting to a same-app relative path, never an absolute URL
 * or protocol-relative URL (`//evil.com`), which would otherwise let a
 * `?next=` query param send users off-site after login.
 */
export function getSafeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  if (next.includes("\\")) return fallback;
  try {
    const url = new URL(next, "http://localhost");
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
