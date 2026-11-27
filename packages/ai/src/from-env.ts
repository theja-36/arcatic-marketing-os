import { AppError } from "@arcatic/core";
import { AnthropicProvider } from "./anthropic.js";
import { llmConfig } from "./config.js";
import { OpenAiCompatibleProvider } from "./openai-compatible.js";
import type { LlmProvider, Tracer } from "./provider.js";

/** The configured text provider. With none configured, every call fails plainly: nothing is ever made up. */
export function llmFromEnv(env: Record<string, string | undefined> = process.env, tracer?: Tracer): LlmProvider {
  const cfg = llmConfig(env);
  if (!cfg || cfg.provider === "openrouter") {   // OpenRouter calls are made by the gateway, which adds the limits
    return { generateStructured: async () => { throw new AppError("not_configured", "No AI model is configured, so nothing was generated.", { retryable: false }); } };
  }
  return cfg.provider === "anthropic" ? new AnthropicProvider({ tracer }) : new OpenAiCompatibleProvider({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, tracer });
}
