import { TtlCache } from "./cache.ts";
import type {
  CccConferenceDetail,
  CccConferenceSummary,
  CccEventDetail,
  CccEventSummary,
  CccLiveConference,
} from "./types.ts";

export const MEDIA_API_BASE = "https://api.media.ccc.de/public";
export const LIVE_STREAMS_URL = "https://streaming.media.ccc.de/streams/v2.json";

export const CACHE_TTL = {
  CONFERENCE_FEATURED_MS: 5 * 60 * 1000, // 5 min (40C3)
  RECENT_MS: 5 * 60 * 1000, // 5 min
  POPULAR_MS: 5 * 60 * 1000, // 5 min
  SEARCH_MS: 5 * 60 * 1000, // 5 min
  CONFERENCES_LIST_MS: 15 * 60 * 1000, // 15 min
  CONFERENCE_DETAIL_MS: 15 * 60 * 1000, // 15 min
  EVENT_DETAIL_MS: 30 * 60 * 1000, // 30 min
  LIVE_STREAMS_MS: 60 * 1000, // 1 min
} as const;

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface CccClientOptions {
  fetch?: FetchLike;
  cache?: TtlCache;
  mediaApiBase?: string;
  liveStreamsUrl?: string;
  timeoutMs?: number;
}

export class UpstreamHttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(url: string, status: number, statusText: string) {
    super(`Upstream HTTP ${status} ${statusText} for ${url}`);
    this.name = "UpstreamHttpError";
    this.status = status;
    this.url = url;
  }
}

export class CccClient {
  private readonly fetchFn: FetchLike;
  readonly cache: TtlCache;
  private readonly mediaApiBase: string;
  private readonly liveStreamsUrl: string;
  private readonly timeoutMs: number;

  constructor(options: CccClientOptions = {}) {
    this.fetchFn = options.fetch ?? fetch;
    this.cache = options.cache ?? new TtlCache({ maxEntries: 500 });
    this.mediaApiBase = (options.mediaApiBase ?? MEDIA_API_BASE).replace(/\/+$/, "");
    this.liveStreamsUrl = options.liveStreamsUrl ?? LIVE_STREAMS_URL;
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const response = await this.fetchFn(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "ccc-media-stremio-addon/1.0.0 (+https://github.com/m4r1vs/ccc-media-stremio-addon)",
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new UpstreamHttpError(url, response.status, response.statusText);
    }

    return (await response.json()) as T;
  }

  async getConferences(): Promise<CccConferenceSummary[]> {
    return this.cache.getOrFetch(
      "conferences:all",
      CACHE_TTL.CONFERENCES_LIST_MS,
      async () => {
        const data = await this.fetchJson<{ conferences?: CccConferenceSummary[] }>(
          `${this.mediaApiBase}/conferences`,
        );
        return Array.isArray(data.conferences) ? data.conferences : [];
      },
    );
  }

  async getConference(
    acronym: string,
    ttlMs: number = CACHE_TTL.CONFERENCE_DETAIL_MS,
  ): Promise<CccConferenceDetail | null> {
    const normalized = acronym.trim();
    if (!normalized) return null;

    return this.cache.getOrFetch(
      `conference:${normalized}`,
      ttlMs,
      async () => {
        try {
          const data = await this.fetchJson<CccConferenceDetail>(
            `${this.mediaApiBase}/conferences/${encodeURIComponent(normalized)}`,
          );
          return {
            ...data,
            events: Array.isArray(data.events) ? data.events : [],
          };
        } catch (err) {
          if (err instanceof UpstreamHttpError && err.status === 404) {
            return null;
          }
          throw err;
        }
      },
    );
  }

  async getRecentEvents(): Promise<CccEventSummary[]> {
    return this.cache.getOrFetch(
      "events:recent",
      CACHE_TTL.RECENT_MS,
      async () => {
        const data = await this.fetchJson<{ events?: CccEventSummary[] }>(
          `${this.mediaApiBase}/events/recent`,
        );
        return Array.isArray(data.events) ? data.events : [];
      },
    );
  }

  async getPopularEvents(): Promise<CccEventSummary[]> {
    return this.cache.getOrFetch(
      "events:popular",
      CACHE_TTL.POPULAR_MS,
      async () => {
        const data = await this.fetchJson<{ events?: CccEventSummary[] }>(
          `${this.mediaApiBase}/events/popular`,
        );
        return Array.isArray(data.events) ? data.events : [];
      },
    );
  }

  async searchEvents(query: string): Promise<CccEventSummary[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    return this.cache.getOrFetch(
      `events:search:${trimmed.toLowerCase()}`,
      CACHE_TTL.SEARCH_MS,
      async () => {
        const data = await this.fetchJson<{ events?: CccEventSummary[] }>(
          `${this.mediaApiBase}/events/search?q=${encodeURIComponent(trimmed)}`,
        );
        return Array.isArray(data.events) ? data.events : [];
      },
    );
  }

  async getEvent(guid: string): Promise<CccEventDetail | null> {
    const normalized = guid.trim();
    if (!normalized) return null;

    return this.cache.getOrFetch(
      `event:${normalized}`,
      CACHE_TTL.EVENT_DETAIL_MS,
      async () => {
        try {
          const data = await this.fetchJson<CccEventDetail>(
            `${this.mediaApiBase}/events/${encodeURIComponent(normalized)}`,
          );
          return {
            ...data,
            recordings: Array.isArray(data.recordings) ? data.recordings : [],
          };
        } catch (err) {
          if (err instanceof UpstreamHttpError && err.status === 404) {
            return null;
          }
          throw err;
        }
      },
    );
  }

  async getLiveStreams(): Promise<CccLiveConference[]> {
    try {
      return await this.cache.getOrFetch(
        "live:v2",
        CACHE_TTL.LIVE_STREAMS_MS,
        async () => {
          const data = await this.fetchJson<unknown>(this.liveStreamsUrl);
          return Array.isArray(data) ? (data as CccLiveConference[]) : [];
        },
        CACHE_TTL.LIVE_STREAMS_MS * 2,
      );
    } catch (err) {
      console.error("[ccc-stremio] Failed to fetch live streams:", err);
      return [];
    }
  }
}
