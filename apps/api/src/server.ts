import { serve } from "@hono/node-server";
import { routedEmbedder } from "@arcatic/jobs/ai-embedder";
import { buildApp } from "./app.js";
import { realDeps } from "./deps.js";

const port = Number(process.env.API_PORT ?? 4000);
const deps = realDeps();
// an embeddings model chosen in the admin table takes over from the environment's setting
deps.embedder = await routedEmbedder(deps.serviceDb(), process.env, deps.embedder ?? null);
if (deps.providers) deps.providers.embeddings = !!deps.embedder;
const app = buildApp(deps);
serve({ fetch: app.fetch, port }, () => console.log(JSON.stringify({ level: "info", msg: `arcatic api listening on :${port}` })));
