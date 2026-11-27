/**
 * pnpm eval:ai [--models a,b,c] [--cases x,y] [--repeat 1] [--max-requests 40] [--effort low] [--deny-data-collection] [--list]
 *
 * Free models only; it refuses anything else, stops at the first charge (the spend cap is $0), and
 * won't start unless the key has its own spend limit and expiry. It uses your key's daily free requests (one per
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
const SPEND_CAP_USD = 0;   // raising this means paying: not without the owner's approval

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
  const done = new Set(saved.rows.map((r) => `${r.model}|${r.caseId}|${r.rep ?? 0}`));

  const info = await openRouterKeyInfo(apiKey);
  if (info.limitUsd === null || !info.expiresAt) throw new Error("Set a spend limit and an expiry on this key in the OpenRouter dashboard first. Nothing was sent to a model.");
  const repeat = Math.min(5, Math.max(1, Math.floor(Number(arg("repeat") ?? 1)) || 1));
  let charged = 0;
  const remaining = info.freeRequests?.remaining ?? 50;
  const budget = Math.min(Number(arg("max-requests") ?? 40), remaining);
  console.log(`Free requests left today: ${remaining}. This run will use at most ${budget}.`);

  const catalogue = new Map((await openRouterModels()).map((m) => [m.id, m]));
  const models = arg("models") !== undefined ? MODELS : candidates(MODELS, [...catalogue.values()]);
  console.log(`Comparing: ${models.join(", ")}`);
  const brand = await checkBrand();
  const wanted = arg("cases")?.split(",");
  const effort = arg("effort") as "low" | "medium" | "high" | undefined;   // how hard a reasoning model thinks, instead of the app's choice for the task
  let used = 0;
  let last = 0;
  const spend = async () => {
    if (used >= budget) return false;
    used++;
    await sleep(Math.max(0, last + SPACING_MS - Date.now()));
    last = Date.now();
    return true;
  };
  let money = "";
  const save = () => {
    writeFileSync(file, JSON.stringify(saved, null, 1));
    writeFileSync(join(dir, "report.md"), report(saved.rows, { date, dataCollection, embeddings: saved.embeddings, runs: repeat, spend: money }));
  };

  const gone = new Set<string>();
  const limited = new Map<string, number>();   // times each model's host asked us to slow down
  // case by case, so a run cut short still compares every model on the same cases
  run: for (let rep = 0; rep < repeat; rep++) for (const c of CASES.filter((x) => !wanted || wanted.includes(x.id))) {
    for (const model of models) {
      if (done.has(`${model}|${c.id}|${rep}`) || gone.has(model)) continue;
      const spec = catalogue.get(model);
      if (!spec) { console.log(`${model}: not offered today`); gone.add(model); continue; }
      if (!(await spend())) { console.log("Stopping: this run's request budget is used up. Run again to continue."); break run; }
      const seen = { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, upstream: undefined as string | undefined };
      const provider = new OpenRouterProvider({ apiKey, mode: "managed", freeOnly: true, dataCollection });
      const llm: LlmProvider = {
        async generateStructured(req) {
          const t = Date.now();
          try {
            const r = await provider.generateStructured({ ...req, ...(effort && { effort }), model, maxTokens: Math.min(req.maxTokens ?? 12_000, 12_000), responseMode: spec.structured ? "json_schema" : "json_object", reasoning: spec.reasoning });
            charged += (r.usage.costUsdMicros ?? 0) / 1e6;
            Object.assign(seen, { inputTokens: r.usage.inputTokens + r.usage.cacheReadTokens, outputTokens: r.usage.outputTokens, costUsd: (r.usage.costUsdMicros ?? 0) / 1e6, upstream: r.served?.upstream });
            return r;
          } finally { seen.ms = Date.now() - t; }
        },
      };
      const row: Row = { model, caseId: c.id, task: c.task, language: c.language, ok: false, checks: {}, text: "", at: new Date().toISOString(), rep, ...seen };
      try {
        const r = await c.run(llm, brand);
        Object.assign(row, seen, { checks: r.checks, notes: r.notes, text: r.text, ok: Object.values(r.checks).every(Boolean) });
      } catch (e) {
        const message = e instanceof Error ? e.message : "failed";
        const temporary = e instanceof AppError && (e.code === "rate_limited" || (e.retryable && !/JSON|schema/.test(message)));
        console.log(`${c.id} ${model}: ${message}`);
        // a free model's host is often busy for a moment: wait, and only give up on it after the third time
        if (e instanceof AppError && e.code === "rate_limited") {
          const times = (limited.get(model) ?? 0) + 1;
          limited.set(model, times);
          if (times >= 3) { console.log(`${model}: limited ${times} times, leaving it for another run`); gone.add(model); }
          else await sleep(Math.min(60_000, Number((e.details as { retryAfterMs?: number } | undefined)?.retryAfterMs) || 20_000));
        }
        if (/rejected the key|no credit/.test(message)) throw e;
        if (temporary) continue;
        Object.assign(row, seen, { error: message });
      }
      limited.delete(model);   // it answered, so earlier slow-downs no longer count
      saved.rows.push(row);
      console.log(`${c.id} ${model}${repeat > 1 ? ` run ${rep + 1}` : ""}: ${row.error ?? (row.ok ? "pass" : "fail")} (${(row.ms / 1000).toFixed(1)}s)`);
      save();
      if (charged > SPEND_CAP_USD) { console.log(`Stopping: a request was charged ($${charged.toFixed(6)}) and the spend cap is $${SPEND_CAP_USD}.`); break run; }
    }
  }
  if (!saved.embeddings && !flag("no-embeddings") && used + EMBED.length <= budget) saved.embeddings = await embeddingsEval(apiKey, dataCollection, spend);
  const after = await openRouterKeyInfo(apiKey).catch(() => null);
  money = `Money: spend cap $${SPEND_CAP_USD}; cost reported by the requests $${charged.toFixed(6)}; the key's recorded usage was $${info.usageUsd} before and ${after ? `$${after.usageUsd}` : "unreadable"} after.`;
  save();
  console.log(money);
  console.log(`Report: ${join(dir, "report.md")}  (${used} requests used)`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
