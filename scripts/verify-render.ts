/**
 * Real render check: generates test media, compiles timelines with @arcatic/core's
 * buildRenderPlan and runs FFmpeg in the worker-equivalent Docker image.
 *   pnpm verify:render            (needs Docker; builds arcatic-ffmpeg:test if missing)
 *   ARCATIC_FFMPEG_LOCAL=1 pnpm exec tsx scripts/verify-render.ts
 *                                 (installed ffmpeg/ffprobe, or FFMPEG_PATH/FFPROBE_PATH; not the worker image)
 * Exits non-zero on any mismatch. Prints the 60 s 1080p final render time.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EXPORT_PRESETS, addAudio, addClip, addOverlay, buildRenderPlan, emptyTimeline, moveClip, overlayRenderKey, replaceAudio, setClipAudio, splitClip, trimClip,
  updateAudio, updateOverlay, validateTimeline, type ExportPreset, type Timeline,
} from "../packages/core/src/index.ts";

const IMAGE = "arcatic-ffmpeg:test";
const work = process.env.RENDER_WORKDIR ?? mkdtempSync(join(tmpdir(), "arcatic-render-"));
mkdirSync(work, { recursive: true });
const local = process.env.ARCATIC_FFMPEG_LOCAL === "1";
/** the work directory as ffmpeg sees it */
const W = local ? work : "/work";
const bins = { ffmpeg: process.env.FFMPEG_PATH || "ffmpeg", ffprobe: process.env.FFPROBE_PATH || "ffprobe" };
const docker = (entry: "ffmpeg" | "ffprobe", args: string[]) =>
  execFileSync(local ? bins[entry] : "docker", local ? args : ["run", "--rm", "-v", `${work}:/work`, "--entrypoint", entry, IMAGE, ...args], { encoding: "latin1", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
// Homebrew's standard build has no drawtext; the editor draws text in the browser, so only the fallback needs it
const hasDrawtext = / drawtext /.test(docker("ffmpeg", ["-hide_banner", "-filters"]));
const ff = (...args: string[]) => docker("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);
const probe = (file: string) => JSON.parse(docker("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", `${W}/${file}`])) as {
  format: { duration: string }; streams: Array<{ codec_type: string; width?: number; height?: number; codec_name: string }>;
};
let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failures++;
};

console.log(`work dir: ${work}`);
// ---- test media (made by ffmpeg itself) ----------------------------------------
ff("-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=12", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-shortest", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", `${W}/landscape.mp4`);
ff("-f", "lavfi", "-i", "testsrc=size=720x1280:rate=25:duration=6", "-c:v", "libx264", "-preset", "ultrafast", `${W}/portrait-silent.mp4`);
ff("-f", "lavfi", "-i", "color=c=0xe85d04:s=1200x800:d=1", "-frames:v", "1", `${W}/still.png`);
ff("-f", "lavfi", "-i", "color=c=0x2a9d8f:s=400x200,format=rgba", "-frames:v", "1", `${W}/logo.png`);
ff("-f", "lavfi", "-i", "color=c=0xffffff:s=864x192,format=rgba", "-frames:v", "1", `${W}/text-rendered.png`);
ff("-f", "lavfi", "-i", "sine=frequency=220:duration=40", "-c:a", "aac", `${W}/music.m4a`);
writeFileSync(join(work, "o4.txt"), "Order on WhatsApp");

const inputs = { path: (id: string) => `${W}/${id}`, textFile: (id: string) => `${W}/${id}.txt`, fontFile: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" };
const clip = (assetId: string, ms: number, kind: "video" | "image" = "video", hasAudio = true) =>
  ({ assetId, kind, inMs: 0, outMs: ms, sourceDurationMs: kind === "video" ? ms : null, hasAudio, volume: 1, muted: false, fit: "cover" as const, fadeIn: kind === "image" });

// ---- 1) mixed timeline: video+audio, still, silent portrait video, split, overlays, music, rendered Telugu text PNG
let t: Timeline = emptyTimeline("instagram-reel");
t = addClip(t, { ...clip("landscape.mp4", 12000), inMs: 2000, outMs: 9000 });   // trimmed 7 s
t = addClip(t, { ...clip("still.png", 2500, "image", false), fit: "contain" });
t = addClip(t, clip("portrait-silent.mp4", 6000, "video", false));
t = splitClip(t, 3000);                                                            // split first clip
t = addOverlay(t, { kind: "rect", startMs: 0, endMs: 99_000, x: 0, y: 0.82, w: 1, h: 0.18, opacity: 0.6, fill: "#000000" });
t = addOverlay(t, { kind: "logo", assetId: "logo.png", startMs: 0, endMs: 99_000, x: 0.05, y: 0.04, w: 0.3, h: 0.08, opacity: 1 });
t = addOverlay(t, { kind: "text", text: "తాజా ఇడ్లీ ప్రతి ఉదయం", startMs: 1000, endMs: 6000, x: 0.1, y: 0.4, w: 0.8, h: 0.1, opacity: 1, fontSize: 72, color: "#ffffff" });
t = updateOverlay(t, "o3", { renderedAssetId: "text-rendered.png", renderedKey: overlayRenderKey(t.overlays[2]!, t) });
t = addOverlay(t, { kind: "text", text: "Order on WhatsApp", startMs: 10_000, endMs: 15_500, x: 0.1, y: 0.86, w: 0.8, h: 0.08, opacity: 1, fontSize: 64, color: "#ffffff", align: "center", fill: "#e85d04" });
t = addAudio(t, { assetId: "music.m4a", sourceDurationMs: 40_000, startMs: 1500, volume: 0.35, fadeInMs: 500, fadeOutMs: 1500 });
if (!hasDrawtext) {
  console.log("- drawtext is not in this ffmpeg build: the server-side text fallback is NOT checked; using an image for that overlay");
  ff("-f", "lavfi", "-i", "color=c=0xe85d04:s=864x154,format=rgba", "-frames:v", "1", `${W}/cta-rendered.png`);
  t = updateOverlay(t, "o4", { renderedAssetId: "cta-rendered.png", renderedKey: overlayRenderKey(t.overlays[3]!, t) });
}
const v = validateTimeline(t);
check(v.passed, `timeline valid (${v.durationMs} ms, ${v.issues.length} issue(s))`);

for (const mode of ["final", "preview"] as const) {
  const plan = buildRenderPlan(t, inputs, `${W}/mixed-${mode}.mp4`, mode);
  const t0 = Date.now();
  docker("ffmpeg", plan.args);
  const secs = (Date.now() - t0) / 1000;
  const p = probe(`mixed-${mode}.mp4`);
  const vs = p.streams.find((s) => s.codec_type === "video");
  const as = p.streams.find((s) => s.codec_type === "audio");
  check(vs?.width === plan.width && vs?.height === plan.height, `${mode}: ${vs?.width}x${vs?.height} (expected ${plan.width}x${plan.height})`);
  check(Math.abs(Number(p.format.duration) * 1000 - plan.durationMs) < 150, `${mode}: duration ${p.format.duration}s (expected ${plan.durationMs / 1000}s)`);
  check(vs?.codec_name === "h264" && as?.codec_name === "aac", `${mode}: h264 + aac`);
  console.log(`  rendered in ${secs.toFixed(1)} s`);
}
// a frame where the drawtext CTA box and the rendered PNG would be visible
ff("-ss", "12", "-i", `${W}/mixed-final.mp4`, "-frames:v", "1", `${W}/frame-12s.png`);
ff("-ss", "3", "-i", `${W}/mixed-final.mp4`, "-frames:v", "1", `${W}/frame-3s.png`);
// pixel checks: logo (teal) top-left, rendered text image (white) mid-frame at 3 s
const px = (file: string, x: number, y: number) => docker("ffmpeg", ["-v", "error", "-i", `${W}/${file}`, "-vf", `crop=1:1:${x}:${y},format=rgb24`, "-f", "rawvideo", "-"]);
const rgb = (s: string) => [...Buffer.from(s, "latin1")].slice(0, 3);
const near = (a: number[], b: number[], tol = 40) => a.every((v, i) => Math.abs(v - b[i]!) <= tol);
const logoPx = rgb(px("frame-3s.png", 150, 120));
check(near(logoPx, [0x2a, 0x9d, 0x8f]), `logo composited at top-left (got rgb ${logoPx.join(",")})`);
const textPx = rgb(px("frame-3s.png", 540, 850));
check(near(textPx, [255, 255, 255]), `rendered text image composited mid-frame (got rgb ${textPx.join(",")})`);
// drawtext's box is padded above the overlay's top edge; a stand-in image starts at it
const ctaPx = rgb(px("frame-12s.png", 200, hasDrawtext ? 1640 : 1700));
check(near(ctaPx, [0xe8, 0x5d, 0x04], 50), `CTA brand-colour box at 12 s (got rgb ${ctaPx.join(",")})`);

// ---- 3) each edit, checked in the picture and the sound it produces -------------
const lavfi = (spec: string) => ["-f", "lavfi", "-i", spec];
const RED = [255, 0, 0], GREEN = [0, 255, 0], BLUE = [0, 0, 255], YELLOW = [255, 255, 0], MAGENTA = [255, 0, 255], BLACK = [0, 0, 0];
// 4 s: one colour per second; 400 Hz for two seconds, then 1200 Hz
ff(...["0xff0000", "0x00ff00", "0x0000ff", "0xffff00"].flatMap((c) => lavfi(`color=c=${c}:s=640x360:r=30:d=1`)), ...lavfi("sine=frequency=400:duration=2"), ...lavfi("sine=frequency=1200:duration=2"),
  "-filter_complex", "[0:v][1:v][2:v][3:v]concat=n=4:v=1:a=0[v];[4:a][5:a]concat=n=2:v=0:a=1[a]", "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", `${W}/bars.mp4`);
ff(...lavfi("sine=frequency=500:duration=2"), ...lavfi("sine=frequency=2000:duration=2"), "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1", `${W}/steps.wav`);
ff(...lavfi("sine=frequency=800:duration=6"), `${W}/new.wav`);
ff(...lavfi("color=c=0xff00ff:s=200x200,format=rgba"), "-frames:v", "1", `${W}/magenta.png`);

const render = (name: string, tl: Timeline, mode: "preview" | "final" = "preview") => {
  const valid = validateTimeline(tl);
  if (!valid.passed) throw new Error(`${name}: ${valid.issues.map((i) => i.message).join(" ")}`);
  const plan = buildRenderPlan(tl, inputs, `${W}/${name}.mp4`, mode);
  docker("ffmpeg", plan.args);
  return plan;
};
const colourAt = (name: string, at: number, fx = 0.5, fy = 0.5) =>
  rgb(docker("ffmpeg", ["-v", "error", "-ss", String(at), "-i", `${W}/${name}.mp4`, "-frames:v", "1", "-vf", `crop=2:2:iw*${fx}:ih*${fy},scale=1:1,format=rgb24`, "-f", "rawvideo", "-"]));
const colour = (name: string, at: number, want: number[], label: string, fx?: number, fy?: number) => {
  const got = colourAt(name, at, fx, fy);
  check(near(got, want, 60), `${label} (at ${at}s got rgb ${got.join(",")})`);
};
/** strength of one frequency in a quarter second of sound, 0–1 of full scale */
const level = (name: string, at: number, hz: number) => {
  const raw = Buffer.from(docker("ffmpeg", ["-v", "error", "-ss", String(at), "-t", "0.25", "-i", `${W}/${name}.mp4`, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]), "latin1");
  const n = Math.floor(raw.length / 2);
  let re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    const x = raw.readInt16LE(i * 2) / 32768, a = (2 * Math.PI * hz * i) / 8000;
    re += x * Math.cos(a);
    im -= x * Math.sin(a);
  }
  return n ? (2 * Math.hypot(re, im)) / n : 0;
};
// lavfi sine has an amplitude of 1/8
const heard = (name: string, at: number, hz: number, label: string) => { const l = level(name, at, hz); check(l > 0.04, `${label} (${hz} Hz at ${at}s: ${l.toFixed(3)})`); };
const silent = (name: string, at: number, hz: number, label: string) => { const l = level(name, at, hz); check(l < 0.01, `${label} (${hz} Hz at ${at}s: ${l.toFixed(3)})`); };
const duration = (name: string, seconds: number) => { const d = Number(probe(`${name}.mp4`).format.duration); check(Math.abs(d - seconds) < 0.15, `${name}: lasts ${d}s (expected ${seconds}s)`); };

const bars = () => addClip(emptyTimeline("youtube"), clip("bars.mp4", 4000));

// trim
render("trim", trimClip(bars(), "c1", 1000, 3000));
duration("trim", 2);
colour("trim", 0.5, GREEN, "trim: starts in the source's second second");
colour("trim", 1.5, BLUE, "trim: ends in its third");
heard("trim", 0.3, 400, "trim: sound is trimmed with the picture");
heard("trim", 1.4, 1200, "trim: and follows the source");

// split, then reorder
render("reorder", moveClip(splitClip(bars(), 2000), "c2", 0));
duration("reorder", 4);
for (const [at, want] of [[0.5, BLUE], [1.5, YELLOW], [2.5, RED], [3.5, GREEN]] as const) colour("reorder", at, [...want], "split and reorder: second half plays first");
heard("reorder", 0.8, 1200, "reorder: sound moves with its clip");
heard("reorder", 2.8, 400, "reorder: and so does the other half");
silent("reorder", 2.8, 1200, "reorder: nothing left behind");

// replace the sound
render("replaced", replaceAudio(bars(), { assetId: "new.wav", sourceDurationMs: 6000 }));
duration("replaced", 4);
heard("replaced", 0.5, 800, "replace: the new track plays");
silent("replaced", 0.5, 400, "replace: the clip's own sound is gone");
silent("replaced", 2.5, 1200, "replace: in the second half too");

// audio trimmed and placed
let placed = setClipAudio(bars(), "c1", { muted: true });
placed = addAudio(placed, { assetId: "steps.wav", sourceDurationMs: 4000, startMs: 0, volume: 1, fadeInMs: 0, fadeOutMs: 0 });
placed = updateAudio(placed, "a1", { startMs: 1000, inMs: 2000, outMs: 3000 });
render("placed", placed);
silent("placed", 0.4, 2000, "audio: silent before it starts");
heard("placed", 1.4, 2000, "audio: starts where it was put, from the chosen point of the file");
silent("placed", 1.4, 500, "audio: the part before the chosen point is not used");
silent("placed", 2.5, 2000, "audio: stops where it was trimmed");

// volume and fades
let faded = setClipAudio(bars(), "c1", { muted: true });
faded = addAudio(faded, { assetId: "new.wav", sourceDurationMs: 6000, startMs: 0, volume: 1, fadeInMs: 1500, fadeOutMs: 1500 });
render("faded", faded);
render("quiet", updateAudio(faded, "a1", { volume: 0.5, fadeInMs: 0, fadeOutMs: 0 }));
const [early, middle, late, half] = [level("faded", 0.1, 800), level("faded", 1.8, 800), level("faded", 3.7, 800), level("quiet", 1.8, 800)];
check(early < middle * 0.4 && late < middle * 0.5, `fades: quiet at both ends (${early.toFixed(3)}, ${middle.toFixed(3)}, ${late.toFixed(3)})`);
check(Math.abs(half / middle - 0.5) < 0.1, `volume: 50% is half as strong (${(half / middle).toFixed(2)})`);

// overlays: timing, opacity, and a logo that keeps its shape
let over = addOverlay(bars(), { kind: "image", assetId: "magenta.png", startMs: 1200, endMs: 1800, x: 0.1, y: 0.1, w: 0.2, h: 0.3, opacity: 1 });
over = addOverlay(over, { kind: "image", assetId: "magenta.png", startMs: 0, endMs: 900, x: 0.6, y: 0.1, w: 0.2, h: 0.3, opacity: 0.5 });
over = addOverlay(over, { kind: "logo", assetId: "magenta.png", startMs: 2000, endMs: 3000, x: 0.1, y: 0.6, w: 0.6, h: 0.3, opacity: 1 });
render("overlays", over);
colour("overlays", 1.5, MAGENTA, "image overlay: shows between its times", 0.2, 0.25);
colour("overlays", 1.05, GREEN, "image overlay: not before", 0.2, 0.25);
colour("overlays", 1.95, GREEN, "image overlay: not after", 0.2, 0.25);
colour("overlays", 0.5, [255, 0, 128], "image overlay: 50% opacity lets the video through", 0.7, 0.25);
colour("overlays", 2.5, MAGENTA, "logo: drawn at the left of its box, shape kept", 0.15, 0.75);
colour("overlays", 2.5, BLUE, "logo: not stretched across the box", 0.5, 0.75);

// a see-through shape keeps the colour behind it, as the editor shows it
let shaded = addOverlay(bars(), { kind: "rect", fill: "#FF00FF", startMs: 0, endMs: 4000, x: 0.1, y: 0.1, w: 0.3, h: 0.3, opacity: 0.5 });
shaded = addOverlay(shaded, { kind: "rect", fill: "#000000", startMs: 0, endMs: 900, x: 0.6, y: 0.1, w: 0.3, h: 0.3, opacity: 0.5 });
shaded = addOverlay(shaded, { kind: "rect", fill: "#FF00FF", startMs: 2000, endMs: 3000, x: 0.1, y: 0.6, w: 0.3, h: 0.3, opacity: 1 });
render("shapes", shaded);
colour("shapes", 1.5, [128, 128, 128], "shape: half magenta over green is grey", 0.25, 0.25);
colour("shapes", 0.5, [128, 0, 0], "shape: half black over red is dark red", 0.75, 0.25);
colour("shapes", 1.5, GREEN, "shape: gone after its end time", 0.75, 0.25);
colour("shapes", 2.5, MAGENTA, "shape: solid when fully opaque", 0.25, 0.75);

// framing and fade-in
const tall = { ...bars(), preset: "instagram-reel" as const, width: 1080, height: 1920 };
render("contain", { ...tall, clips: tall.clips.map((c) => ({ ...c, fit: "contain" as const })), background: "#FF00FF" });
render("cover", tall);
colour("contain", 0.5, MAGENTA, "fit whole: background bars above the picture", 0.5, 0.05);
colour("contain", 0.5, RED, "fit whole: picture in the middle");
colour("cover", 0.5, RED, "fill frame: no bars", 0.5, 0.05);
render("fadein", { ...bars(), clips: bars().clips.map((c) => ({ ...c, fadeIn: true })) });
colour("fadein", 0, BLACK, "fade in: starts from black");
colour("fadein", 0.6, RED, "fade in: then the full picture");

// every export size
for (const preset of Object.keys(EXPORT_PRESETS) as ExportPreset[]) {
  const x = EXPORT_PRESETS[preset];
  render(`preset-${preset}`, trimClip({ ...bars(), preset, width: x.width, height: x.height, fps: x.fps }, "c1", 0, 500), "final");
  const vs = probe(`preset-${preset}.mp4`).streams.find((s) => s.codec_type === "video");
  check(vs?.width === x.width && vs?.height === x.height, `${preset}: ${vs?.width}x${vs?.height}`);
}

// ---- 2) 60 s 1080p benchmark (acceptance: < 2 min on the GPU node; this machine is CPU-only)
let long: Timeline = emptyTimeline("youtube");
for (let i = 0; i < 5; i++) long = addClip(long, clip("landscape.mp4", 12000));
long = addOverlay(long, { kind: "logo", assetId: "logo.png", startMs: 0, endMs: 60_000, x: 0.02, y: 0.03, w: 0.15, h: 0.1, opacity: 0.9 });
long = addAudio(long, { assetId: "music.m4a", sourceDurationMs: 40_000, startMs: 0, volume: 0.3, fadeInMs: 0, fadeOutMs: 1000 });
const bench = buildRenderPlan(long, inputs, `${W}/bench-60s.mp4`, "final");
const b0 = Date.now();
docker("ffmpeg", bench.args);
const benchSecs = (Date.now() - b0) / 1000;
const bp = probe("bench-60s.mp4");
check(Math.abs(Number(bp.format.duration) - 60) < 0.2, `60 s 1080p: duration ${bp.format.duration}s`);
console.log(`  60 s 1080p final render: ${benchSecs.toFixed(1)} s (${benchSecs < 120 ? "within" : "OVER"} the 2-minute target on this machine)`);

console.log(failures ? `\n${failures} check(s) failed` : "\nALL RENDER CHECKS PASSED");
process.exit(failures ? 1 : 0);
