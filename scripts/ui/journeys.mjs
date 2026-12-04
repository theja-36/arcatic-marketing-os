// Core journeys clicked through in a real browser (installed Chrome, headless; no downloads).
//
//   node scripts/ui/journeys.mjs              build, then run every journey
//   node scripts/ui/journeys.mjs --no-build   reuse the last fixture build
//
// Real web app and real API routes over an in-memory store: this proves the screens and routes work
// together. It does NOT exercise Postgres, row-level security, Temporal or any provider, so only
// journeys that need none of those are here. Exits 1 if any step fails.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { API, OUT, WEB, ids, sleep, boot, listen, openPage, sessionCookie } from "./harness.mjs";

const W = `/w/${ids.w}`, B = `${W}/b/${ids.b}`;
const EMAIL = "fixture@example.test", WORKSPACE = "UI fixture workspace";

const close = await boot({ build: !process.argv.includes("--no-build") });

async function browser(view) {
  const page = await openPage(view, "light");
  const exceptions = [];
  listen((e) => { if (e.sessionId === page.sessionId && e.method === "Runtime.exceptionThrown") exceptions.push(e.params.exceptionDetails.exception?.description?.split("\n")[0] ?? e.params.exceptionDetails.text); });
  await page.s("Network.setCookie", await sessionCookie());
  const run = async (expression) => {
    const { result, exceptionDetails } = await page.s("Runtime.evaluate", { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** Wait until the expression is truthy. */
  const until = async (expression, what, ms = 10_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      try { const v = await run(expression); if (v) return v; } catch { /* page is navigating */ }
    }
    throw new Error(`Timed out waiting for ${what}. Screen says: ${(await run("document.querySelector('main')?.innerText ?? document.body.innerText")).replace(/\s+/g, " ").slice(0, 300)}`);
  };
  const shows = (text) => until(`document.body.innerText.includes(${JSON.stringify(text)})`, `“${text}”`);
  /** A control found by its accessible label or placeholder; React hydrates before we touch it. */
  const field = (label) => `[...document.querySelectorAll("input, textarea, select")].find((e) => e.getAttribute("aria-label") === ${JSON.stringify(label)} || e.placeholder === ${JSON.stringify(label)})`;
  // the screen's own controls win over same-named ones in the header
  const button = (text) => `[...document.querySelectorAll("main button, main a[href]"), ...document.querySelectorAll("button, a[href]")].find((e) => e.textContent.trim() === ${JSON.stringify(text)} && !e.disabled)`;
  return {
    exceptions, run, until, shows, field,
    async go(path) {
      await page.s("Page.navigate", { url: WEB + path });
      await until(`location.pathname === ${JSON.stringify(path)} && document.readyState === "complete" && !!document.querySelector("h1")`, path);
      await sleep(500);   // let the first requests settle
    },
    async type(label, value) {
      await until(`!!(${field(label)})`, `the “${label}” field`);
      await run(`(() => { const e = ${field(label)}; e.focus(); e.select?.(); })()`);
      await page.s("Input.insertText", { text: value });
    },
    async click(text) {
      await until(`!!(${button(text)})`, `the “${text}” button`);
      await run(`(${button(text)}).click()`);
    },
    close: page.close,
  };
}

const apiFetch = async (path) => {
  const token = (await (await fetch(`${API}/auth/v1/token`, { method: "POST" })).json()).access_token;
  return fetch(`${API}/v1${path}`, { headers: { authorization: `Bearer ${token}` } });
};

const JOURNEYS = [
  ["Write a draft by hand, save a version, reload, export", "desktop", async (p) => {
    // without an approved Brand Kit the screen says so and does not offer the button
    await p.go(`${B}/create`);
    await p.shows("Approve a Brand Kit version before writing");
    await fetch(`${API}/__kit`, { method: "POST" });
    await p.go(`${B}/create`);
    await p.type("Title", "Journey draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && document.querySelector("h1")?.textContent === "Journey draft"`, "the editor");
    const id = (await p.run("location.pathname")).split("/").pop();
    await p.until(`!!document.querySelector("main textarea")`, "an editable block");
    await p.run(`document.querySelector("main textarea").focus()`);
    await p.type(await p.run(`document.querySelector("main textarea").getAttribute("aria-label")`), "Fresh bread every morning.");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    await p.go(`${B}/content/${id}`);
    await p.until(`[...document.querySelectorAll("main textarea")].some((e) => e.value === "Fresh bread every morning.")`, "the saved text after a reload");
    await p.shows("v2");
    const out = await apiFetch(`/workspaces/${ids.w}/brands/${ids.b}/content/${id}/export?format=txt`);
    const text = await out.text();
    if (out.status !== 200 || !text.includes("Fresh bread every morning.")) throw new Error(`export: ${out.status} ${text.slice(0, 120)}`);
    await p.go(`${B}/content`);
    await p.shows("Journey draft");
  }],
  ["Copy a draft to another channel; the copies link to each other", "desktop", async (p) => {
    await p.go(`${B}/create`);
    await p.type("Title", "Channel draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && !!document.querySelector("main textarea")`, "the editor");
    await p.run(`document.querySelector("main textarea").focus()`);
    await p.type(await p.run(`document.querySelector("main textarea").getAttribute("aria-label")`), "Open from seven on Sunday.");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    const source = await p.run("location.pathname");
    await p.shows("Other channels");
    // the buttons are named after channels, inside the "Other channels" card
    const copies = `[...[...document.querySelectorAll("main h3")].find((h) => h.textContent === "Other channels").parentElement.querySelectorAll("button")]`;
    const first = await p.until(`${copies}[0]?.textContent.trim()`, "a copy button");
    await p.click(first);
    await p.until(`location.pathname !== ${JSON.stringify(source)} && /\\/content\\/[0-9a-f-]{36}$/.test(location.pathname)`, "the copy");
    await p.until(`[...document.querySelectorAll("main textarea")].some((e) => e.value === "Open from seven on Sunday.")`, "the copied text");
    await p.shows("copied from another channel");
    await p.go(source);
    await p.shows(`${first} version`);
    if (await p.run(`${copies}.some((b) => b.textContent.trim() === ${JSON.stringify(first)})`)) throw new Error("a second copy for the same channel was offered");
  }],
  ["Attach images to a draft: pick, reorder, remove, discard and save", "mobile", async (p) => {
    await fetch(`${API}/__files`, { method: "POST" });
    await p.go(`${B}/create`);
    await p.type("Title", "Photo draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && !!document.querySelector("main textarea")`, "the editor");
    const id = (await p.run("location.pathname")).split("/").pop();
    const names = `[...document.querySelectorAll("main ol li p.truncate")].map((e) => e.textContent).join(", ")`;
    const order = (want) => p.until(`${names} === ${JSON.stringify(want)}`, `the files “${want}”`);
    const press = (label) => p.run(`document.querySelector('main [aria-label=${JSON.stringify(label)}]').click()`);
    const tile = (title) => `[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.includes(${JSON.stringify(title)}))`;
    await p.shows("Nothing attached.");
    await p.shows("Instagram: Required.");
    await p.click("Add from media library");
    await p.until(`!!(${tile("Loaf close-up")})`, "the library");
    if (await p.run(`!!(${tile("Other brand photo")})`)) throw new Error("another brand's file was offered");
    await p.run(`(${tile("Shop front")}).click()`);
    await p.run(`(${tile("Loaf close-up")}).click()`);
    await p.click("Add");
    await order("Shop front, Loaf close-up");
    await p.shows("Unsaved changes");
    await p.shows("No description (alt text).");
    await p.shows("Instagram accepts JPEG images only; one is .png.");
    await press("Move Loaf close-up earlier");
    await order("Loaf close-up, Shop front");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    await p.go(`${B}/content/${id}`);
    await order("Loaf close-up, Shop front");
    await p.until(`document.querySelector("main img.max-h-96")?.alt === "Loaf close-up"`, "the first picture in the preview");
    await press("Remove Loaf close-up");
    await order("Shop front");
    await p.click("Discard");
    await order("Loaf close-up, Shop front");
    await press("Remove Loaf close-up");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    await order("Shop front");
    if (await p.run(`document.body.innerText.includes("accepts JPEG images only")`)) throw new Error("the format problem stayed after the PNG was removed");
    const saved = await (await apiFetch(`/workspaces/${ids.w}/brands/${ids.b}/content/${id}`)).json();
    if (JSON.stringify(saved.version.media_asset_ids) !== JSON.stringify(["aaaaaaaa-aaaa-4aaa-8aaa-000000000001"])) throw new Error(`saved files: ${JSON.stringify(saved.version.media_asset_ids)}`);
    if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways");
  }],
  ["Upload a picture and a video from inside a draft; play the video in the draft and in review", "mobile", async (p) => {
    await p.go(`${B}/create`);
    await p.type("Title", "Upload draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && !!document.querySelector("main textarea")`, "the editor");
    const draft = await p.run("location.pathname");
    await p.shows("Nothing attached.");
    // both files are made by the browser, so no media is kept in the repository
    const send = (build) => p.run(`(async () => { const files = await (${build})(); const input = document.querySelector('input[aria-label="Upload images or video"]'); const bag = new DataTransfer(); files.forEach((f) => bag.items.add(f)); input.files = bag.files; input.dispatchEvent(new Event("change", { bubbles: true })); })(); true`);
    await send(`async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
      const pen = canvas.getContext("2d");
      const paint = (n) => { pen.fillStyle = n % 2 ? "#b4532a" : "#2a6fb4"; pen.fillRect(0, 0, 320, 240); };
      paint(0);
      const still = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg"));
      const type = ["video/mp4;codecs=avc1", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: type });
      const parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise((ok) => (recorder.onstop = ok));
      recorder.start();
      let n = 0;
      const timer = setInterval(() => paint(n++), 80);
      await new Promise((ok) => setTimeout(ok, 1500));
      clearInterval(timer); recorder.stop(); await done;
      return [new File([still], "counter.jpg", { type: "image/jpeg" }), new File(parts, "oven.mp4", { type: "video/mp4" }), new File(["not a picture"], "broken.png", { type: "image/png" })];
    }`);
    const names = `[...document.querySelectorAll("main ol li p.truncate")].map((e) => e.textContent).join(", ")`;
    await p.shows("Processing…");
    await p.until(`${names} === "counter.jpg, oven.mp4"`, "both files attached", 30_000);
    // the name shows while it is still uploading; the button only once it has been refused
    await p.until(`!!document.querySelector('[aria-label="Dismiss broken.png"]')`, "the refused file explained");
    await p.run(`document.querySelector('[aria-label="Dismiss broken.png"]').click()`);
    await p.until(`!document.querySelector('[aria-label="Uploads"]')`, "the notice dismissed");
    await p.shows("Unsaved changes");
    await p.until(`document.querySelector("main img.max-h-96")?.alt === "counter.jpg"`, "the picture first in the preview");
    await p.run(`document.querySelector('main [aria-label="Move oven.mp4 earlier"]').click()`);
    await p.until(`(() => { const v = document.querySelector("main video.max-h-96"); return v && v.readyState >= 1 && v.videoWidth === 320; })()`, "the video loaded in the preview");
    await p.run(`document.querySelector('main [aria-label="Play oven.mp4"]').click()`);
    await p.until(`!!document.querySelector('main ol video')`, "a player in the list");
    await p.run(`(() => { const v = document.querySelector("main ol video"); v.muted = true; void v.play(); })()`);
    await p.until(`document.querySelector("main ol video").currentTime > 0.3`, "the video playing");
    if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    await p.go(draft);
    await p.until(`${names} === "oven.mp4, counter.jpg"`, "the saved files after a reload");
    await p.run(`document.querySelector("main textarea").focus()`);
    await p.type(await p.run(`document.querySelector("main textarea").getAttribute("aria-label")`), "Watch the first batch.");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    await p.click("Submit for approval");
    await p.shows("Submitted for review.");
    await p.go(`${B}/review`);
    await p.until(`!![...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Upload draft"))`, "the submission in the list");
    await p.run(`[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Upload draft")).click()`);
    await p.until(`(() => { const all = [...document.querySelectorAll("main video")]; return all.length === 2 && all.every((v) => v.readyState >= 1 && v.videoWidth === 320); })()`, "the video in the preview and in the files");
    // leave the review inbox empty for the journeys that follow
    await p.click("Approve");
    await p.shows("Approved “Upload draft”.");
  }],
  ["Make a JPEG copy of a PNG for Instagram and save it on the draft", "desktop", async (p) => {
    // uses the files the journey above put in the library
    await p.go(`${B}/create`);
    await p.type("Title", "JPEG draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && !!document.querySelector("main textarea")`, "the editor");
    const id = (await p.run("location.pathname")).split("/").pop();
    const names = `[...document.querySelectorAll("main ol li p.truncate")].map((e) => e.textContent).join(", ")`;
    await p.click("Add from media library");
    const tile = `[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.includes("Menu board"))`;
    await p.until(`!!(${tile})`, "the library");
    await p.run(`(${tile}).click()`);
    await p.click("Add");
    await p.shows("Instagram accepts JPEG images only; one is .png.");
    await p.click("Make a JPEG copy");
    await p.until(`${names} === "Menu board (JPEG)"`, "the copy in the original's place");
    await p.shows("image · 40×50 · JPEG");
    if (await p.run(`document.body.innerText.includes("accepts JPEG images only") || document.body.innerText.includes("No description (alt text)")`)) throw new Error("the format problem stayed, or the description was lost");
    await p.click("Save version");
    await p.shows("Saved as a new version.");
    const base = `/workspaces/${ids.w}`;
    const [copy] = (await (await apiFetch(`${base}/brands/${ids.b}/content/${id}`)).json()).version.media_asset_ids;
    if (!copy || copy.endsWith("000000000004")) throw new Error(`the draft still holds the original: ${copy}`);
    const { url } = await (await apiFetch(`${base}/media/${copy}/url`)).json();
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("the stored file is not a JPEG");
    // the PNG was fully transparent, so every pixel of the copy must be white
    await p.run(`window.__copy = null; fetch(${JSON.stringify(url)}).then((r) => r.blob()).then(createImageBitmap).then((b) => { const c = new OffscreenCanvas(b.width, b.height); const x = c.getContext("2d"); x.drawImage(b, 0, 0); window.__copy = [...x.getImageData(20, 25, 1, 1).data]; })`);
    const pixel = await p.until("window.__copy", "the copy to be read");
    if (pixel.slice(0, 3).some((v) => v < 250)) throw new Error(`transparent areas became ${pixel}`);
    const library = (await (await apiFetch(`${base}/media?limit=60`)).json()).data.map((a) => a.title);
    if (!library.includes("Menu board")) throw new Error("the original is gone from the library");
  }],
  ["Send a draft back, resubmit it: the review inbox shows what changed", "desktop", async (p) => {
    const write = async (text) => {
      await p.run(`document.querySelector("main textarea").focus(); document.querySelector("main textarea").select()`);
      await p.type(await p.run(`document.querySelector("main textarea").getAttribute("aria-label")`), text);
      await p.click("Save version");
      await p.shows("Saved as a new version.");
      await p.click("Submit for approval");
      await p.shows("Submitted for review.");
    };
    await p.go(`${B}/create`);
    await p.type("Title", "Review draft");
    await p.click("Start writing");
    await p.until(`/\\/content\\/[0-9a-f-]{36}$/.test(location.pathname) && !!document.querySelector("main textarea")`, "the editor");
    const draft = await p.run("location.pathname");
    await write("Order the box today.");

    await p.go(`${B}/review`);
    await p.shows("First review");
    await p.shows("by Fixture Owner");
    await p.click("Request changes");
    await p.shows("Say what needs to change");
    await p.type("Review comment", "Say hamper, not box.");
    await p.click("Request changes");
    await p.shows("Changes requested for “Review draft”.");
    await p.shows("Nothing waiting for review");

    await p.go(draft);
    await p.until(`!!document.querySelector("main textarea")`, "the editor");
    await write("Order the hamper today.");

    await p.go(`${B}/review`);
    await p.shows("Compared with version 2");
    await p.shows("Say hamper, not box.");
    await p.until(`document.querySelector("main del")?.textContent.includes("box") && document.querySelector("main ins")?.textContent.includes("hamper")`, "the changed word marked");
    await p.click("Approve");
    await p.shows("Approved “Review draft”.");
    await p.click("Decided");
    await p.until(`document.querySelector("main article")?.innerText.includes("Approved by Fixture Owner")`, "the decision on record");
  }],
  ["Publishing queue: retry a failed post, cancel a scheduled one", "mobile", async (p) => {
    await fetch(`${API}/__posts`, { method: "POST" });
    await p.go(`${B}/calendar`);
    await p.click("Queue");
    await p.shows("Dry run is on.");
    await p.shows("Queued post");
    await p.shows("Fixture Page");
    await p.run("window.confirm = () => true");
    await p.click("Needs attention");
    await p.shows("The page refused the post.");
    await p.click("Retry");
    await p.shows("Trying “Queued post” again.");
    await p.shows("Nothing needs attention");
    await p.click("Upcoming");
    await p.until(`[...document.querySelectorAll("main li")].filter((li) => li.innerText.includes("Queued post")).length === 2`, "both posts waiting");
    await p.click("Cancel post");
    await p.click("Yes, cancel it");   // the app's own confirmation dialog (it replaced window.confirm)
    await p.shows("Cancelled “Queued post”.");
    await p.click("Done");
    await p.shows("Cancelled");
    if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways");
  }],
  ["Posting times: set them on an account, then add a draft to the queue", "mobile", async (p) => {
    await fetch(`${API}/__slots`, { method: "POST" });
    const draft = "cccccccc-cccc-4ccc-8ccc-000000000001";
    const sideways = async () => { if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways"); };
    const edit = `document.querySelector('button[aria-label="Edit posting times for Fixture Slots"]')`;
    const publishTick = `[...document.querySelectorAll("main label")].find((l) => l.textContent.includes("Fixture Slots"))?.querySelector("input")`;
    await p.go(`${B}/content/${draft}`);
    await p.until(`!!(${publishTick})`, "the account in the publish panel");
    await p.run(`(${publishTick}).click()`);
    await p.until(`!![...document.querySelectorAll("main label")].find((l) => l.textContent.trim() === "Add to queue")`, "the queue choice");
    await p.run(`[...document.querySelectorAll("main label")].find((l) => l.textContent.trim() === "Add to queue").querySelector("input").click()`);
    await p.shows("no free posting time.");
    await p.until(`[...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "Queue to 1")?.disabled === true`, "queueing held back");

    await p.go(`${W}/settings/channels`);
    await p.until(`!!${edit}`, "the posting times button");
    await p.run(`${edit}.click()`);
    const form = `document.querySelector('form[aria-label="Posting times for Fixture Slots"]')`;
    await p.until(`!!${form}`, "the posting times form");
    await p.run(`[...${form}.querySelectorAll("button[aria-pressed]")].find((b) => b.textContent === "Sat").click()`);
    await p.until(`[...${form}.querySelectorAll('button[aria-pressed="true"]')].length === 6`, "six days picked");
    await sideways();
    await p.run(`[...${form}.querySelectorAll("button")].find((b) => b.textContent === "Save").click()`);
    await p.shows("Posting times saved.");
    await p.shows("Posting times: Mon, Tue, Wed, Thu, Fri, Sat 09:00");

    await p.go(`${B}/content/${draft}`);
    await p.until(`!!(${publishTick})`, "the account in the publish panel");
    await p.run(`(${publishTick}).click()`);
    await p.run(`[...document.querySelectorAll("main label")].find((l) => l.textContent.trim() === "Add to queue").querySelector("input").click()`);
    await p.shows("next free");
    await sideways();
    await p.click("Queue to 1");
    await p.shows("Added to the queue:");
    await p.shows("Dry run: nothing will be sent.");
    await p.shows("scheduled");
    const rows = (await (await apiFetch(`/workspaces/${ids.w}/brands/${ids.b}/schedules?contentItemId=${draft}`)).json()).data;
    // the browser and the server share this machine's clock and zone
    const at = new Date(rows[0]?.publish_at);
    if (rows.length !== 1 || at.getHours() !== 9 || at.getMinutes() !== 0 || at.getDay() === 0 || at <= new Date()) throw new Error(`queued at ${rows.map((r) => r.publish_at)}`);
  }],
  ["Review a changed design: both versions, the changes in words, the files", "mobile", async (p) => {
    await fetch(`${API}/__visuals`, { method: "POST" });
    await p.go(`${B}/review`);
    await p.until(`!![...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Sunday poster"))`, "the submission in the list");
    await p.run(`[...document.querySelectorAll("main button")].find((b) => b.textContent.includes("Sunday poster")).click()`);
    await p.shows("Compared with version 1");
    await p.shows("Background colour changed from #102030 to #203010.");
    await p.shows("Headline changed from “Open Sunday” to “Open every Sunday”.");
    await p.until(`document.querySelectorAll("main figure canvas").length >= 2`, "both designs drawn");
    await p.shows("hasn’t been exported");
    // the headline's box is centred, so its white pixels must be too (layers once drew from their centre, half off the canvas)
    await p.until(`(() => { const c = document.querySelector("main figure canvas"); const { data, width, height } = c.getContext("2d").getImageData(0, 0, c.width, c.height); let n = 0, x = 0, y = 0; for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) { n++; x += (i / 4) % width; y += Math.floor(i / 4 / width); } return n > 50 && Math.abs(x / n / width - 0.5) < 0.08 && Math.abs(y / n / height - 0.48) < 0.1; })()`, "the headline drawn in the middle of the design");
    await p.shows("Files to be published");
    await p.shows("New loaf photo · no alt text");
    await p.shows("No longer included");
    await p.shows("Old loaf photo");
    if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways");
  }],
  ["Add a brand", "desktop", async (p) => {
    await p.go(`${W}/brands`);
    await p.click("Add brand");
    await p.type("Brand name", "Journey Cafe");
    await p.click("Create");
    await p.until(`/\\/b\\/[0-9a-f-]{36}\\/onboarding$/.test(location.pathname)`, "brand set-up");
    await p.go(`${W}/brands`);
    await p.shows("Journey Cafe");
  }],
  ["The daily brief builds itself and says what needs doing", "desktop", async (p) => {
    await p.go(`${B}/brief`);
    await p.shows("Daily brief");
    await p.shows("Today");
    await p.shows("This week");
    await p.shows("This brief only states what your own data shows");
    if (await p.run("document.documentElement.scrollWidth > innerWidth + 1")) throw new Error("the page scrolls sideways");
  }],
  ["Set-up wizard asks more of a bigger business", "desktop", async (p) => {
    await p.go(`${B}/onboarding`);
    await p.click("Continue");
    await p.shows("How big is the business?");
    await p.shows("Step 2 of 6");
    await p.run(`[...document.querySelectorAll("button[aria-pressed]")].find((b) => b.textContent.startsWith("Medium")).click()`);
    await p.shows("Step 2 of 7");
    await p.shows("How many people work in the business?");
    await p.run(`[...document.querySelectorAll("button[aria-pressed]")].find((b) => b.textContent.startsWith("Just me")).click()`);
    await p.shows("Step 2 of 6");
  }],
  ["Invite a teammate: the link is shown and no email is claimed", "desktop", async (p) => {
    await p.go(`${W}/settings/members`);
    await p.type("Email", "teammate@example.test");
    await p.click("Invite");
    await p.shows("No email was sent. Share this invite link yourself");
    await p.shows("/invite/");
  }],
  ["Limit a teammate to one brand, then give all back; the audit log names who acted", "desktop", async (p) => {
    const access = (value) => `document.querySelector('main button[aria-label="Brand access for client@example.test: ${value}"]')`;
    await p.go(`${W}/settings/members`);
    await p.until(`!!(${access("All brands")})`, "the client's access");
    await p.run(`(${access("All brands")}).click()`);
    const panel = `${access("All brands")}.closest("div.flex-wrap")`;
    await p.run(`${panel}.querySelectorAll("input[type=radio]")[1].click()`);
    await p.until(`[...${panel}.querySelectorAll("button")].find((b) => b.textContent === "Save access")?.disabled`, "Save to wait for a brand");
    await p.run(`${panel}.querySelector("input[type=checkbox]").click()`);
    await p.click("Save access");
    await p.until(`!!(${access("Fixture Bakery")})`, "the limited label");
    await p.go(`${W}/settings/members`);
    await p.until(`!!(${access("Fixture Bakery")})`, "the limit after a reload");
    await p.run(`(${access("Fixture Bakery")}).click()`);
    await p.run(`${access("Fixture Bakery")}.closest("div.flex-wrap").querySelectorAll("input[type=radio]")[0].click()`);
    await p.click("Save access");
    await p.until(`!!(${access("All brands")})`, "all brands again");
    await p.go(`${W}/settings/audit`);
    await p.shows("Fixture Owner · insert · brands");
  }],
  ["Create an API key, see it once, revoke it", "desktop", async (p) => {
    await p.go(`${W}/settings/api-keys`);
    await p.type("Key name", "Journey key");
    await p.click("Create key");
    await p.shows("Copy this key now");
    await p.click("Revoke");
    await p.shows("revoked");
    await p.go(`${W}/settings/api-keys`);
    await p.shows("Journey key");
    if (await p.run(`document.body.innerText.includes("Copy this key now")`)) throw new Error("the secret was shown a second time");
  }],
  ["Schedule and cancel workspace deletion; a wrong name is refused", "desktop", async (p) => {
    await p.go(`${W}/settings/members`);
    await p.shows("Removal is switched off on this installation");
    await p.type("Workspace name", "not the name");
    await p.click("Schedule deletion");
    await p.until(`!!document.querySelector("[role=alert]")?.textContent`, "a refusal");
    await p.type("Workspace name", WORKSPACE);
    await p.click("Schedule deletion");
    await p.shows("Scheduled: brands, content, files and members will be removed");
    await p.click("Cancel deletion");
    await p.until(`!!(${p.field("Workspace name")})`, "the form to return");
  }],
  ["The only owner cannot delete their account", "desktop", async (p) => {
    await p.go(`${W}/settings/members`);
    await p.type("Your email address", EMAIL);
    await p.click("Delete account");
    await p.until(`/owner/i.test(document.querySelector("[role=alert]")?.textContent ?? "")`, "the sole-owner refusal");
    if (!(await p.run(`location.pathname`)).endsWith("/members")) throw new Error("signed out despite the refusal");
  }],
  ["Small screens: the current section is visible in the bottom bar", "mobile", async (p) => {
    for (const [path, label] of [[`${W}/settings/members`, "Settings"], [`${B}/community`, "Community"], [`${B}/analytics`, "Insights"]]) {
      await p.go(path);
      await p.until(`(() => { const a = [...document.querySelectorAll('nav[aria-label=Primary] [aria-current=page]')].find((e) => e.offsetParent !== null); if (!a || a.textContent.trim() !== ${JSON.stringify(label)}) return false; const r = a.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; })()`, `${label} to be on screen`);
    }
  }],
];

const results = [];
for (const [name, view, steps] of JOURNEYS) {
  await fetch(`${API}/__mode?m=ok`, { method: "POST" });
  await fetch(`${API}/__problems`);   // clear
  const p = await browser(view);
  let error;
  try {
    await steps(p);
    if (p.exceptions.length) error = `page threw: ${p.exceptions[0]}`;
  } catch (e) {
    const refused = await (await fetch(`${API}/__problems`)).json();
    error = e.message + (refused.length ? ` | API refused: ${refused.map((r) => `${r.status} ${r.method} ${r.path}`).join(", ")}` : "");
  } finally {
    listen();
    await p.close();
  }
  results.push({ name, view, passed: !error, ...(error && { error }) });
  console.log(`${error ? "FAIL" : "pass"}  ${name}${error ? `\n      ${error}` : ""}`);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "journeys.json"), JSON.stringify({ date: new Date().toISOString().slice(0, 10), backend: "fixture (in-memory; not a database or provider)", results }, null, 1) + "\n");
const failed = results.filter((r) => !r.passed).length;
console.log(`\n${results.length - failed}/${results.length} journeys passed (fixture backend).`);
close();
process.exit(failed ? 1 : 0);
