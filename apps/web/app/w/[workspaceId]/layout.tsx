"use client";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FlaskConical, LayoutGrid, Plus, X } from "lucide-react";
import { Skeleton, buttonClass, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { SECTIONS, brandFromPath, sectionFor, type NavCtx, type Section } from "@/lib/nav";
import { NotificationsBell } from "@/components/mobile/Notifications";
import { BRANDS_CHANGED, BrandSwitcher, type BrandLite } from "@/components/shell/BrandSwitcher";
import { AccountMenu } from "@/components/shell/AccountMenu";
import { Wordmark, MugguMark } from "@/components/art/Muggu";

const CREATORS = ["owner", "admin", "editor", "contributor"];

/** Shown when paid work is paused (trial ended, payment overdue, cancelled) or about to be. */
function BillingBanner({ workspaceId }: { workspaceId: string }) {
  const { data } = useApi<{ state: { canSpend: boolean; reason?: string; warning?: string } }>(`/workspaces/${workspaceId}/billing`);
  const s = data?.state;
  if (!s || (s.canSpend && !s.warning)) return null;
  return (
    <div role="status" className={cn("rise mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] px-4 py-3 text-sm",
      s.canSpend ? "bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--warning)_30%,transparent)]" : "bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_30%,transparent)]")}>
      <span>{s.canSpend ? s.warning : <><span className="font-medium">Creating is paused.</span> {s.reason}</>}</span>
      <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/settings/billing`}>Open billing</Link>
    </div>
  );
}

/** Slim strip on every page of a workspace flagged as demo: everything in it is sample data and nothing is connected. */
function DemoStrip({ workspaceId }: { workspaceId: string }) {
  return (
    <div role="status" className="flex items-center gap-2.5 bg-[color-mix(in_srgb,var(--art-marigold)_16%,var(--bg))] px-4 py-2 text-[13px] text-[var(--text-muted)] md:px-6">
      <FlaskConical size={16} aria-hidden className="shrink-0 text-[var(--accent-2)]" />
      <p className="min-w-0">
        <span className="font-medium text-[var(--text)]">Demo workspace.</span> Sample data only: no real customers, posts, metrics or payments, and nothing is connected.{" "}
        <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/settings/integrations`}>What&apos;s set up</Link>
      </p>
    </div>
  );
}

/** One navigation row: icon, label, optional count. The active row carries the accent marker. */
function NavRow({ s, href, active, count, onClick }: { s: Section; href: string; active: boolean; count?: number; onClick?: () => void }) {
  const Icon = s.icon;
  return (
    <Link href={href} onClick={onClick} aria-current={active ? "page" : undefined} title={s.label}
      className={cn("relative flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-sm transition-colors duration-[var(--dur)]",
        active ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
      {active && <motion.span layoutId="nav-marker" aria-hidden className="absolute -left-4 top-2 h-5 w-[3px] rounded-r-full bg-[var(--accent)]" transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />}
      <Icon size={18} strokeWidth={1.7} aria-hidden className={active ? "text-[var(--accent)]" : undefined} />
      <span className="truncate">{s.label}</span>
      {!!count && <span className="ml-auto rounded-[6px] bg-[var(--accent-soft)] px-1.5 text-xs font-medium leading-5 text-[var(--accent-ink)]" aria-label={`${count} waiting`}>{count}</span>}
    </Link>
  );
}

function NavGroups({ hrefOf, active, counts, onNavigate }: { hrefOf: (s: Section) => string; active?: string; counts: Record<string, number>; onNavigate?: () => void }) {
  const groups: Array<{ key: Section["group"]; label?: string }> = [{ key: undefined }, { key: "make", label: "Make" }, { key: "grow", label: "Grow" }];
  return (
    <>
      {groups.map((g) => (
        <div key={g.label ?? "main"} className={g.label ? "mt-6" : undefined}>
          {g.label && <p className="mb-2 px-2.5 text-xs text-[var(--text-subtle)]">{g.label}</p>}
          <div className="flex flex-col gap-0.5">
            {SECTIONS.filter((s) => s.group === g.key).map((s) => <NavRow key={s.key} s={s} href={hrefOf(s)} active={active === s.key} count={counts[s.key]} onClick={onNavigate} />)}
          </div>
        </div>
      ))}
    </>
  );
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const path = usePathname();
  const { data: ws } = useApi<{ name: string; role: string; settings?: { demo?: boolean } | null }>(`/workspaces/${workspaceId}`);
  const brands = useApi<{ data: BrandLite[] }>(`/workspaces/${workspaceId}/brands`);
  const desk = useApi<{ role: string }>("/desk/me");   // 404 for everyone outside the service team
  const credits = useApi<{ available: number; held: number }>(`/workspaces/${workspaceId}/credits`);
  useEffect(() => {   // a screen that renames a brand says so, and the shell reads the names again
    const again = () => void brands.reload();
    window.addEventListener(BRANDS_CHANGED, again);
    return () => window.removeEventListener(BRANDS_CHANGED, again);
  }, [brands.reload]);
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => { try { setStored(localStorage.getItem(`arcatic:brand:${workspaceId}`)); } catch { /* ignore */ } }, [workspaceId]);
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  // small screens scroll the section tabs sideways: bring the current one into view
  useEffect(() => {
    document.querySelectorAll<HTMLElement>("[data-section-tabs] [aria-current=page]").forEach((el) => {
      const bar = el.parentElement!;
      bar.scrollLeft = el.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2;
    });
  }, [path]);

  const list = brands.data?.data ?? [];
  const fromPath = brandFromPath(path);
  const brand = fromPath ?? (stored && list.some((b) => b.id === stored) ? stored : list[0]?.id ?? null);
  const ctx: NavCtx = { ws: workspaceId, brand };
  const section = sectionFor(path);
  const hrefOf = (s: Section) => (s.needsBrand && !brand ? `/w/${workspaceId}/brands` : s.href(ctx));
  const approvals = useApi<{ data: unknown[] }>(brand && ws && ["owner", "admin", "reviewer"].includes(ws.role) ? `/workspaces/${workspaceId}/brands/${brand}/approvals` : null);
  const counts: Record<string, number> = { studio: approvals.data?.data.length ?? 0 };
  const settings = SECTIONS.find((s) => s.key === "settings")!;
  const canCreate = !!brand && !!ws && CREATORS.includes(ws.role);
  const createHref = brand ? `/w/${workspaceId}/b/${brand}/create` : `/w/${workspaceId}/brands`;

  return (
    <div className="min-h-dvh">
      {ws?.settings?.demo && <DemoStrip workspaceId={workspaceId} />}
      <div className="flex min-h-dvh">
        {/* sidebar (lg), rail (md) */}
        <aside aria-label="Primary" className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)] md:flex lg:w-[256px]">
          <div className="flex h-16 shrink-0 items-center px-5">
            <Link href={`/w/${workspaceId}`} aria-label="Arcatic home" className="rounded-[8px]">
              <Wordmark className="hidden lg:inline-flex" /><MugguMark size={32} className="lg:hidden" />
            </Link>
          </div>
          {/* full sidebar */}
          <div className="hidden min-h-0 flex-1 flex-col lg:flex">
            <div className="px-4 pb-4">{brands.data ? <BrandSwitcher ws={workspaceId} brands={list} current={brand} /> : <div aria-busy="true" aria-label="Loading brands"><Skeleton className="h-[50px] rounded-[12px]" /></div>}</div>
            <nav className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"><NavGroups hrefOf={hrefOf} active={section?.key} counts={counts} /></nav>
            <div className="space-y-1 border-t border-[var(--border)] px-4 py-3">
              <NavRow s={settings} href={hrefOf(settings)} active={section?.key === "settings"} />
              {credits.data && (
                <Link href={`/w/${workspaceId}/settings/billing`} className="flex items-center justify-between rounded-[10px] px-2.5 py-2 text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                  <span>Credits</span>
                  <span className="tabular font-display text-[15px] font-medium text-[var(--text)]">{credits.data.available.toLocaleString("en-IN")}</span>
                </Link>
              )}
              <AccountMenu workspaceId={workspaceId} staff={!!desk.data} />
            </div>
          </div>
          {/* icon rail */}
          <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-2 lg:hidden">
            {SECTIONS.map((s) => {
              const Icon = s.icon, on = section?.key === s.key;
              return (
                <Link key={s.key} href={hrefOf(s)} aria-current={on ? "page" : undefined} title={s.label} aria-label={s.label}
                  className={cn("grid h-10 w-10 place-items-center rounded-[10px] transition-colors duration-[var(--dur)]", on ? "bg-[var(--surface)] text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--border)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
                  <Icon size={19} strokeWidth={1.7} aria-hidden />
                </Link>
              );
            })}
            <div className="mt-auto pb-3"><AccountMenu workspaceId={workspaceId} staff={!!desk.data} compact /></div>
          </nav>
        </aside>

        <div className="min-w-0 flex-1 pb-24 md:pb-0">
          {/* top bar */}
          <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] backdrop-blur-md">
            <div className="flex h-16 items-center gap-3 px-4 md:px-8">
              <Link href={`/w/${workspaceId}`} aria-label="Arcatic home" className="md:hidden"><MugguMark size={30} /></Link>
              <div className="min-w-0 flex-1 lg:hidden">{brands.data ? <BrandSwitcher ws={workspaceId} brands={list} current={brand} compact /> : <div aria-busy="true" aria-label="Loading brands"><Skeleton className="h-9 w-40 rounded-[10px]" /></div>}</div>
              {section && (
                <div className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
                  {section.tabs ? (
                    <nav className="flex min-w-0 gap-1 overflow-x-auto" aria-label={`${section.label} sections`}>
                      {section.tabs.map((t) => {
                        const on = t.match.test(path);
                        return (
                          <Link key={t.label} href={brand || !section.needsBrand ? t.href(ctx) : "#"} aria-current={on ? "page" : undefined}
                            className={cn("relative whitespace-nowrap rounded-[9px] px-3 py-2 text-sm transition-colors duration-[var(--dur)]", on ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
                            {on && <motion.span layoutId="tab-pill" aria-hidden className="absolute inset-0 rounded-[9px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} />}
                            <span className="relative">{t.label}</span>
                          </Link>
                        );
                      })}
                    </nav>
                  ) : <span className="font-display text-[17px] font-medium">{section.label}</span>}
                </div>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {canCreate && <Link href={createHref} className={cn(buttonClass("primary"), "h-9 px-3.5")}><Plus size={17} aria-hidden /><span className="hidden sm:inline">Create</span></Link>}
                <NotificationsBell />
                <div className="hidden md:block lg:hidden"><AccountMenu workspaceId={workspaceId} staff={!!desk.data} compact side="bottom" /></div>
              </div>
            </div>
            {/* section tabs below lg */}
            {section?.tabs && (
              <nav data-section-tabs className="flex gap-1 overflow-x-auto px-3 pb-2 md:px-7 lg:hidden" aria-label={`${section.label} sections`}>
                {section.tabs.map((t) => {
                  const on = t.match.test(path);
                  return (
                    <Link key={t.label} href={brand || !section.needsBrand ? t.href(ctx) : "#"} aria-current={on ? "page" : undefined}
                      className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition-colors duration-[var(--dur)]", on ? "bg-[var(--text)] font-medium text-[var(--bg)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]")}>
                      {t.label}
                    </Link>
                  );
                })}
              </nav>
            )}
          </header>

          <main id="main" className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 md:py-8">
            {ws && ["owner", "admin", "editor"].includes(ws.role) && !path.includes("/settings/billing") && <BillingBanner workspaceId={workspaceId} />}
            <div key={path} className="rise">{children}</div>
          </main>
        </div>
      </div>

      {/* bottom bar (phones): the four places people go most, Create in the middle, everything else under More */}
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
          {(["home", "studio"] as const).map((k) => <BottomItem key={k} s={SECTIONS.find((s) => s.key === k)!} href={hrefOf(SECTIONS.find((s) => s.key === k)!)} active={section?.key === k} count={counts[k]} />)}
          <div className="flex justify-center pb-2">
            <Link href={createHref} aria-label="Create" className={cn("-mt-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-[0_6px_18px_color-mix(in_srgb,var(--accent)_40%,transparent)] transition-transform duration-[var(--dur)] active:scale-95", !canCreate && "pointer-events-none opacity-40")}>
              <Plus size={24} aria-hidden />
            </Link>
          </div>
          <BottomItem s={SECTIONS.find((s) => s.key === "calendar")!} href={hrefOf(SECTIONS.find((s) => s.key === "calendar")!)} active={section?.key === "calendar"} />
          {/* in a section that lives under More, this shows where you are; tapping still opens the full list */}
          {(() => {
            const here = section && !["home", "studio", "calendar"].includes(section.key) ? section : null;
            const Icon = here?.icon ?? LayoutGrid;
            return (
              <button type="button" onClick={() => setMore(true)} aria-expanded={more} aria-current={here ? "page" : undefined} aria-label={here ? `${here.label}, more sections` : "More sections"}
                className={cn("flex min-w-0 flex-col items-center gap-1 pb-2 pt-2.5 text-xs", more || here ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)]")}>
                <Icon size={21} strokeWidth={1.7} aria-hidden className={here ? "text-[var(--accent)]" : undefined} /><span aria-hidden className="max-w-full truncate">{here?.label ?? "More"}</span>
              </button>
            );
          })()}
        </div>
      </nav>
      <AnimatePresence>
        {more && (
          <>
            <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-50 bg-[var(--overlay)] md:hidden" onClick={() => setMore(false)} />
            <motion.div key="sheet" role="dialog" aria-label="All sections" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[24px] bg-[var(--bg)] px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 md:hidden">
              <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              <div className="mb-4 flex items-center justify-between">
                <AccountMenu workspaceId={workspaceId} staff={!!desk.data} side="bottom" />
                <button type="button" onClick={() => setMore(false)} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-2)]"><X size={20} aria-hidden /></button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SECTIONS.map((s) => {
                  const Icon = s.icon, on = section?.key === s.key;
                  return (
                    <Link key={s.key} href={hrefOf(s)} aria-current={on ? "page" : undefined}
                      className={cn("flex flex-col items-center gap-2 rounded-[14px] px-2 py-4 text-[13px] transition-colors", on ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]")}>
                      <Icon size={22} strokeWidth={1.6} aria-hidden className={on ? "text-[var(--accent)]" : undefined} />{s.label}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function BottomItem({ s, href, active, count }: { s: Section; href: string; active: boolean; count?: number }) {
  const Icon = s.icon;
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-xs", active ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)]")}>
      <Icon size={21} strokeWidth={1.7} aria-hidden className={active ? "text-[var(--accent)]" : undefined} />
      {s.label}
      {!!count && <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" aria-label={`${count} waiting`} />}
    </Link>
  );
}
