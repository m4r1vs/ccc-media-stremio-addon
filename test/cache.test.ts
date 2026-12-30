import { describe, expect, test } from "bun:test";
import { TtlCache } from "../src/cache.ts";

describe("TtlCache", () => {
  test("returns cached value within TTL without calling fetcher again", async () => {
    let now = 1000;
    let calls = 0;
    const cache = new TtlCache({ now: () => now });

    const v1 = await cache.getOrFetch("k", 5000, async () => {
      calls++;
      return "value-1";
    });
    now += 4000;
    const v2 = await cache.getOrFetch("k", 5000, async () => {
      calls++;
      return "value-2";
    });

    expect(v1).toBe("value-1");
    expect(v2).toBe("value-1");
    expect(calls).toBe(1);
  });

  test("deduplicates concurrent in-flight requests for the same key", async () => {
    let calls = 0;
    const cache = new TtlCache();

    const fetcher = async () => {
      calls++;
      await Bun.sleep(15);
      return { ok: true, calls };
    };

    const [a, b, c] = await Promise.all([
      cache.getOrFetch("shared", 10_000, fetcher),
      cache.getOrFetch("shared", 10_000, fetcher),
      cache.getOrFetch("shared", 10_000, fetcher),
    ]);

    expect(calls).toBe(1);
    expect(a).toEqual({ ok: true, calls: 1 });
    expect(b).toEqual({ ok: true, calls: 1 });
    expect(c).toEqual({ ok: true, calls: 1 });
  });

  test("serves stale value immediately and refreshes in background (SWR)", async () => {
    let now = 1000;
    let calls = 0;
    const cache = new TtlCache({ now: () => now });

    const first = await cache.getOrFetch(
      "swr",
      1000,
      async () => {
        calls++;
        return `v${calls}`;
      },
      5000,
    );
    expect(first).toBe("v1");

    // Advance past freshUntil (2000) but before staleUntil (7000)
    now = 3000;
    const stale = await cache.getOrFetch(
      "swr",
      1000,
      async () => {
        calls++;
        await Bun.sleep(10);
        return `v${calls}`;
      },
      5000,
    );
    expect(stale).toBe("v1");

    // Wait for background revalidation to finish
    await Bun.sleep(30);
    const refreshed = await cache.getOrFetch(
      "swr",
      1000,
      async () => {
        calls++;
        return `v${calls}`;
      },
      5000,
    );
    expect(refreshed).toBe("v2");
    expect(calls).toBe(2);
  });

  test("fetches synchronously once past stale window", async () => {
    let now = 1000;
    let calls = 0;
    const cache = new TtlCache({ now: () => now });

    await cache.getOrFetch("exp", 1000, async () => `v${++calls}`, 2000);
    now = 10_000;
    const fresh = await cache.getOrFetch("exp", 1000, async () => `v${++calls}`, 2000);

    expect(fresh).toBe("v2");
    expect(calls).toBe(2);
  });

  test("evicts oldest entries when maxEntries is exceeded", async () => {
    const cache = new TtlCache({ maxEntries: 2 });
    await cache.getOrFetch("a", 10_000, async () => 1);
    await cache.getOrFetch("b", 10_000, async () => 2);
    await cache.getOrFetch("c", 10_000, async () => 3);

    expect(cache.stats().size).toBe(2);
  });
});
