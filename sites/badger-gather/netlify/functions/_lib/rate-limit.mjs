// Basic abuse control for the invoice lookup: a fixed-window counter per
// key (caller IP + invoice number). In-memory and per-process — enough to
// slow guessing at invoice numbers; it is not a security boundary, and the
// lookup's not-found answer never reveals which field failed.
const buckets = new Map();

export function allowLookup(key, env = process.env, now = Date.now()) {
  const limit = Number(env.LOOKUP_RATE_LIMIT || 10);
  const windowMs = 10 * 60 * 1000;
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

export function resetRateLimits() {
  buckets.clear();
}
