import { CccClient } from "./ccc-client.ts";
import { AddonHandlers } from "./handlers.ts";
import { renderLandingPage } from "./landing.ts";
import { CATALOG_IDS, MANIFEST } from "./manifest.ts";
import type { CatalogExtraArgs, StremioContentType } from "./types.ts";

const VALID_TYPES = new Set<StremioContentType>(["movie", "series", "channel", "tv"]);

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function jsonResponse(
  data: unknown,
  status = 200,
  cacheControl = "public, max-age=300, stale-while-revalidate=600",
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
    },
  });
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}

export function parseExtraSegment(rawSegment: string): CatalogExtraArgs {
  const result: CatalogExtraArgs = {};
  const params = new URLSearchParams(rawSegment);

  const skipRaw = params.get("skip");
  if (skipRaw !== null) {
    const parsed = Number.parseInt(skipRaw, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      result.skip = parsed;
    }
  }

  const search = params.get("search");
  if (search !== null && search.trim() !== "") {
    result.search = search;
  }

  const genre = params.get("genre");
  if (genre !== null && genre.trim() !== "") {
    result.genre = genre;
  }

  return result;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function resolveOrigin(req: Request, configuredOrigin?: string): string {
  if (configuredOrigin) {
    return configuredOrigin.replace(/\/+$/, "");
  }
  const forwardedProto = req.headers.get("x-forwarded-proto");
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  const host = req.headers.get("host");
  const url = new URL(req.url);
  if (host) {
    return `${forwardedProto ?? url.protocol.replace(/:$/, "")}://${host}`;
  }
  return url.origin;
}

export interface RouterOptions {
  client?: CccClient;
  origin?: string;
}

export function createRouter(options: RouterOptions = {}) {
  const client = options.client ?? new CccClient();
  const handlers = new AddonHandlers(client);

  return async function handleRequest(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return jsonResponse({ error: "Method Not Allowed" }, 405, "no-store");
    }

    const url = new URL(req.url);
    const pathname = url.pathname;

    if (pathname === "/" || pathname === "/configure") {
      const origin = resolveOrigin(req, options.origin);
      return htmlResponse(renderLandingPage(origin));
    }

    if (pathname === "/health") {
      return jsonResponse({ ok: true }, 200, "no-store");
    }

    if (pathname === "/manifest.json") {
      return jsonResponse(
        MANIFEST,
        200,
        "public, max-age=3600, stale-while-revalidate=86400",
      );
    }

    // Stremio resource routes:
    //   /<resource>/<type>/<id>.json
    //   /<resource>/<type>/<id>/<extra>.json
    if (!pathname.endsWith(".json")) {
      return jsonResponse({ error: "Not Found" }, 404, "no-store");
    }

    const trimmed = pathname.slice(1, -".json".length);
    const segments = trimmed.split("/");
    if (segments.length !== 3 && segments.length !== 4) {
      return jsonResponse({ error: "Not Found" }, 404, "no-store");
    }

    const resource = segments[0]!;
    const rawType = safeDecode(segments[1]!) as StremioContentType;
    const rawId = safeDecode(segments[2]!);
    const rawExtra = segments[3];

    if (!VALID_TYPES.has(rawType)) {
      return jsonResponse({ error: "Unsupported content type" }, 404, "no-store");
    }

    try {
      if (resource === "catalog") {
        const extra = rawExtra ? parseExtraSegment(rawExtra) : {};
        const result = await handlers.handleCatalog(rawType, rawId, extra);
        if (!result) {
          return jsonResponse({ error: "Catalog not found" }, 404, "no-store");
        }
        const cacheControl =
          rawId === CATALOG_IDS.LIVE
            ? "public, max-age=30, stale-while-revalidate=60"
            : rawId === CATALOG_IDS.CONFERENCES
              ? "public, max-age=600, stale-while-revalidate=1800"
              : "public, max-age=300, stale-while-revalidate=600";
        return jsonResponse(result, 200, cacheControl);
      }

      if (resource === "meta") {
        const result = await handlers.handleMeta(rawType, rawId);
        const cacheControl = rawId.startsWith("ccc:live:")
          ? "public, max-age=30, stale-while-revalidate=60"
          : "public, max-age=600, stale-while-revalidate=1800";
        return jsonResponse(result, 200, cacheControl);
      }

      if (resource === "stream") {
        const result = await handlers.handleStream(rawType, rawId);
        const cacheControl = rawId.startsWith("ccc:live:")
          ? "public, max-age=30, stale-while-revalidate=60"
          : "public, max-age=1800, stale-while-revalidate=3600";
        return jsonResponse(result, 200, cacheControl);
      }

      if (resource === "subtitles") {
        const result = await handlers.handleSubtitles(rawType, rawId);
        return jsonResponse(
          result,
          200,
          "public, max-age=1800, stale-while-revalidate=3600",
        );
      }

      return jsonResponse({ error: "Not Found" }, 404, "no-store");
    } catch (err) {
      console.error(`[ccc-stremio] Error handling ${pathname}:`, err);
      return jsonResponse({ error: "Upstream request failed" }, 502, "no-store");
    }
  };
}
