import { isRole, roleCan, type NoticeContent, type Permission } from "@arcatic/core";
import { signReceipt, type Db } from "@arcatic/database";
import type { Mailer, WebPushSender } from "@arcatic/integrations";

/**
 * One way to notify people: an in-app row (the feed), then Web Push to their registered
 * browsers and, for critical events, an email. Delivery is best effort and recorded on the row
 * (`delivery`); a failed push or email never fails the action that caused it. Repeats with the
 * same dedupe key are skipped before anything is sent.
 */
export interface Recipient { userId: string; audience: "customer" | "staff"; workspaceId?: string | null }
export interface DeliveryReport { notificationId: string; userId: string; push: Array<{ status: number | null; ok: boolean; expired?: boolean }>; email: { sent: boolean; reason?: string } | null }

export function createNotifier(deps: { db: Db; push?: WebPushSender | null; mailer?: Mailer | null; appUrl?: string; receiptSecret?: string; receiptUrl?: string; log?: (m: string, d?: unknown) => void }) {
  const { db } = deps;
  const log = deps.log ?? ((m, d) => console.warn(JSON.stringify({ level: "warn", msg: m, ...(d as object) })));

  async function deliver(id: string, userId: string, n: NoticeContent): Promise<DeliveryReport> {
    const report: DeliveryReport = { notificationId: id, userId, push: [], email: null };
    if (deps.push) {
      const devs = await db.from("user_devices").select("id, endpoint, keys").eq("user_id", userId).eq("kind", "webpush");
      for (const d of (devs.data ?? []) as Array<{ id: string; endpoint: string; keys: { p256dh?: string; auth?: string } }>) {
        const r = await deps.push.send({ endpoint: d.endpoint, keys: d.keys }, { title: n.title, body: n.body, link: n.pushLink, tag: `n-${id}`, id, ...(deps.receiptSecret && deps.receiptUrl && { receipt: signReceipt(deps.receiptSecret, id), receiptUrl: deps.receiptUrl }) });
        report.push.push(r.ok ? { status: r.status, ok: true } : { status: r.status, ok: false, expired: r.expired });
        if (!r.ok && r.expired) await db.from("user_devices").delete().eq("id", d.id);
        else if (r.ok) await db.from("user_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", d.id);
      }
    }
    if (n.email && deps.mailer) {
      const u = await db.from("users").select("email").eq("id", userId).maybeSingle();
      const to = (u.data as { email?: string } | null)?.email;
      if (!to) report.email = { sent: false, reason: "no email address" };
      else {
        try {
          const r = await deps.mailer.send({ to, subject: n.email.subject, text: n.email.text });
          report.email = r.sent ? { sent: true } : { sent: false, reason: r.reason };
        } catch (e) {
          report.email = { sent: false, reason: String((e as Error).message).slice(0, 200) };
        }
      }
    }
    await db.from("notifications").update({ delivery: { push: report.push, email: report.email, at: new Date().toISOString() } }).eq("id", id);
    return report;
  }

  return {
    async send(items: Array<{ to: Recipient; notice: NoticeContent; dedupeKey?: string; data?: Record<string, unknown> }>): Promise<DeliveryReport[]> {
      const seen = new Set<string>();
      const reports: DeliveryReport[] = [];
      for (const it of items) {
        if (!it.to.userId) continue;
        const key = `${it.to.userId}:${it.dedupeKey ?? it.notice.kind + it.notice.title}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const ins = await db.from("notifications").insert({
          user_id: it.to.userId, workspace_id: it.to.workspaceId ?? null, audience: it.to.audience, kind: it.notice.kind, title: it.notice.title.slice(0, 200),
          body: it.notice.body.slice(0, 1000), link: it.notice.link, data: it.data ?? {}, dedupe_key: it.dedupeKey ?? null,
        }).select("id").maybeSingle();
        if (ins.error || !ins.data) continue;   // 23505: already notified
        try {
          reports.push(await deliver((ins.data as { id: string }).id, it.to.userId, it.notice));
        } catch (e) {
          log("notification delivery failed", { error: String(e) });
        }
      }
      return reports;
    },
  };
}
export type Notifier = ReturnType<typeof createNotifier>;

/** Active service managers. */
export async function serviceManagers(db: Db): Promise<string[]> {
  const r = await db.from("service_staff").select("user_id").eq("role", "manager").eq("active", true);
  return ((r.data ?? []) as Array<{ user_id: string }>).map((m) => m.user_id);
}
/**
 * Active members who hold `perm` on a brand, by the same rule as app.brand_perm: the per-brand role
 * (brand_members.role) overrides the workspace role, and a brand-restricted member needs a
 * brand_members row for that brand. Jobs run with the service key, so RLS does not do this for them.
 * Returns a lookup (workspace, brand) → user ids, in workspace_members order. A null brand allows
 * only unrestricted members.
 */
export async function brandAudience(db: Db, workspaceIds: string[], brandIds: string[], perm: Permission): Promise<(workspaceId: string, brandId: string | null | undefined) => string[]> {
  const read = async <T>(ids: string[], get: (part: string[]) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => {
    const all: T[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const r = await get(ids.slice(i, i + 100));
      if (r.error) throw new Error(`brand audience: ${String((r.error as { message?: string }).message ?? r.error)}`);
      all.push(...((r.data ?? []) as T[]));
    }
    return all;
  };
  const members = await read<{ workspace_id: string; user_id: string; role: string; brand_restricted: boolean | null }>([...new Set(workspaceIds)], (part) =>
    db.from("workspace_members").select("workspace_id, user_id, role, brand_restricted").in("workspace_id", part).eq("status", "active"));
  const overrides = await read<{ brand_id: string; user_id: string; role: string | null }>([...new Set(brandIds)], (part) =>
    db.from("brand_members").select("brand_id, user_id, role").in("brand_id", part));
  const bm = new Map(overrides.map((o) => [`${o.brand_id}:${o.user_id}`, o]));
  return (workspaceId, brandId) => members.flatMap((m) => {
    if (m.workspace_id !== workspaceId) return [];
    const o = brandId ? bm.get(`${brandId}:${m.user_id}`) : undefined;
    if (m.brand_restricted && !o) return [];
    const role = o?.role ?? m.role;
    return isRole(role) && roleCan(role, perm) ? [m.user_id] : [];
  });
}

/** Customer-side recipients of a request: whoever asked, plus members who can approve on the request's brand. */
export async function requestCustomers(db: Db, req: { workspace_id?: string; brand_id?: string | null; created_by: string | null }): Promise<string[]> {
  // a failed read notifies only the requester, as before: it must not fail the action that caused it
  const who = req.workspace_id
    ? await brandAudience(db, [req.workspace_id], req.brand_id ? [req.brand_id] : [], "approval.decide").then((f) => f(req.workspace_id!, req.brand_id), () => [])
    : [];
  return [...new Set([req.created_by, ...who].filter((x): x is string => !!x))];
}
