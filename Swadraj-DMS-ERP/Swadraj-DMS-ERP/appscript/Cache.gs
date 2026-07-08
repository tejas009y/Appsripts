/**
 * Thin wrapper around CacheService so callers never touch the raw API
 * (and so we can swap the backing store later without touching call sites).
 * Used for: SKU/Outlet/Vehicle lookup maps and Dashboard KPI snapshots,
 * which are read far more often than they change.
 */
class Cache {
  static get(key) {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  }

  static put(key, value, ttlSeconds) {
    CacheService.getScriptCache().put(key, JSON.stringify(value), ttlSeconds || 300);
  }

  static remove(key) {
    CacheService.getScriptCache().remove(key);
  }

  static removeAll(keys) {
    CacheService.getScriptCache().removeAll(keys);
  }

  /** get-or-compute helper */
  static wrap(key, ttlSeconds, computeFn) {
    const cached = this.get(key);
    if (cached !== null) return cached;
    const value = computeFn();
    this.put(key, value, ttlSeconds);
    return value;
  }
}
