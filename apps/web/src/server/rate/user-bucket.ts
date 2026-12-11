// The per-user API limit (accounts plan, Task A4; design § Limits): a token
// bucket of 300 requests a minute, refilled continuously, in memory (Pocket
// is one web process). withViewer takes one token per request and answers
// 429 `rate_limited` when the bucket is empty.
export const USER_BUCKET_CAPACITY = 300;
const WINDOW_MS = 60 * 1000;

// Kept in thousandths of a token so the refill stays in whole numbers.
const UNIT = 1000;
const FULL = USER_BUCKET_CAPACITY * UNIT;
const REFILL_PER_MS = FULL / WINDOW_MS; // 5

type Bucket = { units: number; at: number };
const buckets = new Map<string, Bucket>();

/** Seconds until the next token, for `Retry-After` once a bucket is empty. */
export const USER_BUCKET_RETRY_SECONDS = Math.ceil(UNIT / REFILL_PER_MS / 1000);

/** Takes one request's token from the user's bucket; false when it's empty. */
export function takeToken(userId: string, now: number = Date.now()): boolean {
  const bucket = buckets.get(userId) ?? { units: FULL, at: now };
  const elapsed = Math.max(0, now - bucket.at);
  bucket.units = Math.min(FULL, bucket.units + elapsed * REFILL_PER_MS);
  bucket.at = Math.max(bucket.at, now);
  const ok = bucket.units >= UNIT;
  if (ok) bucket.units -= UNIT;
  buckets.set(userId, bucket);
  return ok;
}

/** Tests only: every bucket full again. */
export function resetUserBuckets(): void {
  buckets.clear();
}
