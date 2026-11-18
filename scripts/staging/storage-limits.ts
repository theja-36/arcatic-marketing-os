/**
 * Aligns the two storage buckets (`media`, `service-files`) with this environment's upload limit.
 * Supabase's Free plan refuses any upload over 50 MB platform-wide, and a bucket limit can only tighten that, so
 * staging on Free must use 50. The migrations leave `media` at 500 MiB (right for Pro/production); run this after
 * the migrations. Dry-run by default — `--apply` writes. Idempotent. Buckets stay private; their allowed-MIME lists
 * are read and passed back unchanged.
 *
 *   UPLOAD_MAX_MB=50 npx tsx --env-file=<env> scripts/staging/storage-limits.ts            # show current → target
 *   UPLOAD_MAX_MB=50 npx tsx --env-file=<env> scripts/staging/storage-limits.ts --apply
 *
 * The same value must be set as UPLOAD_MAX_MB (API/worker) and NEXT_PUBLIC_UPLOAD_MAX_MB (web build).
 */
import { dbConfigFromEnv, getServiceClient } from "../../packages/database/src/clients.ts";
import { uploadMaxBytes } from "../../packages/core/src/limits.ts";

const env = process.env;
const apply = process.argv.includes("--apply");
async function main() {
  if (env.STAGING_TARGET !== "staging" && env.STAGING_TARGET !== "local-staging") { console.error("Set STAGING_TARGET=staging (or local-staging)."); process.exit(2); }
  const target = uploadMaxBytes(env.UPLOAD_MAX_MB);
  const db = getServiceClient(dbConfigFromEnv(env));
  let changed = 0;
  for (const id of ["media", "service-files"]) {
    const b = await db.storage.getBucket(id);
    if (b.error || !b.data) { console.error(`bucket ${id}: ${b.error?.message ?? "missing — apply the migrations first"}`); process.exit(1); }
    const cur = b.data.file_size_limit ?? null;
    const final = cur === null ? target : Math.min(cur, target);   // only ever tighten
    console.log(`${id}: private=${!b.data.public} limit ${cur === null ? "(platform default)" : `${cur / 1048576} MB`} → ${final / 1048576} MB${final === cur ? "  (already set)" : ""}`);
    if (b.data.public) { console.error(`bucket ${id} is PUBLIC — refusing`); process.exit(1); }
    if (final !== cur) {
      changed++;
      if (apply) {
        const u = await db.storage.updateBucket(id, { public: false, fileSizeLimit: final, ...(b.data.allowed_mime_types ? { allowedMimeTypes: b.data.allowed_mime_types } : {}) });
        if (u.error) { console.error(`bucket ${id}: ${u.error.message}`); process.exit(1); }
      }
    }
  }
  console.log(apply ? (changed ? "applied" : "nothing to change") : changed ? "dry-run: re-run with --apply to write" : "dry-run: nothing to change");
}
main().catch((e) => { console.error(String((e as Error).message).slice(0, 300)); process.exit(1); });
