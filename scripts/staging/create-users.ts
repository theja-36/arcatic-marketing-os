/**
 * Creates the first staging accounts while public sign-ups are OFF. Nothing is emailed: users are created through
 * the Auth admin API with the address already confirmed and no password; each person signs in later with the
 * normal "email me a sign-in link" form (that email is sent when THEY ask for it, and only to addresses Supabase
 * knows). Staff are then registered with the API's admin endpoint. Every address must be on EMAIL_ALLOWLIST
 * (exact addresses or test domains) — a real person outside it can't be created by mistake.
 *
 *   npx tsx --env-file=<env> scripts/staging/create-users.ts \
 *     --customer you+customer@gmail.com --manager you+manager@gmail.com --specialist you+specialist@gmail.com
 *   …add --apply to write. Without it this only prints what it would do.
 *
 * Needs: SUPABASE_URL + secret key, ADMIN_API_TOKEN, API_PUBLIC_URL (for staff registration), EMAIL_ALLOWLIST.
 * The customer then signs in and creates the organisation/workspace in the onboarding screen.
 */
import { dbConfigFromEnv, getServiceClient } from "../../packages/database/src/clients.ts";
import { isAllowedRecipient } from "../../packages/integrations/src/email.ts";

const env = process.env;
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };

async function main() {
  if (env.STAGING_TARGET !== "staging") { console.error("Set STAGING_TARGET=staging."); process.exit(2); }
  if (env.EMAIL_MODE === "all") { console.error("Refusing: EMAIL_MODE=all."); process.exit(2); }
  const allow = (env.EMAIL_ALLOWLIST ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const people = ([["customer", opt("customer")], ["manager", opt("manager")], ["specialist", opt("specialist")]] as const)
    .filter((p): p is [typeof p[0], string] => !!p[1]).map(([role, email]) => ({ role, email: email.trim().toLowerCase() }));
  if (!people.length) { console.error("Give at least one of --customer, --manager, --specialist <address>."); process.exit(2); }
  const bad = people.filter((p) => !isAllowedRecipient("allowlist", allow, p.email));
  if (bad.length) { console.error(`Refusing — not on EMAIL_ALLOWLIST: ${bad.map((b) => b.email).join(", ")}`); process.exit(1); }
  if (new Set(people.map((p) => p.email)).size !== people.length) { console.error("Each role needs a different address (plus-addressing works: you+manager@…, if that exact address is allow-listed)."); process.exit(2); }

  for (const p of people) console.log(`${apply ? "create" : "would create"}: ${p.role.padEnd(10)} ${p.email}${p.role === "customer" ? "" : "   → then register as service staff"}`);
  if (!apply) { console.log("dry-run only (nothing written, nothing emailed). Add --apply."); return; }

  const db = getServiceClient(dbConfigFromEnv(env));
  for (const p of people) {
    const made = await db.auth.admin.createUser({ email: p.email, email_confirm: true });
    if (made.error && !/already|registered|exists/i.test(made.error.message)) { console.error(`${p.email}: ${made.error.message}`); process.exit(1); }
    console.log(`${p.email}: ${made.error ? "already exists" : "created (no email sent)"}`);
    if (p.role === "customer") continue;
    const api = (env.API_PUBLIC_URL ?? "").replace(/\/+$/, "");
    const r = await fetch(`${api}/admin/service-staff`, {
      method: "PUT", headers: { authorization: `Bearer ${env.ADMIN_API_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ email: p.email, role: p.role, displayName: p.role === "manager" ? "Staging Manager" : "Staging Specialist", skills: p.role === "specialist" ? ["writing", "design", "ads"] : [], active: true }),
      signal: AbortSignal.timeout(20_000),
    });
    console.log(`${p.email}: service staff (${p.role}) → HTTP ${r.status}${r.ok ? "" : " — is the API deployed and ADMIN_API_TOKEN correct?"}`);
    if (!r.ok) process.exit(1);
  }
}
main().catch((e) => { console.error(String((e as Error).message).slice(0, 300)); process.exit(1); });
