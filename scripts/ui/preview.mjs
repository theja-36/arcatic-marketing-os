// Look around the screens in your own browser, with made-up data and nothing to install.
//
//   node scripts/ui/preview.mjs        then open the address it prints; Ctrl-C stops it
//
// The real web app and API routes over an in-memory store. Nothing is saved after you stop it, and no
// database, worker or provider is involved: generating, uploading, publishing and syncing do not work.
import { API, WEB, ids, boot } from "./harness.mjs";

console.log("Building the preview (about a minute)…");
await boot({ browser: false, env: { NEXT_PUBLIC_LOCAL_DEMO: "1", NEXT_PUBLIC_DEMO_PASSWORD: "fixture-preview" } });
await fetch(`${API}/__kit`, { method: "POST" });   // so drafts can be written by hand
console.log(`
Preview ready (sample data, in memory).
  1. Open   ${WEB}/sign-in
  2. Click  "Sign in as Customer owner"
  Brand:    ${WEB}/w/${ids.w}/b/${ids.b}/create
Press Ctrl-C to stop.`);
setInterval(() => {}, 60_000);
