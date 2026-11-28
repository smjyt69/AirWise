import { CACHE } from '../config/constants.js';

/**
 * Small in-memory TTL cache with a size cap (oldest entry evicted first).
 */
export class TtlCache {
  /**
   * @param {{maxEntries?:number, now?:()=>number}} [options]
   */
  constructor({ maxEntries = CACHE.maxEntries, now = Date.now } = {}) {
    this.maxEntries = maxEntries;
    this.now = now;
    this.store = new Map();
  }

  /**
   * @param {string} key
   * @returns {*} the cached value, or undefined if missing or expired
   */
  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /**
   * @param {string} key
   * @param {*} value
   * @param {number} ttlMs
   */
  set(key, value, ttlMs) {
    this.store.delete(key);
    if (this.store.size >= this.maxEntries) {
      this.store.delete(this.store.keys().next().value);
    }
    this.store.set(key, { value, expiresAt: this.now() + ttlMs });
  }

  /**
   * Return the cached value, or compute, store and return it.
   * Concurrent callers for the same key share one in-flight promise.
   * @template T
   * @param {string} key
   * @param {number} ttlMs
   * @param {() => Promise<T>} compute
   * @returns {Promise<T>}
   */
  async remember(key, ttlMs, compute) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const pendingKey = `pending:${key}`;
    const pending = this.store.get(pendingKey);
    if (pending) return pending.value;
    const promise = compute().then(
      (value) => {
        this.store.delete(pendingKey);
        this.set(key, value, ttlMs);
        return value;
      },
      (error) => {
        this.store.delete(pendingKey);
        throw error;
      },
    );
    this.store.set(pendingKey, { value: promise, expiresAt: Infinity });
    return promise;
  }

  get size() {
    return this.store.size;
  }
}
