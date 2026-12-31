# media.ccc.de Stremio Addon

A zero-dependency Bun + TypeScript Stremio addon for watching [media.ccc.de](https://media.ccc.de) VoD talks (including **40C3: Model Citizens** and all historical CCC conferences) as well as live streams from [streaming.media.ccc.de](https://streaming.media.ccc.de).

## Features

- **40C3: Model Citizens (`ccc-40c3`)**: Browse 40C3 talks with filtering by Day (`Day 1`–`Day 4`), language (`English`, `German`), and tracks, plus full local search.
- **CCC Recent & Popular Talks (`ccc-recent`, `ccc-popular`)**: Latest and most popular talks across `media.ccc.de`, with global upstream search on `ccc-recent`.
- **CCC Conferences (`ccc-conferences`)**: All CCC conferences sorted newest-first as Stremio series, with talks organized by `Day N` seasons in chronological episode order.
- **CCC Live Streams (`ccc-live`)**: Live conference rooms from `streaming.media.ccc.de/streams/v2.json` with HLS/DASH/WebM/audio streams and current/next talk info (returns empty gracefully when no conference is live).
- **Ranked Direct HTTPS Streams & Subtitles**: Prefers `1080p H.264 MP4` (original language first), followed by `1080p AV1/VP9 WebM`, SD video, and audio-only fallbacks; automatically serves `.vtt`/`.srt` subtitles, linked straight from their storage host and without those that the API lists but were never uploaded.
- **In-memory SWR Cache**: TTL cache with stale-while-revalidate and in-flight deduplication.
- **Unix Socket & TCP Support**: Binds `SOCKET_PATH` (for NixOS `bun-sites` / Nginx reverse proxy) or falls back to `HOSTNAME` (default `127.0.0.1`) + `PORT` (default `7000`).

## Local Development

```bash
# Enter Nix dev shell (provides bun)
nix develop

# Run tests
bun test

# Start dev server on http://127.0.0.1:7000
bun run dev
```

## Nix Build

```bash
nix build .#default
./result/bin/ccc-stremio
```

### Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `SOCKET_PATH` | *(unset)* | Unix domain socket path to bind (removes stale socket before bind and on shutdown). |
| `HOSTNAME` | `127.0.0.1` | TCP bind hostname when `SOCKET_PATH` is unset. |
| `PORT` | `7000` | TCP bind port when `SOCKET_PATH` is unset. |
| `ORIGIN` | *(auto)* | Canonical public origin (e.g. `https://ccc.niveri.dev`) for the landing page's `stremio://` install button. |
