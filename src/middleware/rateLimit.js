const MAX_TRACKED_CLIENTS = 5000;

/**
 * Fixed-window, in-memory rate limiter keyed by client id.
 * @param {{windowMs:number, max:number, now?:()=>number}} options
 * @returns {(key:string) => {allowed:boolean, retryAfterSec:number}}
 */
export function createRateLimiter({ windowMs, max, now = Date.now }) {
  const hits = new Map();

  return function check(key) {
    const time = now();
    if (hits.size > MAX_TRACKED_CLIENTS) {
      for (const [k, v] of hits) if (v.resetAt <= time) hits.delete(k);
    }
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= time) {
      entry = { count: 0, resetAt: time + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    return {
      allowed: entry.count <= max,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - time) / 1000)),
    };
  };
}

/**
 * Client identifier for rate limiting. Behind a trusted proxy (set TRUST_PROXY=1,
 * for example on Cloud Run) use the last X-Forwarded-For entry, which the proxy added itself.
 * @param {import('node:http').IncomingMessage} req
 * @param {boolean} trustProxy
 * @returns {string}
 */
export function clientKey(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (forwarded.length) return forwarded[forwarded.length - 1];
  }
  return req.socket.remoteAddress ?? 'unknown';
}
