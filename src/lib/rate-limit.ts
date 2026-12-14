const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Lightweight sliding-window rate limiter per IP (protects free-tier DB from spam bursts).
 */
export function checkRateLimit(
  key: string,
  maxRequests = 15,
  windowMs = 60_000,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now >= entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    // Occasional cleanup to prevent unbounded map growth
    if (buckets.size > 500) {
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
