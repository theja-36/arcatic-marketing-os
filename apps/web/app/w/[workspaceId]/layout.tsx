"use client";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FlaskConical, Headset, Plus } from "lucide-react";
import { cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { SECTIONS, brandFromPath, sectionFor, type NavCtx } from "@/lib/nav";
import { NotificationsBell } from "@/components/mobile/Notifications";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { BRANDS_CHANGED, BrandSwitcher, type BrandLite } from "@/components/shell/BrandSwitcher";

/** Shown when paid work is paused (trial ended, payment overdue, cancelled) or about to be. */
function BillingBanner({ workspaceId }: { workspaceId: string }) {
  const { data } = useApi<{ state: { canSpend: boolean; reason?: string; warning?: string } }>(`/workspaces/${workspaceId}/billing`);
  const s = data?.state;
  if (!s || (s.canSpend && !s.warning)) return null;
  return (
    <div role="status" className={cn("mb-4 rounded-[var(--radius)] border p-3 text-sm", s.canSpend ? "border-[var(--warning)]" : "border-[var(--danger)]")}>
      {s.canSpend ? s.warning : <><span className="font-medium">Creating is paused.</span> {s.reason}</>}{" "}
      <Link className="text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/settings/billing`}>Billing</Link>
    </div>
  );
}

/** Slim strip on every page of a workspace flagged as demo: everything in it is sample data and nothing is connected. */
function DemoStrip({ workspaceId }: { workspaceId: string }) {
  return (
    <div role="status" className="flex items-start gap-2 border-b border-[color-mix(in_srgb,var(--accent-2)_35%,var(--border))] bg-[color-mix(in_srgb,var(--accent-2)_9%,var(--surface))] px-4 py-2 text-[13px] md:px-6">
      <FlaskConical size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-2)]" />
      <p>
        <strong>Local demo workspace.</strong> Sample data only: nothing here is a real customer, post, metric or payment, and no social account or email provider is connected. The sample drafts were written by hand, not by AI.{" "}
        <Link className="font-medium text-[var(--accent)] underline-offset-2 hover:underline" href={`/w/${workspaceId}/settings/integrations`}>What is and isn&apos;t configured</Link>
      </p>
    </div>
  );
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const path = usePathname();
  const { data: ws } = useApi<{ name: string; role: string; settings?: { demo?: boolean } | null }>(`/workspaces/${workspaceId}`);
  const brands = useApi<{ data: BrandLite[] }>(`/workspaces/${workspaceId}/brands`);
  const desk = useApi<{ role: string }>("/desk/me");   // 404 for everyone outside the service team
  useEffect(() => {   // a screen that renames a brand says so, and the top bar reads the names again
    const again = () => void brands.reload();
    window.addEventListener(BRANDS_CHANGED, again);
    return () => window.removeEventListener(BRANDS_CHANGED, again);
  }, [brands.reload]);
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => { try { setStored(localStorage.getItem(`arcatic:brand:${workspaceId}`)); } catch { /* ignore */ } }, [workspaceId]);

  const list = brands.data?.data ?? [];
  const fromPath = brandFromPath(path);
  const brand = fromPath ?? (stored && list.some((b) => b.id === stored) ? stored : list[0]?.id ?? null);
  const ctx: NavCtx = { ws: workspaceId, brand };
  const section = sectionFor(path);
  const hrefOf = (s: (typeof SECTIONS)[number]) => (s.needsBrand && !brand ? `/w/${workspaceId}/brands` : s.href(ctx));
  // The small-screen bar scrolls sideways: bring the current section into view.
  const bottomBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = bottomBar.current, item = bar?.querySelector<HTMLElement>('[aria-current="page"]');
    if (bar && item) bar.scrollLeft = item.offsetLeft - (bar.clientWidth - item.offsetWidth) / 2;
  }, [section?.key]);

  return (
    <div className="min-h-dvh">
      {ws?.settings?.demo && <DemoStrip workspaceId={workspaceId} />}
      <div className="flex min-h-dvh">
        {/* left rail (md+) */}
        <aside className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col items-center gap-1 border-r border-[var(--border)] bg-[var(--surface)] py-3 md:flex lg:w-[208px] lg:items-stretch lg:px-3" aria-label="Primary">
          <Link href={`/w/${workspaceId}`} className="mb-3 flex items-center gap-2 px-2 lg:px-2">
            <span aria-hidden className="font-display grid h-9 w-9 place-items-center rounded-[10px] bg-[var(--accent)] text-lg font-semibold text-[var(--accent-fg)]">A</span>
            <span className="font-display hidden text-lg font-semibold lg:inline">Arcatic</span>
          </Link>
          <nav className="flex flex-1 flex-col gap-0.5">
            {SECTIONS.map((s) => {
              const active = section?.key === s.key;
              const Icon = s.icon;
              return (
                <Link key={s.key} href={hrefOf(s)} aria-current={active ? "page" : undefined} title={s.label}
                  className={cn("group flex h-10 items-center justify-center gap-3 rounded-[var(--radius-sm)] px-3 text-sm transition lg:justify-start",
                    active ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
                  <Icon size={19} aria-hidden strokeWidth={active ? 2.2 : 1.8} />
                  <span className="hidden lg:inline">{s.label}</span>
                </Link>
              );
            })}
          </nav>
          {desk.data && (
            <Link href="/desk" title="Service desk (staff)" className="flex h-10 items-center justify-center gap-3 rounded-[var(--radius-sm)] px-3 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-2)] lg:justify-start">
              <Headset size={19} aria-hidden /><span className="hidden lg:inline">Service desk</span>
            </Link>
          )}
        </aside>

        <div className="min-w-0 flex-1 pb-20 md:pb-0">
          {/* top bar */}
          <div className="sticky top-0 z-20 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur">
            <div className="flex h-14 items-center gap-3 px-4 md:px-6">
              <Link href={`/w/${workspaceId}`} className="hidden min-w-0 max-w-[14rem] truncate text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] sm:block" title="Workspace">{ws?.name ?? "…"}</Link>
              <span aria-hidden className="hidden text-[var(--border-strong)] sm:block">/</span>
              <BrandSwitcher ws={workspaceId} brands={list} current={brand} />
              <div className="ml-auto flex items-center gap-1">
                {brand && ws && ["owner", "admin", "editor", "contributor"].includes(ws.role) && (
                  <Link href={`/w/${workspaceId}/b/${brand}/create`} className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3 text-sm font-medium text-[var(--accent-fg)] shadow-[var(--shadow-1)] transition hover:brightness-110">
                    <Plus size={16} aria-hidden /> <span className="hidden sm:inline">Create</span>
                  </Link>
                )}
                <ThemeToggle />
                <NotificationsBell />
              </div>
            </div>
            {section?.tabs && (
              <nav className="flex gap-1 overflow-x-auto px-3 md:px-5" aria-label={`${section.label} sections`}>
                {section.tabs.map((t) => {
                  const active = t.match.test(path);
                  return (
                    <Link key={t.label} href={brand || !section.needsBrand ? t.href(ctx) : "#"} aria-current={active ? "page" : undefined}
                      className={cn("relative whitespace-nowrap px-3 py-2.5 text-sm transition", active ? "font-semibold text-[var(--text)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
                      {t.label}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
            {ws && ["owner", "admin", "editor"].includes(ws.role) && !path.includes("/settings/billing") && <BillingBanner workspaceId={workspaceId} />}
            {children}
          </main>
        </div>
      </div>

      {/* bottom bar (small screens) */}
      <nav ref={bottomBar} className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Primary">
        {SECTIONS.map((s) => {
          const active = section?.key === s.key;
          const Icon = s.icon;
          return (
            <Link key={s.key} href={hrefOf(s)} aria-current={active ? "page" : undefined}
              className={cn("flex min-w-[68px] flex-1 flex-col items-center gap-0.5 px-2 py-2 text-[10px]", active ? "font-semibold text-[var(--accent)]" : "text-[var(--text-muted)]")}>
              <Icon size={20} aria-hidden /><span>{s.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
