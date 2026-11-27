/**
 * pnpm eval:ai [--models a,b,c] [--cases x,y] [--max-requests 40] [--deny-data-collection] [--list]
 *
 * Free models only; it refuses anything else. It uses your key's daily free requests (one per
 * case per model), keeps what it finished, and carries on where it stopped when run again.
 * Writes docs/evidence/ai-eval-<date>/ (results.json and report.md). No database is touched.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AppError, isFreeModelId } from "@arcatic/core";
import { OpenRouterProvider, openRouterKeyInfo, openRouterModels, openRouterRequest, type LlmProvider } from "../src/index.js";
import { CASES, candidates, checkBrand, report, type Row } from "./cases.js";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1] ?? ""; };
const flag = (name: string) => process.argv.includes(`--${name}`);

// chosen as candidates because they are free today and answer in JSON, not as winners
const MODELS = (arg("models") ?? "baidu/ernie-5.5-flash-preview:free,particle-ai/particle-1:free,nvidia/nemotron-3.5-super-vl:free,google/gemma-4-31b-it:free").split(",").map((s) => s.trim()).filter(Boolean);
const EMBED = (arg("embedding-models") ?? "nvidia/nemotron-3-embed-1b:free,nvidia/nemotron-3.5-embed-1b:free").split(",").map((s) => s.trim()).filter(Boolean);
const SPACING_MS = 3_500;   // under 20 requests a minute

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const DOCS = [
  "We blend our masala tea by hand every Monday.", "మా దుకాణం ఆదివారం సెలవు.", "A 100 g tin of Monsoon Masala costs ₹240.",
  "మేము వరంగల్ స్టేషన్ రోడ్‌లో ఉన్నాము.", "Teas can be returned unopened within seven days.", "శనివారం ఉదయం ఉచిత రుచి కార్యక్రమం ఉంటుంది.",
];
const QUERIES: Array<[string, number]> = [["when is the shop closed", 1], ["టీ ధర ఎంత", 2], ["where are you located", 3], ["can I send it back", 4], ["free tasting event", 5], ["ఎప్పుడు కలుపుతారు", 0]];

async function embeddingsEval(apiKey: string, dataCollection: "deny" | "allow", spend: () => Promise<boolean>): Promise<string> {
  const lines = ["The library needs 1024 numbers per passage. Retrieval: six questions in English and Telugu, right passage first.", "", "| Model | Dimensions | Right first | Seconds |", "|---|---|---|---|"];
  for (const model of EMBED) {
    if (!isFreeModelId(model)) { lines.push(`| ${model} | not tried (paid) | | |`); continue; }
    if (!(await spend())) break;
    const start = Date.now();
    try {
      const r = await openRouterRequest("/embeddings", { apiKey, body: { model, input: [...DOCS, ...QUERIES.map((q) => q[0])], dimensions: 1024, provider: { data_collection: dataCollection, max_price: { prompt: 0, completion: 0 } } } }) as { data?: Array<{ index: number; embedding: number[] }> };
      const v = [...(r.data ?? [])].sort((a, b) => a.index - b.index).map((d) => d.embedding);
      if (v.length !== DOCS.length + QUERIES.length) { lines.push(`| ${model} | no usable answer | | |`); continue; }
      const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0) / (Math.hypot(...a) * Math.hypot(...b));
      const right = QUERIES.filter(([, want], i) => { const q = v[DOCS.length + i]!; const scores = DOCS.map((_, d) => cos(q, v[d]!)); return scores.indexOf(Math.max(...scores)) === want; }).length;
      lines.push(`| ${model} | ${v[0]!.length}${v[0]!.length === 1024 ? "" : " (can't be stored as is)"} | ${right}/${QUERIES.length} | ${((Date.now() - start) / 1000).toFixed(1)} |`);
    } catch (e) {
      lines.push(`| ${model} | ${e instanceof Error ? e.message : "failed"} | | |`);
    }
  }
  return lines.join("\n");
}

async function main() {
  if (flag("list")) {
    for (const m of (await openRouterModels()).filter((m) => isFreeModelId(m.id))) console.log(`${m.id}  ${m.structured ? "schema" : "json"}`);
    return;
  }
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set. Add it with: bash scripts/ai/set-openrouter-key.sh");
  const paid = MODELS.filter((m) => !isFreeModelId(m));
  if (paid.length) throw new Error(`Only free models can be evaluated: ${paid.join(", ")}`);
  const dataCollection = flag("deny-data-collection") ? "deny" as const : "allow" as const;   // the prompts are made up

  const date = new Date().toISOString().slice(0, 10);
  const dir = join(process.cwd(), "docs/evidence", arg("out") ?? `ai-eval-${date}`);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "results.json");
  const saved: { rows: Row[]; embeddings?: string } = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { rows: [] };
  // an answer is kept; a limit or outage is tried again next time
  const done = new Set(saved.rows.map((r) => `${r.model}|${r.caseId}`));

  const info = await openRouterKeyInfo(apiKey);
  const remaining = info.freeRequests?.remaining ?? 50;
  const budget = Math.min(Number(arg("max-requests") ?? 40), remaining);
  console.log(`Free requests left today: ${remaining}. This run will use at most ${budget}.`);

  const catalogue = new Map((await openRouterModels()).map((m) => [m.id, m]));
  const models = arg("models") !== undefined ? MODELS : candidates(MODELS, [...catalogue.values()]);
  console.log(`Comparing: ${models.join(", ")}`);
  const brand = await checkBrand();
  const wanted = arg("cases")?.split(",");
  let used = 0;
  let last = 0;
  const spend = async () => {
    if (used >= budget) return false;
    used++;
    await sleep(Math.max(0, last + SPACING_MS - Date.now()));
    last = Date.now();
    return true;
  };
  const save = () => {
    writeFileSync(file, JSON.stringify(saved, null, 1));
    writeFileSync(join(dir, "report.md"), report(saved.rows, { date, dataCollection, embeddings: saved.embeddings }));
  };

  const gone = new Set<string>();
  // case by case, so a run cut short still compares every model on the same cases
  run: for (const c of CASES.filter((x) => !wanted || wanted.includes(x.id))) {
    for (const model of models) {
      if (done.has(`${model}|${c.id}`) || gone.has(model)) continue;
      const spec = catalogue.get(model);
      if (!spec) { console.log(`${model}: not offered today`); gone.add(model); continue; }
      if (!(await spend())) { console.log("Stopping: this run's request budget is used up. Run again to continue."); break run; }
      const seen = { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, upstream: undefined as string | undefined };
      const provider = new OpenRouterProvider({ apiKey, mode: "managed", freeOnly: true, dataCollection });
      const llm: LlmProvider = {
        async generateStructured(req) {
          const t = Date.now();
          try {
            const r = await provider.generateStructured({ ...req, model, maxTokens: Math.min(req.maxTokens ?? 12_000, 12_000), responseMode: spec.structured ? "json_schema" : "json_object", reasoning: spec.reasoning });
            Object.assign(seen, { inputTokens: r.usage.inputTokens + r.usage.cacheReadTokens, outputTokens: r.usage.outputTokens, costUsd: (r.usage.costUsdMicros ?? 0) / 1e6, upstream: r.served?.upstream });
            return r;
          } finally { seen.ms = Date.now() - t; }
        },
      };
      const row: Row = { model, caseId: c.id, task: c.task, language: c.language, ok: false, checks: {}, text: "", at: new Date().toISOString(), ...seen };
      try {
        const r = await c.run(llm, brand);
        Object.assign(row, seen, { checks: r.checks, notes: r.notes, text: r.text, ok: Object.values(r.checks).every(Boolean) });
      } catch (e) {
        const message = e instanceof Error ? e.message : "failed";
        const temporary = e instanceof AppError && (e.code === "rate_limited" || (e.retryable && !/JSON|schema/.test(message)));
        console.log(`${c.id} ${model}: ${message}`);
        if (e instanceof AppError && e.code === "rate_limited") gone.add(model);
        if (/rejected the key|no credit/.test(message)) throw e;
        if (temporary) continue;
        Object.assign(row, seen, { error: message });
      }
      saved.rows.push(row);
      console.log(`${c.id} ${model}: ${row.error ?? (row.ok ? "pass" : "fail")} (${(row.ms / 1000).toFixed(1)}s)`);
      save();
    }
  }
  if (!saved.embeddings && !flag("no-embeddings") && used + EMBED.length <= budget) saved.embeddings = await embeddingsEval(apiKey, dataCollection, spend);
  save();
  console.log(`Report: ${join(dir, "report.md")}  (${used} requests used)`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
