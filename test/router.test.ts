import { describe, expect, test } from "bun:test";
import { CccClient } from "../src/ccc-client.ts";
import { createRouter } from "../src/router.ts";
import type { CccLiveConference } from "../src/types.ts";
import {
  FIXTURE_40C3_CONFERENCE,
  FIXTURE_CONFERENCES_LIST,
  FIXTURE_EVENT_DAY1_EARLIER,
  FIXTURE_EVENT_FIREFOX,
  FIXTURE_LIVE_STREAMS,
} from "./fixtures.ts";

function makeMockRouter(
  liveData: CccLiveConference[] = FIXTURE_LIVE_STREAMS,
  headFile: (url: string) => Response = () => new Response(null, { status: 503 }),
) {
  const mockFetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (init?.method === "HEAD") return headFile(url);

    if (url.endsWith("/public/conferences/40c3")) {
      return Response.json(FIXTURE_40C3_CONFERENCE);
    }
    if (url.endsWith("/public/conferences")) {
      return Response.json({ conferences: FIXTURE_CONFERENCES_LIST });
    }
    if (url.endsWith("/public/events/recent")) {
      return Response.json({ events: [FIXTURE_EVENT_FIREFOX, FIXTURE_EVENT_DAY1_EARLIER] });
    }
    if (url.endsWith("/public/events/popular")) {
      return Response.json({ events: [FIXTURE_EVENT_FIREFOX] });
    }
    if (url.includes("/public/events/search?q=")) {
      return Response.json({ events: [FIXTURE_EVENT_FIREFOX] });
    }
    if (url.endsWith(`/public/events/${FIXTURE_EVENT_FIREFOX.guid}`)) {
      return Response.json(FIXTURE_EVENT_FIREFOX);
    }
    if (url.includes("streams/v2.json")) {
      return Response.json(liveData);
    }

    return new Response("Not Found", { status: 404 });
  };

  const client = new CccClient({ fetch: mockFetch });
  return createRouter({ client, origin: "https://ccc.niveri.dev" });
}

describe("HTTP router & Stremio protocol endpoints", () => {
  test("GET / serves landing page with stremio:// install link and CORS headers", async () => {
    const handle = makeMockRouter();
    const res = await handle(new Request("http://localhost:7000/"));

    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("stremio://ccc.niveri.dev/manifest.json");
    expect(html).toContain("Install in Stremio");
  });

  test("OPTIONS returns 204 with CORS headers", async () => {
    const handle = makeMockRouter();
    const res = await handle(new Request("http://localhost:7000/manifest.json", { method: "OPTIONS" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toContain("GET");
  });

  test("GET /health returns { ok: true }", async () => {
    const handle = makeMockRouter();
    const res = await handle(new Request("http://localhost:7000/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("GET /manifest.json returns valid Stremio manifest", async () => {
    const handle = makeMockRouter();
    const res = await handle(new Request("http://localhost:7000/manifest.json"));
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cache-control")).toContain("max-age=");

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.id).toBe("dev.niveri.ccc-media");
    expect(body.name).toBe("media.ccc.de");
    expect(body.idPrefixes).toEqual(["ccc:"]);
    expect(Array.isArray(body.catalogs)).toBe(true);
    expect((body.catalogs as unknown[]).length).toBe(5);
  });

  test("GET /catalog/movie/ccc-40c3.json supports genre, search, and skip", async () => {
    const handle = makeMockRouter();

    const allRes = await handle(new Request("http://localhost:7000/catalog/movie/ccc-40c3.json"));
    const allData = (await allRes.json()) as { metas: Array<{ id: string; posterShape: string }> };
    expect(allData.metas).toHaveLength(3);
    expect(allData.metas[0]?.id).toBe(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);
    expect(allData.metas[0]?.posterShape).toBe("landscape");

    const germanRes = await handle(
      new Request("http://localhost:7000/catalog/movie/ccc-40c3/genre=German.json"),
    );
    const germanData = (await germanRes.json()) as { metas: Array<{ name: string }> };
    expect(germanData.metas).toHaveLength(1);
    expect(germanData.metas[0]?.name).toContain("Hardware Hacking");

    const day1Res = await handle(
      new Request("http://localhost:7000/catalog/movie/ccc-40c3/genre=Day%201.json"),
    );
    const day1Data = (await day1Res.json()) as { metas: Array<{ name: string }> };
    expect(day1Data.metas.map((m) => m.name)).toEqual([
      "40C3 Opening Event",
      "Hardware Hacking für Einsteiger",
    ]);

    const searchRes = await handle(
      new Request("http://localhost:7000/catalog/movie/ccc-40c3/search=Firefox.json"),
    );
    const searchData = (await searchRes.json()) as { metas: Array<{ id: string }> };
    expect(searchData.metas).toHaveLength(1);
    expect(searchData.metas[0]?.id).toBe(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);

    const skipRes = await handle(
      new Request("http://localhost:7000/catalog/movie/ccc-40c3/skip=2.json"),
    );
    const skipData = (await skipRes.json()) as { metas: Array<{ id: string }> };
    expect(skipData.metas).toHaveLength(1);
  });

  test("GET /catalog/series/ccc-conferences.json sorts newest event_last_released_at first", async () => {
    const handle = makeMockRouter();
    const res = await handle(
      new Request("http://localhost:7000/catalog/series/ccc-conferences.json"),
    );
    const data = (await res.json()) as { metas: Array<{ id: string }> };
    expect(data.metas.map((m) => m.id)).toEqual([
      "ccc:conf:40c3",
      "ccc:conf:39c3",
      "ccc:conf:38c3",
    ]);
  });

  test("GET /catalog/movie/ccc-recent with search queries upstream search endpoint", async () => {
    const handle = makeMockRouter();
    const res = await handle(
      new Request("http://localhost:7000/catalog/movie/ccc-recent/search=firefox.json"),
    );
    const data = (await res.json()) as { metas: Array<{ id: string }> };
    expect(data.metas).toHaveLength(1);
    expect(data.metas[0]?.id).toBe(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);
  });

  test("GET /meta, /stream, /subtitles handle URL-encoded ccc:event IDs for both movie and series", async () => {
    const handle = makeMockRouter();
    const encodedId = encodeURIComponent(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);

    const metaRes = await handle(
      new Request(`http://localhost:7000/meta/movie/${encodedId}.json`),
    );
    const metaData = (await metaRes.json()) as {
      meta: { id: string; runtime: string; director: string[]; links: Array<{ url: string }> };
    };
    expect(metaData.meta.id).toBe(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);
    expect(metaData.meta.runtime).toBe("41 min");
    expect(metaData.meta.director).toEqual(["Frederik Braun", "Christian Holler"]);
    expect(metaData.meta.links[0]?.url).toBe(FIXTURE_EVENT_FIREFOX.frontend_link);

    const streamRes = await handle(
      new Request(`http://localhost:7000/stream/series/${encodedId}.json`),
    );
    const streamData = (await streamRes.json()) as { streams: Array<{ url: string }> };
    expect(streamData.streams.length).toBeGreaterThan(0);
    expect(streamData.streams[0]?.url).toContain("h264-hd/40c3-3109-eng-hd.mp4");

    // Stremio often sends an extra segment on subtitle requests
    const subRes = await handle(
      new Request(`http://localhost:7000/subtitles/series/${encodedId}/videoSize=12345.json`),
    );
    const subData = (await subRes.json()) as { subtitles: Array<{ lang: string; url: string }> };
    expect(subData.subtitles).toHaveLength(2);
    expect(subData.subtitles[0]?.lang).toBe("eng");
  });

  async function subtitleUrls(headFile: (url: string) => Response): Promise<string[]> {
    const handle = makeMockRouter(FIXTURE_LIVE_STREAMS, headFile);
    const id = encodeURIComponent(`ccc:event:${FIXTURE_EVENT_FIREFOX.guid}`);
    const res = await handle(new Request(`http://localhost:7000/subtitles/movie/${id}.json`));
    const data = (await res.json()) as { subtitles: Array<{ url: string }> };
    return data.subtitles.map((s) => s.url);
  }

  test("GET /subtitles links the storage host that has the file and drops missing files", async () => {
    const only = (existing: string) => (url: string) =>
      new Response(null, { status: url === existing ? 200 : 404 });

    const vtt = "https://static.media.ccc.de/media/congress/2026/74023aea-eng.vtt";
    expect(await subtitleUrls(only(vtt))).toEqual([vtt]);
    const mirrored = "https://mirror.selfnet.de/c3subtitles/congress/2026/74023aea-deu.vtt";
    expect(await subtitleUrls(only(mirrored))).toEqual([mirrored]);
  });

  test("GET /subtitles keeps the API's URLs when the check gives no clear answer", async () => {
    const listed = [
      "https://cdn.media.ccc.de/congress/2026/74023aea-eng.vtt",
      "https://cdn.media.ccc.de/congress/2026/74023aea-deu.vtt",
    ];
    expect(await subtitleUrls(() => new Response(null, { status: 503 }))).toEqual(listed);
    expect(
      await subtitleUrls(() => {
        throw new Error("timed out");
      }),
    ).toEqual(listed);
  });

  test("GET /meta/series/ccc:conf:40c3.json returns conference episodes", async () => {
    const handle = makeMockRouter();
    const res = await handle(
      new Request("http://localhost:7000/meta/series/ccc%3Aconf%3A40c3.json"),
    );
    const data = (await res.json()) as { meta: { id: string; videos: unknown[] } };
    expect(data.meta.id).toBe("ccc:conf:40c3");
    expect(data.meta.videos).toHaveLength(3);
  });

  test("Live streams catalog, meta, and stream work when live and return empty gracefully when offline", async () => {
    const liveHandle = makeMockRouter(FIXTURE_LIVE_STREAMS);
    const catRes = await liveHandle(new Request("http://localhost:7000/catalog/tv/ccc-live.json"));
    const catData = (await catRes.json()) as { metas: Array<{ id: string; name: string }> };
    expect(catData.metas).toHaveLength(1);
    expect(catData.metas[0]?.id).toBe("ccc:live:40c3:one");

    const metaRes = await liveHandle(
      new Request("http://localhost:7000/meta/tv/ccc%3Alive%3A40c3%3Aone.json"),
    );
    const metaData = (await metaRes.json()) as { meta: { id: string; description: string } };
    expect(metaData.meta.id).toBe("ccc:live:40c3:one");
    expect(metaData.meta.description).toContain("Fnord News Show");

    const streamRes = await liveHandle(
      new Request("http://localhost:7000/stream/tv/ccc%3Alive%3A40c3%3Aone.json"),
    );
    const streamData = (await streamRes.json()) as { streams: Array<{ url: string }> };
    expect(streamData.streams[0]?.url).toBe("https://cdn.c3voc.de/hls/s1_native_hd.m3u8");

    // Offline case
    const offlineHandle = makeMockRouter([]);
    const offlineRes = await offlineHandle(
      new Request("http://localhost:7000/catalog/tv/ccc-live.json"),
    );
    expect(offlineRes.status).toBe(200);
    expect(await offlineRes.json()).toEqual({ metas: [] });
  });

  test("Unknown event returns null meta / empty streams without 500", async () => {
    const handle = makeMockRouter();
    const metaRes = await handle(
      new Request("http://localhost:7000/meta/movie/ccc:event:does-not-exist.json"),
    );
    expect(metaRes.status).toBe(200);
    expect(await metaRes.json()).toEqual({ meta: null });

    const streamRes = await handle(
      new Request("http://localhost:7000/stream/movie/ccc:event:does-not-exist.json"),
    );
    expect(streamRes.status).toBe(200);
    expect(await streamRes.json()).toEqual({ streams: [] });
  });
});
