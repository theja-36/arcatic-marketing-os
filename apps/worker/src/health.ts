import { createServer } from "node:http";

/** `GET /health` → 200 only while the Temporal worker is polling (state RUNNING), so a stuck or draining process is visible. */
export function startHealthServer(port: number, state: () => string) {
  const server = createServer((req, res) => {
    if (req.url !== "/health") return void res.writeHead(404).end();
    const s = state();
    res.writeHead(s === "RUNNING" ? 200 : 503, { "content-type": "application/json" }).end(JSON.stringify({ state: s }));
  });
  return server.listen(port);
}
