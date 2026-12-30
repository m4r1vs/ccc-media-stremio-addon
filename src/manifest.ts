import type { StremioManifest } from "./types.ts";

export const ADDON_ID = "dev.niveri.ccc-media";
export const ADDON_VERSION = "1.0.0";
export const ADDON_NAME = "media.ccc.de";
export const FEATURED_CONFERENCE = "40c3";

export const CATALOG_IDS = {
  FEATURED_40C3: "ccc-40c3",
  RECENT: "ccc-recent",
  POPULAR: "ccc-popular",
  CONFERENCES: "ccc-conferences",
  LIVE: "ccc-live",
} as const;

export const GENRES_40C3: string[] = [
  "Day 1",
  "Day 2",
  "Day 3",
  "Day 4",
  "English",
  "German",
  "Security and Hacking",
  "Ethics, Society and Politics",
  "Hardware",
  "Art, Culture and Beauty",
  "Science",
  "Chaos Community Creations",
  "Sendezentrum Bühne",
  "Entertainment",
];

export const MANIFEST: StremioManifest = {
  id: ADDON_ID,
  version: ADDON_VERSION,
  name: ADDON_NAME,
  description:
    "Watch Chaos Computer Club talks (including 40C3: Model Citizens), past conferences, and live streams from media.ccc.de.",
  logo: "https://media.ccc.de/apple-touch-icon.png",
  types: ["movie", "series", "tv"],
  idPrefixes: ["ccc:"],
  resources: [
    "catalog",
    {
      name: "meta",
      types: ["movie", "series", "tv"],
      idPrefixes: ["ccc:"],
    },
    {
      name: "stream",
      types: ["movie", "series", "tv"],
      idPrefixes: ["ccc:"],
    },
    {
      name: "subtitles",
      types: ["movie", "series"],
      idPrefixes: ["ccc:"],
    },
  ],
  catalogs: [
    {
      type: "movie",
      id: CATALOG_IDS.FEATURED_40C3,
      name: "40C3: Model Citizens",
      extra: [
        { name: "genre", isRequired: false, options: GENRES_40C3 },
        { name: "search", isRequired: false },
        { name: "skip", isRequired: false },
      ],
    },
    {
      type: "movie",
      id: CATALOG_IDS.RECENT,
      name: "CCC Recent Talks",
      extra: [
        { name: "search", isRequired: false },
        { name: "skip", isRequired: false },
      ],
    },
    {
      type: "movie",
      id: CATALOG_IDS.POPULAR,
      name: "CCC Popular Talks",
      extra: [{ name: "skip", isRequired: false }],
    },
    {
      type: "series",
      id: CATALOG_IDS.CONFERENCES,
      name: "CCC Conferences",
      extra: [
        { name: "search", isRequired: false },
        { name: "skip", isRequired: false },
      ],
    },
    {
      type: "tv",
      id: CATALOG_IDS.LIVE,
      name: "CCC Live Streams",
      extra: [],
    },
  ],
  behaviorHints: {
    adult: false,
    p2p: false,
  },
};
