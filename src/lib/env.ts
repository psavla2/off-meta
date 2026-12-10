/** Returns true if real external services (Neon, Upstash) are configured */
export function hasExternalServices(): boolean {
  return !!(process.env.DATABASE_URL && process.env.UPSTASH_REDIS_REST_URL);
}

/**
 * Read a required server secret from process.env.
 * In production, fails closed (throws) if missing or shorter than `minProdLength`.
 * In development/test, falls back to `devFallback`.
 */
export function requireSecret(
  envName: string,
  devFallback: string,
  minProdLength = 16
): string {
  const val = process.env[envName];
  if (val && val.length > 0) {
    if (process.env.NODE_ENV === "production" && val.length < minProdLength) {
      throw new Error(
        `Environment variable ${envName} must be at least ${minProdLength} characters in production`
      );
    }
    return val;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      `Missing required environment variable ${envName} in production`
    );
  }

  return devFallback;
}

/** Extract best-effort client IP from request headers for rate limiting */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
