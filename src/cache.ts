interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

export interface CacheOptions {
  maxEntries?: number;
  now?: () => number;
}

export interface CacheStats {
  size: number;
  inFlight: number;
}

/**
 * In-memory TTL cache with stale-while-revalidate (SWR) and in-flight
 * request deduplication. Eviction is performed lazily on writes so no
 * background intervals hold the event loop open during graceful shutdown.
 */
export class TtlCache {
  private readonly entries = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options: CacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 500;
    this.now = options.now ?? (() => Date.now());
  }

  async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    staleMs: number = ttlMs * 3,
  ): Promise<T> {
    const now = this.now();
    const existing = this.entries.get(key) as CacheEntry<T> | undefined;

    if (existing) {
      if (now < existing.freshUntil) {
        this.touch(key, existing);
        return existing.value;
      }

      if (now < existing.staleUntil) {
        // Stale-while-revalidate: serve stale value immediately, refresh in background
        this.touch(key, existing);
        if (!this.inFlight.has(key)) {
          this.startFetch(key, ttlMs, staleMs, fetcher).catch(() => {
            // Keep stale value silently if background refresh fails
          });
        }
        return existing.value;
      }

      this.entries.delete(key);
    }

    return this.startFetch(key, ttlMs, staleMs, fetcher);
  }

  private startFetch<T>(
    key: string,
    ttlMs: number,
    staleMs: number,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    const existingPromise = this.inFlight.get(key) as Promise<T> | undefined;
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async () => {
      try {
        const value = await fetcher();
        const completedAt = this.now();
        this.set(key, {
          value,
          freshUntil: completedAt + ttlMs,
          staleUntil: completedAt + ttlMs + staleMs,
        });
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  private touch(key: string, entry: CacheEntry<unknown>): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
  }

  private set(key: string, entry: CacheEntry<unknown>): void {
    this.entries.delete(key);
    this.entries.set(key, entry);

    if (this.entries.size > this.maxEntries) {
      const now = this.now();
      for (const [k, v] of this.entries) {
        if (now >= v.staleUntil) {
          this.entries.delete(k);
        }
        if (this.entries.size <= this.maxEntries) {
          break;
        }
      }

      while (this.entries.size > this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  stats(): CacheStats {
    return {
      size: this.entries.size,
      inFlight: this.inFlight.size,
    };
  }
}
