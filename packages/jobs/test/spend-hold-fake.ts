/** Test stand-in for ai_hold_spend / ai_release_spend (migration 0041): spent + held + this call within each limit. */
export function spendHolds(spent: () => number = () => 0) {
  const holds = new Map<string, { day: string; job: string | null; micros: number }>();
  let n = 0;
  return {
    holds,
    rpc(fn: string, a: Record<string, unknown>): { data: unknown; error: null } | null {
      if (fn === "ai_release_spend") { holds.delete(a.p_id as string); return { data: null, error: null }; }
      if (fn !== "ai_hold_spend") return null;
      const sum = (f: (h: { day: string; job: string | null }) => boolean) => [...holds.values()].filter(f).reduce((t, h) => t + h.micros, 0);
      const worst = Number(a.p_worst);
      if (spent() + sum((h) => h.day === a.p_day_key) + worst > Number(a.p_day_limit)) return { data: { ok: false, reason: "day" }, error: null };
      if (a.p_job && a.p_run_limit !== null && spent() + sum((h) => h.job === a.p_job) + worst > Number(a.p_run_limit)) return { data: { ok: false, reason: "run" }, error: null };
      const id = `hold-${++n}`;
      holds.set(id, { day: a.p_day_key as string, job: (a.p_job as string | null) ?? null, micros: worst });
      return { data: { ok: true, id }, error: null };
    },
  };
}
