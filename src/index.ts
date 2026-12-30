import { chmodSync, unlinkSync } from "node:fs";
import { createRouter } from "./router.ts";

function removeSocketFile(socketPath: string): void {
  try {
    unlinkSync(socketPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
      console.error(`[ccc-stremio] Failed to remove socket ${socketPath}:`, err);
    }
  }
}

const socketPath = process.env.SOCKET_PATH?.trim();
const configuredOrigin = process.env.ORIGIN?.trim() || undefined;
const handleRequest = createRouter({ origin: configuredOrigin });

let server: ReturnType<typeof Bun.serve>;

if (socketPath) {
  removeSocketFile(socketPath);
  server = Bun.serve({
    unix: socketPath,
    fetch: handleRequest,
  });
  try {
    chmodSync(socketPath, 0o666);
  } catch {
    // Systemd UMask=0000 also handles socket permissions
  }
  console.log(`[ccc-stremio] Listening on unix://${socketPath}`);
} else {
  const hostname = process.env.HOSTNAME?.trim() || "127.0.0.1";
  const parsedPort = Number.parseInt(process.env.PORT ?? "7000", 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 7000;
  server = Bun.serve({
    hostname,
    port,
    fetch: handleRequest,
  });
  console.log(`[ccc-stremio] Listening on http://${hostname}:${server.port}`);
}

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[ccc-stremio] Received ${signal}, shutting down...`);
  server.stop(true);
  if (socketPath) {
    removeSocketFile(socketPath);
  }
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
