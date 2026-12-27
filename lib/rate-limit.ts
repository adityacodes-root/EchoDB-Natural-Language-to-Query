type RateLimitBucket = {
  timestamps: number[];
};

type RateLimitConfig = {
  windowMs: number;
  maxRequests: number;
};

const buckets = new Map<string, RateLimitBucket>();
const MAX_BUCKETS = 5000;

export function getRateLimitConfig(scope: "query" | "chat" | "meta"): RateLimitConfig {
  const envPerMin = Number(process.env.RATE_LIMIT_PER_MINUTE);
  const basePerMin =
    Number.isFinite(envPerMin) && envPerMin > 0 ? Math.floor(envPerMin) : 15;

  if (scope === "chat") {
    return { windowMs: 60_000, maxRequests: Math.max(5, Math.min(basePerMin, 10)) };
  }
  if (scope === "meta") {
    return { windowMs: 60_000, maxRequests: Math.max(10, basePerMin * 2) };
  }
  return { windowMs: 60_000, maxRequests: basePerMin };
}

export function checkRateLimit(
  clientKey: string,
  scope: "query" | "chat" | "meta",
  now = Date.now(),
): { ok: true; remaining: number } | { ok: false; retryAfterSeconds: number } {
  const config = getRateLimitConfig(scope);
  const key = `${scope}:${clientKey}`;
  const cutoff = now - config.windowMs;

  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) {
      buckets.forEach((existingBucket, existingKey) => {
        if (existingBucket.timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(existingKey);
        }
      });
      if (buckets.size >= MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= config.maxRequests) {
    const oldestInWindow = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + config.windowMs - now) / 1000),
    );
    return { ok: false, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  return { ok: true, remaining: config.maxRequests - bucket.timestamps.length };
}

export function extractClientIp(headerSource: {
  get(name: string): string | null;
}): string {
  const forwarded = headerSource.get("x-forwarded-for");
  if (forwarded) {
    // ALB appends the real client IP last; earlier entries can be spoofed.
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return headerSource.get("x-real-ip")?.trim() || "local";
}

export function resetRateLimitsForTest() {
  buckets.clear();
}
