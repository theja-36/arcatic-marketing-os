// Shared by smoke.mjs and journeys.mjs: builds the web app against the fixture backend, starts both,
// and drives an installed Chrome or Chromium headless over the DevTools protocol. No downloads.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const WEB_DIR = join(ROOT, "apps/web");
export const OUT = join(ROOT, "docs/evidence/ui");
export const API = "http://127.0.0.1:4599";
export const WEB = "http://127.0.0.1:4600";
const CHROME = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && existsSync(p));
if (!CHROME) { console.error("No Chrome or Chromium found; set CHROME_PATH."); process.exit(2); }

const webEnv = {
  ...process.env, NEXT_DIST_DIR: ".next-uitest", NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture", NEXT_PUBLIC_API_URL: API,
  NEXT_PUBLIC_LOCAL_DEMO: "0", NEXT_PUBLIC_DEMO_PASSWORD: "",
};

export const ids = { w: "00000000-0000-4000-8000-0000000000b1", b: "00000000-0000-4000-8000-0000000000c1", x: "00000000-0000-4000-8000-0000000000ff" };
export const VIEWS = { desktop: { width: 1280, height: 800, mobile: false }, mobile: { width: 390, height: 844, mobile: true } };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [];
const profile = mkdtempSync(join(tmpdir(), "arcatic-ui-"));
const cleanup = () => { for (const c of children) { try { process.kill(-c.pid, "SIGTERM"); } catch { /* gone */ } } try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* in use */ } };
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));

function start(cmd, argv, opts) {
  const c = spawn(cmd, argv, { ...opts, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  c.stdout.on("data", (d) => (log += d)); c.stderr.on("data", (d) => (log += d));
  c.logs = () => log;
  children.push(c);
  return c;
}
async function reachable(url, proc, label) {
  for (let i = 0; i < 120; i++) {
    try { await fetch(url); return; } catch { await sleep(500); }
  }
  throw new Error(`${label} did not start:\n${proc.logs().slice(-2000)}`);
}
let handler = () => {};
export const listen = (fn) => (handler = fn ?? (() => {}));
export let send;

/** Build (unless told not to), start the fixture backend, the web app and the browser. */
export async function boot({ build = true, browser = true, env = {} } = {}) {
  for (const url of [`${API}/__problems`, WEB]) {
    const busy = await fetch(url).then(() => true, () => false);
    if (busy) { console.error(`${url} is already in use; stop whatever is on it first.`); process.exit(2); }
  }

  if (build) {
    const keep = ["tsconfig.json", "next-env.d.ts"].map((f) => [join(WEB_DIR, f), readFileSync(join(WEB_DIR, f))]);
    try { execFileSync("npx", ["--no-install", "next", "build"], { cwd: WEB_DIR, env: { ...webEnv, ...env }, stdio: ["ignore", "ignore", "inherit"] }); }
    finally { for (const [path, content] of keep) writeFileSync(path, content); }   // Next rewrites these for a custom folder
  }
  // a bare environment: no provider key or "live" switch from the shell can reach the fixture backend
  const fixture = start("npx", ["--no-install", "tsx", "scripts/ui/fixture-stack.ts"], { cwd: ROOT, env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  const web = start("npx", ["--no-install", "next", "start", "-p", "4600", "-H", "127.0.0.1"], { cwd: WEB_DIR, env: { ...webEnv, ...env } });
  await reachable(`${API}/__problems`, fixture, "fixture backend");
  await reachable(`${WEB}/offline`, web, "web app");

  if (!browser) return () => {};

  // ---- browser ---------------------------------------------------------------
  const chrome = start(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-sync", "--hide-scrollbars", "about:blank"], {});
  let endpoint;
  for (let i = 0; i < 100 && !endpoint; i++) {
    try { const [port, path] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n"); endpoint = `ws://127.0.0.1:${port}${path}`; } catch { await sleep(200); }
  }
  if (!endpoint) throw new Error(`Chrome did not start:\n${chrome.logs().slice(-1000)}`);
  const ws = new WebSocket(endpoint);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w?.rej(new Error(`${w.method}: ${d.error.message}`)); else w?.res(d.result); }
    else handler(d);
  };
  send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => { waiting.delete(id); rej(new Error(`${method} timed out`)); }, 30_000);
    waiting.set(id, { method, res: (v) => (clearTimeout(timer), res(v)), rej: (e) => (clearTimeout(timer), rej(e)) });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
  });
  return () => ws.close();
}

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
export async function sessionCookie() {
  const s = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: "POST" })).json();
  return { name: "sb-127-auth-token", value: `base64-${b64(s)}`, url: WEB, path: "/", sameSite: "Lax" };
}

export async function openPage(view, theme) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  for (const d of ["Page", "Runtime", "Network", "Log"]) await s(`${d}.enable`);
  await s("Emulation.setDeviceMetricsOverride", { ...VIEWS[view], deviceScaleFactor: 1 });
  await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] });
  return { s, sessionId, close: () => send("Target.disposeBrowserContext", { browserContextId }) };
}

