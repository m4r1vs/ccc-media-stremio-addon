// ---- media.ccc.de Public API Types ----

export interface CccConferenceSummary {
  acronym: string;
  aspect_ratio: string | null;
  created_at: string | null;
  updated_at: string | null;
  title: string;
  schedule_url: string | null;
  slug: string;
  event_last_released_at: string | null;
  link: string | null;
  description: string | null;
  webgen_location: string | null;
  logo_url: string | null;
  images_url: string | null;
  recordings_url: string | null;
  url: string;
}

export interface CccConferenceDetail extends CccConferenceSummary {
  events: CccEventSummary[];
}

export interface CccEventSummary {
  guid: string;
  title: string;
  subtitle: string | null;
  slug: string;
  link: string | null;
  description: string | null;
  original_language: string | null;
  persons: string[] | null;
  view_count?: number;
  promoted?: boolean;
  date: string | null;
  release_date: string | null;
  updated_at: string | null;
  tags: string[] | null;
  length: number | null;
  duration?: number | null;
  thumb_url: string | null;
  poster_url: string | null;
  timeline_url?: string | null;
  thumbnails_url?: string | null;
  frontend_link: string | null;
  url: string;
  conference_title?: string | null;
  conference_url?: string | null;
}

export interface CccRecording {
  length: number | null;
  mime_type: string;
  language: string;
  filename: string;
  state: string;
  folder: string;
  high_quality: boolean;
  width: number | null;
  height: number | null;
  updated_at: string | null;
  label?: string | null;
  size: number | null; // Size in megabytes (MB)
  recording_url: string;
  url: string;
  event_url: string;
  conference_url: string;
}

export interface CccEventDetail extends CccEventSummary {
  recordings: CccRecording[];
}

// ---- streaming.media.ccc.de/streams/v2.json Types ----

export interface CccLiveTalk {
  guid?: string;
  code?: string;
  track?: string;
  title?: string;
  speaker?: string;
  url?: string;
  special?: string;
  start?: number;
  end?: number;
  duration?: number;
  tstart?: string;
  tend?: string;
  fstart?: string;
  fend?: string;
}

export interface CccLiveStreamUrl {
  display: string;
  tech: string;
  url: string;
}

export interface CccLiveStreamVariant {
  slug: string;
  display: string;
  type: "video" | "slides" | "audio" | "music" | "dash" | string;
  isTranslated: boolean;
  videoSize: [number, number] | null;
  urls: Record<string, CccLiveStreamUrl>;
}

export interface CccLiveRoom {
  guid: string;
  slug: string;
  schedulename: string;
  thumb: string | null;
  poster: string | null;
  link: string | null;
  display: string;
  stream: string;
  talks?: {
    current?: CccLiveTalk | null;
    next?: CccLiveTalk | null;
  };
  streams: CccLiveStreamVariant[];
}

export interface CccLiveGroup {
  group: string;
  rooms: CccLiveRoom[];
}

export interface CccLiveConference {
  mandator: string;
  conference: string;
  slug: string;
  author?: string | null;
  description?: string | null;
  keywords?: string | null;
  schedule?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  isCurrentlyStreaming?: boolean;
  groups: CccLiveGroup[];
}

// ---- Stremio Addon Protocol Types ----

export type StremioContentType = "movie" | "series" | "channel" | "tv";

export interface StremioCatalogExtra {
  name: "search" | "genre" | "skip";
  isRequired?: boolean;
  options?: string[];
  optionsLimit?: number;
}

export interface StremioCatalogDefinition {
  type: StremioContentType;
  id: string;
  name: string;
  extra?: StremioCatalogExtra[];
}

export interface StremioManifest {
  id: string;
  version: string;
  name: string;
  description: string;
  logo?: string;
  background?: string;
  types: StremioContentType[];
  resources: Array<
    | string
    | {
        name: string;
        types: StremioContentType[];
        idPrefixes?: string[];
      }
  >;
  idPrefixes: string[];
  catalogs: StremioCatalogDefinition[];
  behaviorHints?: {
    adult?: boolean;
    p2p?: boolean;
    configurable?: boolean;
    configurationRequired?: boolean;
  };
}

export interface StremioLink {
  name: string;
  category: string;
  url: string;
}

export interface StremioVideo {
  id: string;
  title: string;
  released: string;
  season?: number;
  episode?: number;
  thumbnail?: string;
  overview?: string;
}

export interface StremioMetaPreview {
  id: string;
  type: StremioContentType;
  name: string;
  poster?: string;
  posterShape?: "square" | "poster" | "landscape";
  background?: string;
  description?: string;
  releaseInfo?: string;
  genres?: string[];
}

export interface StremioMetaDetail extends StremioMetaPreview {
  runtime?: string;
  released?: string;
  director?: string[];
  cast?: string[];
  links?: StremioLink[];
  website?: string;
  videos?: StremioVideo[];
}

export interface StremioStream {
  url: string;
  name?: string;
  description?: string;
  behaviorHints?: {
    notWebReady?: boolean;
    bingeGroup?: string;
    filename?: string;
  };
}

export interface StremioSubtitle {
  id: string;
  url: string;
  lang: string;
}

export interface CatalogExtraArgs {
  skip?: number;
  search?: string;
  genre?: string;
}
