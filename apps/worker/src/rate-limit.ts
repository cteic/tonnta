/** The slice of KV the per-IP limiter uses. */
export interface RateLimitStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

export interface RateLimit {
  /** Names the route in the stored key, so two routes never share a count. */
  scope: string;
  /** Requests allowed per IP inside one window. */
  limit: number;
  windowSeconds: number;
}

/**
 * Counts this request against its IP and says whether the IP is over the
 * limit. A refused request is not counted, so the window ends on time.
 */
export async function isRateLimited(
  request: Request,
  store: RateLimitStore,
  { scope, limit, windowSeconds }: RateLimit
): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const key = `rl:${scope}:${ip}`;
  const seen = Number((await store.get(key)) ?? '0');
  if (seen >= limit) return true;
  await store.put(key, String(seen + 1), { expirationTtl: windowSeconds });
  return false;
}
