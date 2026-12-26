type Entry = { count: number; resetAt: number };
const requests = new Map<string, Entry>();

/** A small per-process safeguard for expensive generation endpoints. */
export function allowRequest(key: string, limit = 8, windowMs = 60 * 60 * 1000) {
  const now = Date.now();
  const existing = requests.get(key);
  if (!existing || existing.resetAt <= now) {
    requests.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}
