import { MANIFEST } from "./manifest.ts";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderLandingPage(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const manifestUrl = `${cleanOrigin}/manifest.json`;
  const stremioUrl = manifestUrl.replace(/^https?:\/\//i, "stremio://");

  const catalogList = MANIFEST.catalogs
    .map(
      (c) =>
        `<li><span class="badge">${escapeHtml(c.type)}</span> <strong>${escapeHtml(c.name)}</strong></li>`,
    )
    .join("\n        ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(MANIFEST.name)} — Stremio Addon</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0c0e13;
      --panel: #141821;
      --border: #262d3d;
      --text: #eef2f7;
      --muted: #98a4b8;
      --accent: #7b5bf5;
      --accent-hover: #8f74ff;
      --ok: #3ad29f;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: radial-gradient(circle at top, #181f2e 0%, var(--bg) 60%);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.5;
    }
    main {
      width: 100%;
      max-width: 640px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
    }
    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    .header img {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      background: #000;
    }
    h1 {
      margin: 0;
      font-size: 1.65rem;
      line-height: 1.2;
    }
    .version {
      color: var(--muted);
      font-size: 0.875rem;
    }
    .desc {
      color: var(--muted);
      margin: 0 0 24px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 20px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 20px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 0.95rem;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid transparent;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn-primary {
      background: var(--accent);
      color: #fff;
    }
    .btn-primary:hover {
      background: var(--accent-hover);
    }
    .btn-secondary {
      background: transparent;
      color: var(--text);
      border-color: var(--border);
    }
    .btn-secondary:hover {
      border-color: var(--muted);
    }
    .url-box {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--bg);
      border: 1px solid var(--border);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85rem;
      overflow-x: auto;
      margin-bottom: 24px;
      color: var(--muted);
    }
    h2 {
      font-size: 0.9rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin: 0 0 10px;
    }
    ul {
      list-style: none;
      padding: 0;
      margin: 0 0 24px;
      display: grid;
      gap: 8px;
    }
    li {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.95rem;
    }
    .badge {
      display: inline-block;
      min-width: 58px;
      text-align: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      background: rgba(123, 91, 245, 0.16);
      color: #c2b3ff;
      border: 1px solid rgba(123, 91, 245, 0.35);
    }
    footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      font-size: 0.82rem;
      color: var(--muted);
    }
    .status-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok);
      margin-right: 6px;
    }
    footer a {
      color: var(--muted);
    }
  </style>
</head>
<body>
  <main>
    <div class="header">
      <img src="${escapeHtml(MANIFEST.logo ?? "")}" alt="media.ccc.de logo" />
      <div>
        <h1>${escapeHtml(MANIFEST.name)}</h1>
        <div class="version">Stremio Addon v${escapeHtml(MANIFEST.version)} • <code>${escapeHtml(MANIFEST.id)}</code></div>
      </div>
    </div>

    <p class="desc">${escapeHtml(MANIFEST.description)}</p>

    <div class="actions">
      <a class="btn btn-primary" href="${escapeHtml(stremioUrl)}">Install in Stremio</a>
      <button class="btn btn-secondary" id="copy-btn" type="button">Copy Manifest URL</button>
    </div>

    <div class="url-box" id="manifest-url">${escapeHtml(manifestUrl)}</div>

    <h2>Included Catalogs</h2>
    <ul>
        ${catalogList}
    </ul>

    <footer>
      <span><span class="status-dot"></span>Online • Powered by media.ccc.de &amp; streaming.media.ccc.de</span>
      <span><a href="/manifest.json">manifest.json</a> • <a href="/health">health</a></span>
    </footer>
  </main>

  <script>
    const btn = document.getElementById("copy-btn");
    const url = ${JSON.stringify(manifestUrl)};
    btn?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = "Copy Manifest URL"; }, 1800);
      } catch {
        window.prompt("Copy manifest URL:", url);
      }
    });
  </script>
</body>
</html>
`;
}
