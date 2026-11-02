const cacheConfig = require("../config/cache.config");

/**
 * High-Performance In-Memory Cache Store with TTL, LRU eviction & Auto-Pruning
 */
class MemoryCache {
  constructor() {
    this.store = new Map();
    this.maxEntries = cacheConfig.maxEntries;
    this.hits = 0;
    this.misses = 0;

    // Periodically prune expired keys every 60 seconds
    this.cleanupInterval = setInterval(() => {
      this.prune();
    }, 60000);

    // Prevent interval from blocking process termination
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  /**
   * Set a key-value pair with TTL in seconds
   * @param {string} key
   * @param {any} value
   * @param {number} [ttlSeconds]
   */
  set(key, value, ttlSeconds = cacheConfig.defaultTTL) {
    if (!cacheConfig.enabled) return;

    const expiresAt = Date.now() + ttlSeconds * 1000;

    if (this.store.has(key)) {
      this.store.delete(key); // refresh recency
    } else if (this.store.size >= this.maxEntries) {
      this.evict();
    }

    this.store.set(key, { value, expiresAt, ttl: ttlSeconds });
  }

  /**
   * Get value by key. Returns null if missing or expired.
   * @param {string} key
   * @returns {any|null}
   */
  get(key) {
    if (!cacheConfig.enabled) {
      this.misses++;
      return null;
    }

    const item = this.store.get(key);
    if (!item) {
      this.misses++;
      return null;
    }

    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return null;
    }

    // Refresh recency so hot keys survive eviction
    this.store.delete(key);
    this.store.set(key, item);

    this.hits++;
    return item.value;
  }

  /**
   * Check if active key exists
   * @param {string} key
   * @returns {boolean}
   */
  has(key) {    // Don't call get(): that would corrupt hit/miss metrics
    const item = this.store.get(key);
    if (!item) return false;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  /**
   * Clear all cached items
   */
  clear() {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
  }

  /**
   * Remove all expired entries
   */
  prune() {
    const now = Date.now();
    for (const [key, item] of this.store.entries()) {
      if (now > item.expiresAt) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Drop the oldest entry, preferring an expired one when available.
   */
  evict() {
    const now = Date.now();
    for (const [key, item] of this.store.entries()) {
      if (now > item.expiresAt) {
        this.store.delete(key);
        return;
      }
    }

    const oldestKey = this.store.keys().next().value;
    if (oldestKey !== undefined) {
      this.store.delete(oldestKey);
    }
  }

  /**
   * Get cache metrics
   */
  getStats() {
    return {
      enabled: cacheConfig.enabled,
      keysCount: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRate:
        this.hits + this.misses > 0
          ? `${((this.hits / (this.hits + this.misses)) * 100).toFixed(1)}%`
          : "0%",
    };
  }
}

module.exports = new MemoryCache();
