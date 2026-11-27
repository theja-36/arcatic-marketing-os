/**
 * Which text model service this installation uses, from environment variables only.
 *  - anthropic (default): ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or ANTHROPIC_PROFILE.
 *  - openai_compatible: any server with an OpenAI-style /chat/completions endpoint; needs AI_PROVIDER, AI_BASE_URL and AI_MODEL.
 *  - openrouter: AI_PROVIDER=openrouter and OPENROUTER_API_KEY. Models are chosen per task (Settings → AI), or OPENROUTER_MODEL for all.
 */
type Env = Record<string, string | undefined>;

export type LlmConfig =
  | { provider: "anthropic" }
  | { provider: "openai_compatible"; baseUrl: string; apiKey?: string; model: string }
  | { provider: "openrouter"; apiKey: string; model?: string };

const set = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

/** A key must not travel over plain HTTP, except to this machine. */
export function safeServiceUrl(name: string, raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error(`${name} must be a URL`); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw new Error(`${name} must use https (http is allowed for this machine only)`);
  return raw.replace(/\/+$/, "");
}

/** null: nothing is configured, so nothing may be generated. */
export function llmConfig(env: Env = process.env): LlmConfig | null {
  const provider = set(env.AI_PROVIDER) ?? "anthropic";
  if (provider === "anthropic") return set(env.ANTHROPIC_API_KEY) || set(env.ANTHROPIC_AUTH_TOKEN) || set(env.ANTHROPIC_PROFILE) ? { provider } : null;
  if (provider === "openrouter") {
    const apiKey = set(env.OPENROUTER_API_KEY);
    return apiKey ? { provider, apiKey, model: set(env.OPENROUTER_MODEL) } : null;
  }
  if (provider !== "openai_compatible") throw new Error(`AI_PROVIDER must be "anthropic", "openai_compatible" or "openrouter"`);
  const baseUrl = set(env.AI_BASE_URL);
  const model = set(env.AI_MODEL);
  return baseUrl && model ? { provider, baseUrl: safeServiceUrl("AI_BASE_URL", baseUrl), model, apiKey: set(env.AI_API_KEY) } : null;
}
