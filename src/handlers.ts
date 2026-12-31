import { CACHE_TTL, CccClient } from "./ccc-client.ts";
import {
  conferenceToMetaDetail,
  conferenceToMetaPreview,
  eventToMetaDetail,
  eventToMetaPreview,
  extractSubtitles,
  flattenLiveRooms,
  formatEventStreams,
  formatLiveRoomStreams,
  liveRoomToMetaDetail,
  liveRoomToMetaPreview,
  parseLiveRoomId,
  parseTimestamp,
} from "./formatting.ts";
import { CATALOG_IDS, FEATURED_CONFERENCE } from "./manifest.ts";
import type {
  CatalogExtraArgs,
  CccEventSummary,
  StremioContentType,
  StremioMetaDetail,
  StremioMetaPreview,
  StremioStream,
  StremioSubtitle,
} from "./types.ts";

const PAGE_SIZE = 50;

function paginate<T>(items: T[], skip = 0): T[] {
  const safeSkip = Number.isFinite(skip) && skip > 0 ? Math.floor(skip) : 0;
  return items.slice(safeSkip, safeSkip + PAGE_SIZE);
}

function matchesSearchEvent(event: CccEventSummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystacks = [
    event.title,
    event.subtitle ?? "",
    event.description ?? "",
    ...(event.persons ?? []),
    ...(event.tags ?? []),
  ];
  return haystacks.some((h) => h.toLowerCase().includes(q));
}

function matches40c3Genre(event: CccEventSummary, genre: string): boolean {
  const g = genre.trim().toLowerCase();
  if (!g) return true;
  if (g === "english") {
    return (event.original_language ?? "").toLowerCase() === "eng";
  }
  if (g === "german") {
    return (event.original_language ?? "").toLowerCase() === "deu";
  }
  return (event.tags ?? []).some((t) => t.trim().toLowerCase() === g);
}

export class AddonHandlers {
  constructor(private readonly client: CccClient) {}

  async handleCatalog(
    type: StremioContentType,
    catalogId: string,
    extra: CatalogExtraArgs = {},
  ): Promise<{ metas: StremioMetaPreview[] } | null> {
    if (type === "movie" && catalogId === CATALOG_IDS.FEATURED_40C3) {
      const conf = await this.client.getConference(
        FEATURED_CONFERENCE,
        CACHE_TTL.CONFERENCE_FEATURED_MS,
      );
      if (!conf) return { metas: [] };

      let events = [...conf.events];
      if (extra.genre) {
        events = events.filter((e) => matches40c3Genre(e, extra.genre!));
      }
      if (extra.search) {
        events = events.filter((e) => matchesSearchEvent(e, extra.search!));
      }

      // If filtering by a specific Day N, sort chronologically; otherwise newest first
      const isDayFilter = /^day\s+\d+$/i.test(extra.genre?.trim() ?? "");
      events.sort((a, b) => {
        const ta = parseTimestamp(a.date ?? a.release_date);
        const tb = parseTimestamp(b.date ?? b.release_date);
        return isDayFilter ? ta - tb : tb - ta;
      });

      return {
        metas: paginate(events, extra.skip).map(eventToMetaPreview),
      };
    }

    if (type === "movie" && catalogId === CATALOG_IDS.RECENT) {
      const events = extra.search?.trim()
        ? await this.client.searchEvents(extra.search)
        : await this.client.getRecentEvents();

      return {
        metas: paginate(events, extra.skip).map(eventToMetaPreview),
      };
    }

    if (type === "movie" && catalogId === CATALOG_IDS.POPULAR) {
      const events = await this.client.getPopularEvents();
      return {
        metas: paginate(events, extra.skip).map(eventToMetaPreview),
      };
    }

    if (type === "series" && catalogId === CATALOG_IDS.CONFERENCES) {
      let conferences = [...(await this.client.getConferences())];
      if (extra.search?.trim()) {
        const q = extra.search.trim().toLowerCase();
        conferences = conferences.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.acronym.toLowerCase().includes(q) ||
            (c.description ?? "").toLowerCase().includes(q),
        );
      }

      conferences.sort((a, b) => {
        const ta = parseTimestamp(a.event_last_released_at);
        const tb = parseTimestamp(b.event_last_released_at);
        if (ta !== tb) return tb - ta;
        return parseTimestamp(b.updated_at) - parseTimestamp(a.updated_at);
      });

      return {
        metas: paginate(conferences, extra.skip).map(conferenceToMetaPreview),
      };
    }

    if (type === "tv" && catalogId === CATALOG_IDS.LIVE) {
      const liveConferences = await this.client.getLiveStreams();
      const rooms = flattenLiveRooms(liveConferences);
      return {
        metas: rooms.map(liveRoomToMetaPreview),
      };
    }

    return null;
  }

  async handleMeta(
    type: StremioContentType,
    id: string,
  ): Promise<{ meta: StremioMetaDetail | null }> {
    if (id.startsWith("ccc:event:")) {
      const guid = id.slice("ccc:event:".length);
      const event = await this.client.getEvent(guid);
      if (!event) return { meta: null };
      const metaType = type === "series" ? "series" : "movie";
      return { meta: eventToMetaDetail(event, metaType) };
    }

    if (id.startsWith("ccc:conf:")) {
      const acronym = id.slice("ccc:conf:".length);
      const ttl =
        acronym.toLowerCase() === FEATURED_CONFERENCE
          ? CACHE_TTL.CONFERENCE_FEATURED_MS
          : CACHE_TTL.CONFERENCE_DETAIL_MS;
      const conf = await this.client.getConference(acronym, ttl);
      if (!conf) return { meta: null };
      return { meta: conferenceToMetaDetail(conf) };
    }

    if (id.startsWith("ccc:live:")) {
      const parsed = parseLiveRoomId(id);
      if (!parsed) return { meta: null };
      const liveConferences = await this.client.getLiveStreams();
      const rooms = flattenLiveRooms(liveConferences);
      const match = rooms.find((r) => r.id === id);
      if (!match) return { meta: null };
      return { meta: liveRoomToMetaDetail(match) };
    }

    return { meta: null };
  }

  async handleStream(
    _type: StremioContentType,
    id: string,
  ): Promise<{ streams: StremioStream[] }> {
    if (id.startsWith("ccc:event:")) {
      const guid = id.slice("ccc:event:".length);
      const event = await this.client.getEvent(guid);
      if (!event) return { streams: [] };
      return { streams: formatEventStreams(event) };
    }

    if (id.startsWith("ccc:live:")) {
      const parsed = parseLiveRoomId(id);
      if (!parsed) return { streams: [] };
      const liveConferences = await this.client.getLiveStreams();
      const rooms = flattenLiveRooms(liveConferences);
      const match = rooms.find((r) => r.id === id);
      if (!match) return { streams: [] };
      return { streams: formatLiveRoomStreams(match) };
    }

    return { streams: [] };
  }

  async handleSubtitles(
    _type: StremioContentType,
    id: string,
  ): Promise<{ subtitles: StremioSubtitle[] }> {
    if (!id.startsWith("ccc:event:")) {
      return { subtitles: [] };
    }
    const guid = id.slice("ccc:event:".length);
    const event = await this.client.getEvent(guid);
    if (!event) return { subtitles: [] };
    const listed = extractSubtitles(event);
    const urls = await Promise.all(listed.map((s) => this.client.resolveSubtitleUrl(s.url)));
    return {
      subtitles: listed.flatMap((subtitle, i) => {
        const url = urls[i];
        return url ? [{ ...subtitle, url }] : [];
      }),
    };
  }
}
