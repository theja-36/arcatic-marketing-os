// Screen checks in a real browser, with no downloads: drives an installed Chrome or Chromium headless
// over the DevTools protocol, against the fixture backend (fixture-stack.ts).
//
//   node scripts/ui/smoke.mjs                 build, then check every route
//   node scripts/ui/smoke.mjs --no-build      reuse the last fixture build
//   node scripts/ui/smoke.mjs --only=members  routes whose name contains the text
//
// Writes docs/evidence/ui/{report.json,README.md,*.jpg}. Exits 1 on a hard failure.
// It checks what screens do with an empty workspace, a failing server and a slow server. It is not
// evidence that a feature works: there is no database and no provider behind it.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { API, OUT, WEB, VIEWS, ids, sleep, boot, listen, openPage, sessionCookie } from "./harness.mjs";

const args = new Set(process.argv.slice(2));
const only = [...args].find((a) => a.startsWith("--only="))?.slice(7);

const W = `/w/${ids.w}`, B = `${W}/b/${ids.b}`;
const ROUTES = [
  ["sign-in", "/sign-in", { anonymous: true }], ["offline", "/offline", { anonymous: true }], ["onboarding", "/onboarding"], ["invite", "/invite/not-a-real-token"],
  ["home", W], ["brands", `${W}/brands`], ["jobs", `${W}/jobs`], ["media", `${W}/media`],
  ...["ads", "api-keys", "audit", "billing", "channels", "integrations", "members"].map((s) => [`settings-${s}`, `${W}/settings/${s}`]),
  ...["ads", "analytics", "brief", "calendar", "campaigns", "community", "content", "create", "create/classic", "insights", "kit", "knowledge", "onboarding", "planner", "projects", "repurpose", "review", "seo", "services", "strategy", "videos"]
    .map((s) => [`brand-${s.replace("/", "-")}`, `${B}/${s}`]),
  ...["ads", "campaigns", "content", "create", "projects", "services", "videos"].map((s) => [`missing-${s}`, `${B}/${s}/${ids.x}`, { missing: true }]),
  ["desk", "/desk"], ["desk-missing", `/desk/${ids.x}`, { missing: true }], ["mobile", "/m"], ["mobile-workspace", `/m/${ids.w}`],
].filter(([name]) => !only || name.includes(only));

const close = await boot({ build: !args.has("--no-build") });

/** Runs inside the page. */
function inspect() {
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0; };
  const srOnly = (el) => !!el.closest(".sr-only, [aria-hidden=true]");
  const describe = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.getAttribute("type") ? `[type=${el.getAttribute("type")}]` : ""} "${(el.textContent || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  const named = (el) => !!(el.getAttribute("aria-label")?.trim() || el.getAttribute("aria-labelledby") || el.getAttribute("title")?.trim() || el.labels?.length);
  const issues = {};
  const add = (k, v) => (issues[k] ??= []).push(v);

  for (const el of document.querySelectorAll("input:not([type=hidden]), select, textarea")) if (visible(el) && !named(el)) add("unlabelledField", describe(el));
  for (const el of document.querySelectorAll("button, a[href], [role=button]")) {
    if (!visible(el)) continue;
    if (!(el.textContent.trim() || el.getAttribute("aria-label")?.trim() || el.getAttribute("title")?.trim() || el.querySelector("img[alt]:not([alt=''])"))) add("unnamedControl", el.outerHTML.slice(0, 120));
  }
  for (const el of document.querySelectorAll("img")) if (!el.hasAttribute("alt")) add("imageWithoutAlt", el.src.slice(-60));
  const h1 = [...document.querySelectorAll("h1")].filter(visible).length;
  if (h1 !== 1) add("headingOne", `${h1} visible h1`);
  if (!document.querySelector("main")) add("noMainLandmark", "no <main>");
  if (!document.getElementById("main")) add("skipLinkTarget", "nothing has id=main for the skip link");

  const overflow = document.documentElement.scrollWidth - window.innerWidth;
  if (overflow > 1) {
    const wide = [...document.querySelectorAll("body *")].filter((e) => visible(e) && e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 4).map(describe);
    add("horizontalOverflow", `${overflow}px: ${wide.join("; ")}`);
  }

  // contrast of visible text, composited with a canvas so any CSS colour syntax works
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const paint = (colors) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1, 1); for (const c of colors) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); } return ctx.getImageData(0, 0, 1, 1).data; };
  const lum = (d) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(d[0]) + 0.7152 * f(d[1]) + 0.0722 * f(d[2]); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || seen.has(el) || !visible(el) || srOnly(el) || el.closest("button:disabled, [aria-disabled=true], option, nextjs-portal")) continue;
    seen.add(el);
    const chain = []; let gradient = false;
    for (let a = el; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.backgroundImage !== "none") gradient = true; chain.unshift(s.backgroundColor); }
    if (gradient) continue;
    const style = getComputedStyle(el);
    const bg = paint(chain), fg = paint([...chain, style.color]);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(style.fontSize), large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.05) add("lowContrast", `${ratio.toFixed(2)}:1 ${describe(el)}`);
  }

  if (window.innerWidth < 500) {
    for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select")) {
      if (!visible(el) || srOnly(el) || (el.tagName === "A" && getComputedStyle(el).display === "inline")) continue;   // links in running text are exempt
      const r = (el.closest("label") ?? el).getBoundingClientRect();
      if (r.width < 24 || r.height < 24) add("smallTouchTarget", `${Math.round(r.width)}×${Math.round(r.height)} ${describe(el)}`);
    }
  }
  const text = document.body.innerText;
  const junk = text.match(/\[object Object\]|\bundefined\b|\bNaN\b|Invalid Date/g);
  if (junk) add("junkText", [...new Set(junk)].join(", "));
  const moving = document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches && moving.length) add("motionDespitePreference", `${moving.length} endless animation(s)`);
  return { issues, text: text.replace(/\s+/g, " ").trim(), title: document.title, alerts: document.querySelectorAll("[role=alert]").length, busy: !!document.querySelector("[aria-busy=true], [role=progressbar], .skeleton, .animate-pulse") };
}

async function visit(path, { view, theme, anonymous, shot, settleMs = 8000, keyboard = false }) {
  const page = await openPage(view, theme);
  const errors = [];
  const inflight = new Set();
  let lastActivity = Date.now();
  listen((e) => {
    if (e.sessionId !== page.sessionId) return;
    const p = e.params;
    if (e.method === "Runtime.exceptionThrown") errors.push(`exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split("\n")[0]}`);
    if (e.method === "Runtime.consoleAPICalled" && p.type === "error") errors.push(`console: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200)}`);
    if (e.method === "Log.entryAdded" && p.entry.level === "error" && !/Failed to load resource|WebSocket/.test(p.entry.text)) errors.push(`log: ${p.entry.text.slice(0, 200)}`);
    if (e.method === "Network.requestWillBeSent" && p.type !== "WebSocket") { inflight.add(p.requestId); lastActivity = Date.now(); }
    if (e.method === "Network.loadingFinished" || e.method === "Network.loadingFailed") { inflight.delete(p.requestId); lastActivity = Date.now(); }
  });
  try {
    if (!anonymous) await page.s("Network.setCookie", await sessionCookie());
    await page.s("Page.navigate", { url: WEB + path });
    const started = Date.now();
    await sleep(300);
    while (Date.now() - started < settleMs && !(inflight.size === 0 && Date.now() - lastActivity > 600)) await sleep(100);
    await sleep(150);
    const { result, exceptionDetails } = await page.s("Runtime.evaluate", { expression: `({ ...(${inspect})(), path: location.pathname })`, returnByValue: true });
    if (exceptionDetails) throw new Error(`inspection failed: ${exceptionDetails.exception?.description}`);
    const out = { ...result.value, errors: [...new Set(errors)] };
    if (shot) {
      const { data } = await page.s("Page.captureScreenshot", { format: "jpeg", quality: 55 });
      writeFileSync(join(OUT, shot), Buffer.from(data, "base64"));
    }
    if (keyboard) {
      // tab through the first controls: each must be visibly focused
      const hidden = [];
      for (let i = 0; i < 25; i++) {
        await page.s("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await page.s("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        const r = await page.s("Runtime.evaluate", { returnByValue: true, expression: `(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); const r = e.getBoundingClientRect();
          const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
          return ring && r.width > 1 && r.height > 1 ? null : e.outerHTML.slice(0, 100); })()` });
        if (r.result.value) hidden.push(r.result.value);
      }
      if (hidden.length) out.issues.focusNotVisible = [...new Set(hidden)];
    }
    return out;
  } finally {
    listen();
    await page.close();
  }
}

const HARD = ["horizontalOverflow", "unlabelledField", "unnamedControl", "imageWithoutAlt", "junkText"];
const setMode = (m) => fetch(`${API}/__mode?m=${m}`, { method: "POST" });
mkdirSync(OUT, { recursive: true });
const report = [];
for (const [name, path, opt = {}] of ROUTES) {
  await fetch(`${API}/__problems`);   // clear
  await setMode("ok");
  const entry = { name, path, views: {} };
  for (const view of Object.keys(VIEWS)) {
    for (const theme of ["light", "dark"]) {
      const r = await visit(path, { view, theme, anonymous: opt.anonymous, shot: `${name}--${view}-${theme}.jpg`, keyboard: view === "desktop" && theme === "light" });
      entry.views[`${view}-${theme}`] = { issues: r.issues, errors: r.errors, landedOn: r.path, stillLoading: /Loading…/.test(r.text) };
    }
  }
  entry.apiProblems = [...new Set((await (await fetch(`${API}/__problems`)).json()).map((p) => `${p.status} ${p.method} ${p.path}`))];
  if (!opt.anonymous && name !== "offline") {
    await setMode("error");
    const failed = await visit(path, { view: "desktop", theme: "light", shot: `${name}--server-error.jpg` });
    entry.serverError = { saysSomething: failed.alerts > 0 || /failing on purpose|couldn.t|could not|failed|wrong|try again|not found|unavailable/i.test(failed.text), stillLoading: /Loading…/.test(failed.text), errors: failed.errors, excerpt: failed.text.slice(0, 200) };
    await setMode("slow");
    const slow = await visit(path, { view: "desktop", theme: "light", settleMs: 1500 });
    entry.slow = { showsProgress: slow.busy || /loading|checking|please wait|preparing|…/i.test(slow.text), excerpt: slow.text.slice(0, 200) };
    await setMode("ok");
  }
  report.push(entry);
  const found = Object.values(entry.views).flatMap((v) => [...Object.keys(v.issues), ...(v.errors.length ? ["errors"] : [])]);
  console.log(`${name.padEnd(28)} ${[...new Set(found)].join(", ") || "ok"}${entry.serverError && !entry.serverError.saysSomething ? "  | no message on server error" : ""}${entry.slow && !entry.slow.showsProgress ? "  | nothing shown while loading" : ""}`);
}

// ---- report ----------------------------------------------------------------
const rows = report.map((e) => {
  const kinds = new Map();
  for (const [view, v] of Object.entries(e.views)) {
    for (const k of Object.keys(v.issues)) kinds.set(k, [...(kinds.get(k) ?? []), view]);
    if (v.errors.length) kinds.set("errors", [...(kinds.get("errors") ?? []), view]);
  }
  return { e, kinds };
});
const hard = rows.filter(({ e, kinds }) => HARD.some((k) => kinds.has(k)) || Object.values(e.views).some((v) => v.errors.some((x) => x.startsWith("exception"))));
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 1) + "\n");
writeFileSync(join(OUT, "README.md"), [
  "# Screen checks",
  "",
  `Generated by \`node scripts/ui/smoke.mjs\` on ${new Date().toISOString().slice(0, 10)}. ${report.length} routes × desktop/mobile × light/dark, plus a failing and a slow server.`,
  "",
  "**Fixture backend:** the real API routes over an in-memory store holding one owner, one workspace and one brand. No database, realtime, provider or real data. A pass says the screen renders and behaves; it does **not** say the feature works. Screenshots are the first screenful only. Contrast is not measured over gradients.",
  "",
  `| Screen | Findings | Server failing | Server slow | API refusals while empty |`,
  `|---|---|---|---|---|`,
  ...rows.map(({ e, kinds }) => `| [${e.name}](${e.name}--desktop-light.jpg) | ${[...kinds].map(([k, v]) => `${k} (${v.length}/4)`).join(", ") || "none"} | ${!e.serverError ? "–" : e.serverError.saysSomething ? "message" : e.serverError.stillLoading ? "**stuck loading**" : "**no message**"} | ${!e.slow ? "–" : e.slow.showsProgress ? "shows progress" : "**nothing**"} | ${e.apiProblems.length} |`),
  "",
  "Details for every finding are in `report.json`.",
  "",
].join("\n"));
console.log(`\n${report.length} routes checked; ${hard.length} with hard failures (${hard.map((h) => h.e.name).join(", ") || "none"}). Report: docs/evidence/ui/README.md`);
close();
process.exit(hard.length ? 1 : 0);
