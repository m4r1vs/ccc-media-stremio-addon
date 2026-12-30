import { describe, expect, test } from "bun:test";
import {
  cleanTags,
  conferenceToMetaDetail,
  extractDayNumber,
  extractSubtitles,
  flattenLiveRooms,
  formatEventStreams,
  formatLiveRoomStreams,
  formatSizeMb,
} from "../src/formatting.ts";
import {
  FIXTURE_40C3_CONFERENCE,
  FIXTURE_EVENT_FIREFOX,
  FIXTURE_LIVE_STREAMS,
} from "./fixtures.ts";

describe("formatting helpers", () => {
  test("cleanTags strips noise codes, years, acronym, and language tags", () => {
    const cleaned = cleanTags(FIXTURE_EVENT_FIREFOX.tags, "40c3");
    expect(cleaned).toEqual(["Security and Hacking", "access", "Day 4"]);
  });

  test("extractDayNumber parses Day N tags and falls back to 1", () => {
    expect(extractDayNumber(["40c3", "Day 4"])).toBe(4);
    expect(extractDayNumber(["day 2"])).toBe(2);
    expect(extractDayNumber(["Hardware"])).toBe(1);
    expect(extractDayNumber(null)).toBe(1);
  });

  test("formatSizeMb formats MB and GB cleanly", () => {
    expect(formatSizeMb(262)).toBe("262 MB");
    expect(formatSizeMb(1228)).toBe("1.2 GB");
    expect(formatSizeMb(null)).toBeNull();
  });

  test("formatEventStreams ranks HD MP4 (orig first) > HD AV1 > HD VP9 > SD MP4 > SD WebM > Opus > MP3 and excludes subtitles", () => {
    const streams = formatEventStreams(FIXTURE_EVENT_FIREFOX);
    const urls = streams.map((s) => s.url);

    // No subtitle URLs in stream list
    expect(urls.some((u) => u.endsWith(".vtt"))).toBe(false);

    expect(urls).toEqual([
      "https://cdn.media.ccc.de/congress/2026/h264-hd/40c3-3109-eng-hd.mp4",
      "https://cdn.media.ccc.de/congress/2026/h264-hd/40c3-3109-multi-hd.mp4",
      "https://cdn.media.ccc.de/congress/2026/h264-hd/40c3-3109-deu-hd.mp4",
      "https://cdn.media.ccc.de/congress/2026/av1-hd/40c3-3109-av1-hd.webm",
      "https://cdn.media.ccc.de/congress/2026/webm-hd/40c3-3109-vp9-hd.webm",
      "https://cdn.media.ccc.de/congress/2026/h264-sd/40c3-3109-h264-sd.mp4",
      "https://cdn.media.ccc.de/congress/2026/webm-sd/40c3-3109-vp9-sd.webm",
      "https://cdn.media.ccc.de/congress/2026/opus/40c3-3109-eng.opus",
      "https://cdn.media.ccc.de/congress/2026/mp3-translated/40c3-3109-deu.mp3",
    ]);

    expect(streams[0]?.name).toBe("media.ccc.de\n1080p MP4");
    expect(streams[0]?.description).toBe("H.264 MP4 • Original (eng) • 262 MB");
    expect(streams[1]?.description).toBe("H.264 MP4 • Multi (eng-deu-fra) • 1.2 GB");
    expect(streams[7]?.name).toBe("media.ccc.de\nAudio Opus");
  });

  test("extractSubtitles extracts VTT recordings with original language first", () => {
    const subs = extractSubtitles(FIXTURE_EVENT_FIREFOX);
    expect(subs).toHaveLength(2);
    expect(subs[0]?.lang).toBe("eng");
    expect(subs[0]?.url).toBe("https://cdn.media.ccc.de/congress/2026/74023aea-eng.vtt");
    expect(subs[1]?.lang).toBe("deu");
  });

  test("conferenceToMetaDetail builds Day-based seasons with chronological episodes", () => {
    const detail = conferenceToMetaDetail(FIXTURE_40C3_CONFERENCE);
    expect(detail.id).toBe("ccc:conf:40c3");
    expect(detail.posterShape).toBe("landscape");
    expect(detail.videos).toHaveLength(3);

    // Day 1 episodes sorted chronologically: Opening (11:00) then Hardware Hacking (14:00)
    expect(detail.videos?.[0]).toMatchObject({
      id: "ccc:event:22222222-2222-5222-8222-222222222222",
      season: 1,
      episode: 1,
    });
    expect(detail.videos?.[1]).toMatchObject({
      id: "ccc:event:11111111-1111-5111-8111-111111111111",
      season: 1,
      episode: 2,
    });
    // Day 4 episode
    expect(detail.videos?.[2]).toMatchObject({
      id: "ccc:event:74023aea-c6cf-5c65-85d8-8bd005451908",
      season: 4,
      episode: 1,
    });
  });

  test("formatLiveRoomStreams ranks HLS HD native > HLS HD translated > DASH > WebM > Audio", () => {
    const rooms = flattenLiveRooms(FIXTURE_LIVE_STREAMS);
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.id).toBe("ccc:live:40c3:one");

    const streams = formatLiveRoomStreams(rooms[0]!);
    expect(streams.map((s) => s.url)).toEqual([
      "https://cdn.c3voc.de/hls/s1_native_hd.m3u8",
      "https://cdn.c3voc.de/hls/s1_translated_hd.m3u8",
      "https://cdn.c3voc.de/dash/s1/manifest.mpd",
      "https://cdn.c3voc.de/s1_native_hd.webm",
      "https://cdn.c3voc.de/s1_native.opus",
    ]);
    expect(streams[0]?.description).toContain("Fnord News Show");
  });
});
