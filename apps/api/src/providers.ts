import { spawnSync } from "node:child_process";
import { llmConfig } from "@arcatic/ai";
import { embedderFromEnv } from "@arcatic/integrations";

/**
 * What the platform is actually connected to, derived from configuration only (no secrets leave this file).
 * Used for two things: the "Integrations" status page, and a guard that refuses to start background work
 * that needs a provider which isn't configured (instead of queueing a job that can only fail).
 */
export type ProviderKey = "ai" | "firecrawl" | "embeddings" | "docling" | "whisper" | "comfyui" | "ffmpeg" | "postiz" | "analytics" | "ads" | "billing" | "email" | "push" | "tracing";
export type ProviderFlags = Record<ProviderKey, boolean>;

const has = (v: string | undefined) => !!v && v.trim().length > 0;
const hasBinary = (bin: string) => { try { return spawnSync(bin, ["-version"], { stdio: "ignore", timeout: 3000 }).status === 0; } catch { return false; } };

export function providerFlags(env: NodeJS.ProcessEnv = process.env): ProviderFlags {
  return {
    ai: llmConfig(env) !== null,
    firecrawl: has(env.FIRECRAWL_URL) || has(env.FIRECRAWL_API_KEY),
    embeddings: embedderFromEnv(env) !== null,
    docling: has(env.DOCLING_SERVICE_URL),
    whisper: has(env.WHISPER_URL),
    comfyui: has(env.COMFYUI_URL) || has(env.IMAGE_API_BASE_URL),
    ffmpeg: has(env.FFMPEG_PATH) || hasBinary("ffmpeg"),
    postiz: has(env.POSTIZ_URL),
    analytics: has(env.MATOMO_URL) || has(env.ADS_SYNC_URL),
    ads: has(env.ADS_SYNC_URL) && has(env.ADS_SYNC_SECRET),
    billing: has(env.LAGO_API_URL) && has(env.LAGO_API_KEY),
    email: has(env.SMTP_HOST),
    push: has(env.VAPID_PUBLIC_KEY) && has(env.VAPID_PRIVATE_KEY),
    tracing: has(env.LANGFUSE_PUBLIC_KEY) && has(env.LANGFUSE_SECRET_KEY),
  };
}

/** Which image services are configured, by the provider recorded on an image model. */
export const imageBackends = (env: NodeJS.ProcessEnv = process.env) => ({ comfyui: has(env.COMFYUI_URL), other: has(env.IMAGE_API_BASE_URL) });

/** The provider a job kind cannot run without (null → runs with what is always present). */
export function requiredProvider(kind: string): ProviderKey | null {
  if (kind === "generate.image" || kind === "generate.product_photo") return "comfyui";
  if (kind.startsWith("render.")) return "ffmpeg";
  if (kind === "ingest.url" || kind === "ingest.crawl_page") return "firecrawl";
  if (kind === "brand.extract" || kind.startsWith("strategy.") || kind.startsWith("generate.") || kind === "repurpose" || kind.startsWith("repurpose.") || kind.startsWith("research.") || kind.startsWith("seo.") || kind.startsWith("ads.")) return "ai";
  return null;
}

const LABEL: Record<ProviderKey, { label: string; affects: string; setup: string }> = {
  ai: { label: "AI text model", affects: "Website/brand analysis, strategy generation, content drafting and rewriting, repurposing, SEO and ad drafting.", setup: "Connect an OpenRouter account in Settings → AI, or set a provider for the API and worker: AI_PROVIDER=openrouter with OPENROUTER_API_KEY, ANTHROPIC_API_KEY, or AI_PROVIDER=openai_compatible with AI_BASE_URL and AI_MODEL." },
  firecrawl: { label: "Website crawler (Firecrawl)", affects: "Importing a website or URL into Knowledge and the Brand Kit.", setup: "Run Firecrawl and set FIRECRAWL_URL." },
  embeddings: { label: "Embeddings", affects: "Semantic knowledge search (keyword search still works).", setup: "Set EMBEDDINGS_URL (TEI/bge-m3), VOYAGE_API_KEY, or EMBEDDINGS_PROVIDER=openai_compatible with EMBEDDINGS_URL and EMBEDDINGS_MODEL." },
  docling: { label: "Document parser (Docling)", affects: "PDF/Office document ingestion.", setup: "Run Docling and set DOCLING_SERVICE_URL." },
  whisper: { label: "Transcription (Whisper)", affects: "Audio/video transcripts for Knowledge.", setup: "Run a Whisper endpoint and set WHISPER_URL." },
  comfyui: { label: "Image generation", affects: "AI image creation. Uploading your own images works.", setup: "Run ComfyUI (GPU) and set COMFYUI_URL, or set IMAGE_API_BASE_URL and register a model for it." },
  ffmpeg: { label: "Video rendering (ffmpeg)", affects: "Rendering videos from the video editor.", setup: "Install ffmpeg on the worker host or set FFMPEG_PATH." },
  postiz: { label: "Social publishing (Postiz)", affects: "Connecting accounts and publishing/scheduling to social networks.", setup: "Run Postiz and set POSTIZ_URL. Publishing stays off until then." },
  analytics: { label: "Analytics sources (Matomo / ads sync)", affects: "Real website and ad analytics.", setup: "Connect Matomo or the ads-sync service." },
  ads: { label: "Ad platforms (Google / Meta)", affects: "Syncing and managing ad campaigns.", setup: "Run ads-sync and set ADS_SYNC_URL/ADS_SYNC_SECRET." },
  billing: { label: "Billing and payments (Lago)", affects: "Plans, invoices and card/UPI payments.", setup: "Run Lago and set LAGO_API_URL/LAGO_API_KEY." },
  email: { label: "Email delivery (SMTP)", affects: "Transactional email (service updates, invites).", setup: "Set SMTP_HOST/PORT/USER/PASS." },
  push: { label: "Push notifications (Web Push)", affects: "Notifications delivered to phones/browsers.", setup: "Set VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY." },
  tracing: { label: "AI tracing (Langfuse)", affects: "Observability of AI runs.", setup: "Set LANGFUSE_* keys." },
};

export interface ProviderRow { key: ProviderKey | "temporal"; label: string; status: "configured" | "local_only" | "not_configured"; detail: string; affects: string; setup: string }

export function providerRows(env: NodeJS.ProcessEnv, temporalUp: boolean | null): ProviderRow[] {
  const f = providerFlags(env);
  const rows: ProviderRow[] = (Object.keys(LABEL) as ProviderKey[]).map((key) => {
    const meta = LABEL[key];
    if (!f[key]) return { key, ...meta, status: "not_configured" as const, detail: "Not configured" };
    if (key === "email") {
      const local = /^(127\.0\.0\.1|localhost)$/.test(env.SMTP_HOST ?? "");
      return { key, ...meta, status: local ? ("local_only" as const) : ("configured" as const), detail: local ? "Local mail catcher only: nothing is delivered to real inboxes (view mail at http://127.0.0.1:54324)." : `Sending via ${env.SMTP_HOST} (mode: ${env.EMAIL_MODE ?? "allowlist"})` };
    }
    return { key, ...meta, status: "configured" as const, detail: "Configured" };
  });
  const addr = env.TEMPORAL_ADDRESS || "localhost:7233";   // the same default the client uses
  const local = /^(127\.0\.0\.1|localhost)(:|$)/.test(addr);
  rows.unshift({
    key: "temporal", label: "Background workflows (Temporal)", affects: "Everything that runs in the background: ingestion, generation, campaigns, service workflows.",
    setup: "Run Temporal (local dev server or Temporal Cloud) and a worker.",
    status: temporalUp === true ? (local ? "local_only" : "configured") : "not_configured",
    detail: temporalUp === true ? (local ? "Local development server (in memory; scheduled analytics/billing jobs are not available on it)." : `Connected to ${addr}`) : temporalUp === false ? `Not reachable at ${addr}` : "Unknown",
  });
  return rows;
}
