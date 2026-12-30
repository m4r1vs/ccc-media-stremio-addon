import type {
  CccConferenceDetail,
  CccConferenceSummary,
  CccEventDetail,
  CccEventSummary,
  CccLiveConference,
  CccLiveRoom,
  CccLiveStreamVariant,
  CccRecording,
  StremioLink,
  StremioMetaDetail,
  StremioMetaPreview,
  StremioStream,
  StremioSubtitle,
  StremioVideo,
} from "./types.ts";

const LANGUAGE_NAMES: Record<string, string> = {
  eng: "English",
  deu: "German",
  ger: "German",
  fra: "French",
  fre: "French",
  spa: "Spanish",
  por: "Portuguese",
  pol: "Polish",
  ita: "Italian",
  nld: "Dutch",
  dut: "Dutch",
  jpn: "Japanese",
  ukr: "Ukrainian",
  rus: "Russian",
  ara: "Arabic",
  zho: "Chinese",
  chi: "Chinese",
  lav: "Latvian",
  gsw: "Swiss German",
  orig: "Original",
};

const NOISE_TAG_RE = /^(?:[A-Z0-9]{6}|\d{4}|[a-z0-9_-]+-(?:eng|deu|fra|spa|por|pol|ita|lav|jpn|ukr|rus|nld|ara|zho|orig))$/;

export function formatLanguageCode(code: string | null | undefined): string {
  if (!code) return "Unknown";
  const parts = code
    .toLowerCase()
    .split("-")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "Unknown";
  if (parts.length === 1) {
    const first = parts[0]!;
    return LANGUAGE_NAMES[first] ?? first.toUpperCase();
  }
  return parts.map((p) => LANGUAGE_NAMES[p] ?? p).join(" / ");
}

export function formatSizeMb(sizeMb: number | null | undefined): string | null {
  if (typeof sizeMb !== "number" || !Number.isFinite(sizeMb) || sizeMb <= 0) {
    return null;
  }
  if (sizeMb >= 1024) {
    return `${(sizeMb / 1024).toFixed(1)} GB`;
  }
  return `${Math.round(sizeMb)} MB`;
}

export function formatRuntime(seconds: number | null | undefined): string | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return undefined;
  }
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} min`;
}

export function extractYear(dateStr: string | null | undefined): string | undefined {
  if (!dateStr) return undefined;
  const match = /^(\d{4})/.exec(dateStr);
  return match?.[1];
}

export function parseTimestamp(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const ts = Date.parse(dateStr);
  return Number.isNaN(ts) ? 0 : ts;
}

export function cleanTags(
  tags: string[] | null | undefined,
  conferenceAcronym?: string,
): string[] {
  if (!Array.isArray(tags)) return [];
  const lowerAcronym = conferenceAcronym?.toLowerCase();
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag) continue;
    const lower = tag.toLowerCase();
    if (lowerAcronym && lower === lowerAcronym) continue;
    if (NOISE_TAG_RE.test(tag)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    cleaned.push(tag);
  }
  return cleaned;
}

export function extractDayNumber(tags: string[] | null | undefined): number {
  if (!Array.isArray(tags)) return 1;
  for (const tag of tags) {
    const match = /^day\s+(\d+)$/i.exec(tag.trim());
    if (match?.[1]) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n >= 1) return n;
    }
  }
  return 1;
}

export function extractConferenceAcronym(
  conferenceUrl: string | null | undefined,
): string | undefined {
  if (!conferenceUrl) return undefined;
  const match = /\/conferences\/([^/?#]+)$/.exec(conferenceUrl.replace(/\/+$/, ""));
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export function buildEventDescription(event: CccEventSummary): string {
  const sections: string[] = [];

  if (event.subtitle?.trim()) {
    sections.push(event.subtitle.trim());
  }

  const metaBits: string[] = [];
  const speakers = (event.persons ?? []).map((p) => p.trim()).filter(Boolean);
  if (speakers.length > 0) {
    metaBits.push(`Speakers: ${speakers.join(", ")}`);
  }
  if (event.conference_title?.trim()) {
    metaBits.push(`Conference: ${event.conference_title.trim()}`);
  }
  if (event.original_language?.trim()) {
    metaBits.push(`Language: ${formatLanguageCode(event.original_language)}`);
  }

  const tags = cleanTags(event.tags, extractConferenceAcronym(event.conference_url));
  if (tags.length > 0) {
    metaBits.push(`Tags: ${tags.slice(0, 6).join(", ")}`);
  }

  if (metaBits.length > 0) {
    sections.push(metaBits.join(" • "));
  }

  if (event.description?.trim()) {
    sections.push(event.description.trim());
  }

  return sections.join("\n\n");
}

export function eventToMetaPreview(event: CccEventSummary): StremioMetaPreview {
  const acronym = extractConferenceAcronym(event.conference_url);
  const genres = cleanTags(event.tags, acronym).slice(0, 6);
  const year = extractYear(event.date ?? event.release_date);
  const poster = event.thumb_url ?? event.poster_url ?? undefined;
  const background = event.poster_url ?? event.thumb_url ?? undefined;

  return {
    id: `ccc:event:${event.guid}`,
    type: "movie",
    name: event.title,
    poster,
    background,
    posterShape: "landscape",
    releaseInfo: year,
    description: event.subtitle?.trim() || event.description?.trim()?.slice(0, 240) || undefined,
    genres: genres.length > 0 ? genres : undefined,
  };
}

export function eventToMetaDetail(
  event: CccEventDetail,
  type: "movie" | "series" = "movie",
): StremioMetaDetail {
  const acronym = extractConferenceAcronym(event.conference_url);
  const genres = cleanTags(event.tags, acronym);
  const speakers = (event.persons ?? []).map((p) => p.trim()).filter(Boolean);
  const released = event.date ?? event.release_date ?? undefined;
  const links: StremioLink[] = [];

  if (event.frontend_link) {
    links.push({
      name: "Watch on media.ccc.de",
      category: "media.ccc.de",
      url: event.frontend_link,
    });
  }
  if (event.link && event.link !== event.frontend_link) {
    links.push({
      name: "Event Page",
      category: "Schedule",
      url: event.link,
    });
  }

  return {
    id: `ccc:event:${event.guid}`,
    type,
    name: event.title,
    poster: event.thumb_url ?? event.poster_url ?? undefined,
    background: event.poster_url ?? event.thumb_url ?? undefined,
    posterShape: "landscape",
    description: buildEventDescription(event),
    releaseInfo: extractYear(released),
    released,
    runtime: formatRuntime(event.length ?? event.duration),
    director: speakers.length > 0 ? speakers : undefined,
    cast: speakers.length > 0 ? speakers : undefined,
    genres: genres.length > 0 ? genres : undefined,
    links: links.length > 0 ? links : undefined,
    website: event.frontend_link ?? event.link ?? undefined,
  };
}

export function conferenceToMetaPreview(
  conference: CccConferenceSummary,
): StremioMetaPreview {
  const year = extractYear(
    conference.event_last_released_at ?? conference.updated_at ?? conference.created_at,
  );
  const logo =
    conference.logo_url && !conference.logo_url.endsWith("/unknown.png")
      ? conference.logo_url
      : conference.logo_url ?? undefined;

  return {
    id: `ccc:conf:${conference.acronym}`,
    type: "series",
    name: conference.title.trim(),
    poster: logo,
    background: logo,
    posterShape: "landscape",
    releaseInfo: year,
    description: conference.description?.trim() || undefined,
  };
}

export function conferenceToMetaDetail(
  conference: CccConferenceDetail,
): StremioMetaDetail {
  const preview = conferenceToMetaPreview(conference);

  // Group by derived Day N season and sort chronologically within each season
  const annotated = conference.events.map((event) => ({
    event,
    season: extractDayNumber(event.tags),
    timestamp: parseTimestamp(event.date ?? event.release_date),
  }));

  annotated.sort((a, b) => {
    if (a.season !== b.season) return a.season - b.season;
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    return a.event.title.localeCompare(b.event.title);
  });

  const episodeCounters = new Map<number, number>();
  const videos: StremioVideo[] = annotated.map(({ event, season }) => {
    const episode = (episodeCounters.get(season) ?? 0) + 1;
    episodeCounters.set(season, episode);

    const speakers = (event.persons ?? []).map((p) => p.trim()).filter(Boolean);
    const overviewParts: string[] = [];
    if (event.subtitle?.trim()) overviewParts.push(event.subtitle.trim());
    if (speakers.length > 0) overviewParts.push(`Speakers: ${speakers.join(", ")}`);
    if (event.description?.trim()) overviewParts.push(event.description.trim());

    return {
      id: `ccc:event:${event.guid}`,
      title: event.title,
      season,
      episode,
      released:
        event.date ??
        event.release_date ??
        conference.event_last_released_at ??
        new Date(0).toISOString(),
      thumbnail: event.thumb_url ?? event.poster_url ?? undefined,
      overview: overviewParts.join("\n\n") || undefined,
    };
  });

  const firstBackdrop =
    conference.events.find((e) => e.poster_url)?.poster_url ??
    conference.events.find((e) => e.thumb_url)?.thumb_url ??
    preview.background;

  const links: StremioLink[] = [];
  if (conference.link) {
    links.push({
      name: "Conference Website",
      category: "Website",
      url: conference.link,
    });
  }
  links.push({
    name: "Browse on media.ccc.de",
    category: "media.ccc.de",
    url: `https://media.ccc.de/c/${encodeURIComponent(conference.acronym)}`,
  });

  return {
    ...preview,
    background: firstBackdrop,
    description:
      conference.description?.trim() ||
      `${conference.title.trim()} — ${conference.events.length} talks on media.ccc.de.`,
    links,
    website: conference.link ?? `https://media.ccc.de/c/${encodeURIComponent(conference.acronym)}`,
    videos,
  };
}

// ---- VoD Recordings: Subtitles & Stream Ranking ----

export function isSubtitleRecording(rec: CccRecording): boolean {
  const mime = (rec.mime_type ?? "").toLowerCase();
  const filename = (rec.filename ?? "").toLowerCase();
  return (
    mime.startsWith("text/") ||
    mime.includes("vtt") ||
    mime.includes("srt") ||
    mime.includes("subrip") ||
    filename.endsWith(".vtt") ||
    filename.endsWith(".srt")
  );
}

export function extractSubtitles(event: CccEventDetail): StremioSubtitle[] {
  const subtitles: StremioSubtitle[] = [];
  const seenUrls = new Set<string>();

  for (const rec of event.recordings ?? []) {
    if (!rec.recording_url || !isSubtitleRecording(rec)) continue;
    if (seenUrls.has(rec.recording_url)) continue;
    seenUrls.add(rec.recording_url);

    const lang = (rec.language || event.original_language || "eng").toLowerCase();
    subtitles.push({
      id: `ccc-sub-${subtitles.length + 1}-${lang}`,
      url: rec.recording_url,
      lang,
    });
  }

  // Prefer original language subtitles first
  const orig = event.original_language?.toLowerCase();
  if (orig) {
    subtitles.sort((a, b) => {
      const aOrig = a.lang === orig ? 0 : 1;
      const bOrig = b.lang === orig ? 0 : 1;
      if (aOrig !== bOrig) return aOrig - bOrig;
      return a.lang.localeCompare(b.lang);
    });
  }

  return subtitles;
}

interface RankedVodRecording {
  recording: CccRecording;
  tier: number;
  langRank: number;
  height: number;
  codecLabel: string;
  shortFormat: string;
  isAudioOnly: boolean;
}

function classifyVodRecording(
  rec: CccRecording,
  originalLanguage: string | null | undefined,
): RankedVodRecording | null {
  if (!rec.recording_url || isSubtitleRecording(rec)) return null;
  const mime = (rec.mime_type ?? "").toLowerCase();
  const folder = (rec.folder ?? "").toLowerCase();
  const height = rec.height ?? 0;

  const isAudioOnly = mime.startsWith("audio/");
  const isVideo = mime.startsWith("video/");
  if (!isVideo && !isAudioOnly) return null;

  const isHd =
    isVideo &&
    (height >= 720 ||
      rec.high_quality ||
      folder.includes("-hd") ||
      folder.endsWith("hd"));
  const isMp4 = mime.includes("mp4");
  const isWebm = mime.includes("webm");
  const isAv1 = mime.includes("av01") || folder.includes("av1");
  const isOpus = mime.includes("opus") || folder.includes("opus");
  const isMp3 = mime.includes("mpeg") || mime.includes("mp3") || folder.includes("mp3");

  let tier: number;
  let codecLabel: string;
  let shortFormat: string;

  if (isVideo) {
    const resLabel = height > 0 ? `${height}p` : isHd ? "HD" : "SD";
    if (isHd && isMp4) {
      tier = 1;
      codecLabel = "H.264 MP4";
      shortFormat = `${resLabel} MP4`;
    } else if (isHd && isAv1) {
      tier = 2;
      codecLabel = "AV1 WebM";
      shortFormat = `${resLabel} AV1`;
    } else if (isHd && isWebm) {
      tier = 3;
      codecLabel = "VP9 WebM";
      shortFormat = `${resLabel} VP9`;
    } else if (isHd) {
      tier = 4;
      codecLabel = mime.replace("video/", "").toUpperCase();
      shortFormat = `${resLabel} Video`;
    } else if (isMp4) {
      tier = 5;
      codecLabel = "H.264 MP4 (SD)";
      shortFormat = `${resLabel} MP4`;
    } else if (isAv1) {
      tier = 6;
      codecLabel = "AV1 WebM (SD)";
      shortFormat = `${resLabel} AV1`;
    } else if (isWebm) {
      tier = 7;
      codecLabel = "VP9 WebM (SD)";
      shortFormat = `${resLabel} WebM`;
    } else {
      tier = 8;
      codecLabel = mime.replace("video/", "").toUpperCase();
      shortFormat = `${resLabel} Video`;
    }
  } else {
    if (isOpus) {
      tier = 9;
      codecLabel = "Opus Audio";
      shortFormat = "Audio Opus";
    } else if (isMp3) {
      tier = 10;
      codecLabel = "MP3 Audio";
      shortFormat = "Audio MP3";
    } else {
      tier = 11;
      codecLabel = "Audio";
      shortFormat = "Audio";
    }
  }

  const lang = (rec.language ?? "").toLowerCase();
  const orig = (originalLanguage ?? "").toLowerCase();
  const langParts = lang.split("-").filter(Boolean);

  let langRank: number;
  if (orig && lang === orig) {
    langRank = 0;
  } else if (orig && langParts.length > 1 && langParts[0] === orig) {
    langRank = 1;
  } else if (orig && langParts.includes(orig)) {
    langRank = 2;
  } else if (lang === "eng") {
    langRank = 3;
  } else if (lang === "deu") {
    langRank = 4;
  } else {
    langRank = 5;
  }

  return {
    recording: rec,
    tier,
    langRank,
    height,
    codecLabel,
    shortFormat,
    isAudioOnly,
  };
}

export function formatEventStreams(event: CccEventDetail): StremioStream[] {
  const ranked: RankedVodRecording[] = [];
  const seenUrls = new Set<string>();

  for (const rec of event.recordings ?? []) {
    if (!rec.recording_url || seenUrls.has(rec.recording_url)) continue;
    const item = classifyVodRecording(rec, event.original_language);
    if (!item) continue;
    seenUrls.add(rec.recording_url);
    ranked.push(item);
  }

  ranked.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.height !== b.height) return b.height - a.height;
    if (a.langRank !== b.langRank) return a.langRank - b.langRank;
    return (a.recording.language ?? "").localeCompare(b.recording.language ?? "");
  });

  const orig = (event.original_language ?? "").toLowerCase();

  return ranked.map((item) => {
    const rec = item.recording;
    const lang = (rec.language ?? "").toLowerCase();
    const isMulti = lang.includes("-");
    let langLabel: string;
    if (isMulti) {
      langLabel = `Multi (${lang})`;
    } else if (orig && lang === orig) {
      langLabel = `Original (${lang})`;
    } else if (lang) {
      langLabel = `${formatLanguageCode(lang)} (${lang})`;
    } else {
      langLabel = "Original";
    }

    const sizeLabel = formatSizeMb(rec.size);
    const descParts = [item.codecLabel, langLabel];
    if (sizeLabel) descParts.push(sizeLabel);

    const bingeGroup = `ccc-${rec.folder || item.tier}-${lang || "default"}`;

    return {
      url: rec.recording_url,
      name: `media.ccc.de\n${item.shortFormat}`,
      description: descParts.join(" • "),
      behaviorHints: {
        bingeGroup,
        filename: rec.filename || undefined,
      },
    };
  });
}

// ---- Live Streams (streaming.media.ccc.de/streams/v2.json) ----

export interface ResolvedLiveRoom {
  conference: CccLiveConference;
  groupName: string;
  room: CccLiveRoom;
  id: string;
}

export function makeLiveRoomId(conferenceSlug: string, roomSlug: string): string {
  return `ccc:live:${conferenceSlug}:${roomSlug}`;
}

export function parseLiveRoomId(
  id: string,
): { conferenceSlug: string; roomSlug: string } | null {
  if (!id.startsWith("ccc:live:")) return null;
  const rest = id.slice("ccc:live:".length);
  const sep = rest.indexOf(":");
  if (sep <= 0 || sep === rest.length - 1) return null;
  return {
    conferenceSlug: rest.slice(0, sep),
    roomSlug: rest.slice(sep + 1),
  };
}

export function flattenLiveRooms(
  conferences: CccLiveConference[],
): ResolvedLiveRoom[] {
  const results: ResolvedLiveRoom[] = [];
  for (const conference of conferences) {
    const confSlug = conference.slug || conference.mandator;
    if (!confSlug) continue;
    for (const group of conference.groups ?? []) {
      for (const room of group.rooms ?? []) {
        if (!room.slug || !Array.isArray(room.streams) || room.streams.length === 0) {
          continue;
        }
        results.push({
          conference,
          groupName: group.group,
          room,
          id: makeLiveRoomId(confSlug, room.slug),
        });
      }
    }
  }
  return results;
}

function buildLiveDescription(entry: ResolvedLiveRoom): string {
  const lines: string[] = [];
  const current = entry.room.talks?.current;
  const next = entry.room.talks?.next;

  if (current?.title) {
    const speaker = current.speaker ? ` — ${current.speaker}` : "";
    lines.push(`Now: ${current.title}${speaker}`);
  }
  if (next?.title) {
    const speaker = next.speaker ? ` — ${next.speaker}` : "";
    const time = next.fstart ? ` (${next.fstart})` : "";
    lines.push(`Next${time}: ${next.title}${speaker}`);
  }
  if (entry.conference.description?.trim()) {
    lines.push(entry.conference.description.trim());
  }
  if (lines.length === 0) {
    lines.push(`Live stream from ${entry.conference.conference} — ${entry.room.display}`);
  }
  return lines.join("\n\n");
}

export function liveRoomToMetaPreview(entry: ResolvedLiveRoom): StremioMetaPreview {
  const currentTitle = entry.room.talks?.current?.title;
  const displayName = `${entry.conference.conference}: ${entry.room.display}`;

  return {
    id: entry.id,
    type: "tv",
    name: currentTitle ? `${displayName} — ${currentTitle}` : displayName,
    poster: entry.room.thumb ?? entry.room.poster ?? undefined,
    background: entry.room.poster ?? entry.room.thumb ?? undefined,
    posterShape: "landscape",
    description: buildLiveDescription(entry),
    genres: [entry.conference.conference, entry.groupName].filter(Boolean),
  };
}

export function liveRoomToMetaDetail(entry: ResolvedLiveRoom): StremioMetaDetail {
  const preview = liveRoomToMetaPreview(entry);
  const links: StremioLink[] = [];
  if (entry.room.link) {
    links.push({
      name: "Open on streaming.media.ccc.de",
      category: "Live Stream",
      url: entry.room.link,
    });
  }
  if (entry.room.talks?.current?.url) {
    links.push({
      name: "Current Talk Info",
      category: "Schedule",
      url: entry.room.talks.current.url,
    });
  }

  return {
    ...preview,
    links: links.length > 0 ? links : undefined,
    website: entry.room.link ?? undefined,
  };
}

interface RankedLiveStream {
  stream: StremioStream;
  tier: number;
  translatedRank: number;
  height: number;
}

function liveStreamTier(variant: CccLiveStreamVariant, proto: string): number {
  const type = (variant.type ?? "").toLowerCase();
  const slug = (variant.slug ?? "").toLowerCase();
  const p = proto.toLowerCase();
  const height = variant.videoSize?.[1] ?? 0;
  const isHd = height >= 720 || slug.startsWith("hd");

  if (type === "video") {
    if (p === "hls") return isHd ? 1 : 2;
    if (p === "mp4") return isHd ? 4 : 5;
    if (p === "webm") return isHd ? 6 : 7;
    return isHd ? 8 : 9;
  }
  if (type === "dash" || p === "dash") return 3;
  if (type === "slides") return p === "hls" ? 10 : 11;
  if (type === "audio" || type === "music") {
    if (p === "opus") return 12;
    if (p === "mp3") return 13;
    return 14;
  }
  return 15;
}

export function formatLiveRoomStreams(entry: ResolvedLiveRoom): StremioStream[] {
  const ranked: RankedLiveStream[] = [];
  const seenUrls = new Set<string>();
  const currentTalk = entry.room.talks?.current?.title;

  for (const variant of entry.room.streams ?? []) {
    const urls = variant.urls ?? {};
    const height = variant.videoSize?.[1] ?? 0;
    const width = variant.videoSize?.[0] ?? 0;
    const resTag = height > 0 ? `${height}p` : variant.slug.startsWith("hd") ? "HD" : variant.slug.startsWith("sd") ? "SD" : variant.type.toUpperCase();

    for (const [proto, urlObj] of Object.entries(urls)) {
      if (!urlObj?.url || seenUrls.has(urlObj.url)) continue;
      seenUrls.add(urlObj.url);

      const protoLabel = proto.toUpperCase();
      const langTag = variant.isTranslated ? "Translated" : "Native";
      const descParts = [
        entry.room.display,
        variant.display || `${resTag} ${langTag}`,
      ];
      if (width > 0 && height > 0) {
        descParts.push(`${width}x${height}`);
      }
      if (urlObj.tech) {
        descParts.push(urlObj.tech);
      }
      if (currentTalk) {
        descParts.push(`Now: ${currentTalk}`);
      }

      ranked.push({
        tier: liveStreamTier(variant, proto),
        translatedRank: variant.isTranslated ? 1 : 0,
        height,
        stream: {
          url: urlObj.url,
          name: `CCC Live\n${protoLabel} ${resTag}`,
          description: descParts.join(" • "),
        },
      });
    }
  }

  ranked.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.translatedRank !== b.translatedRank) {
      return a.translatedRank - b.translatedRank;
    }
    return b.height - a.height;
  });

  return ranked.map((r) => r.stream);
}
