"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, BellRing } from "lucide-react";
import { cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { Spot } from "@/components/art/Spots";

type Note = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** Bell + list of the person's notifications (same API a native app would use). Looks and closes like the shell's popovers. */
export function NotificationsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Note[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const load = async () => {
    try { const r = await api<{ data: Note[]; unread: number }>("/me/notifications?limit=30"); setItems(r.data); setUnread(r.unread); } catch { /* signed out */ }
  };
  useEffect(() => {
    void load();
    const ch = supabase().channel("me:notifications").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => void load()).subscribe();
    return () => void supabase().removeChannel(ch);
  }, []);
  // outside click and Escape close the panel, as every popover in the shell does
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const [pushState, setPushState] = useState<"unknown" | "unsupported" | "off" | "on" | "denied" | "error">("unknown");
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setPushState("unsupported"); return; }
    if (Notification.permission === "denied") { setPushState("denied"); return; }
    navigator.serviceWorker.getRegistration().then(async (r) => {
      const sub = await r?.pushManager.getSubscription();
      if (!sub || Notification.permission !== "granted") { setPushState("off"); return; }
      // keep the server's device list in sync (new sign-in on this browser, or the device was pruned)
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api("/me/devices", { method: "POST", body: JSON.stringify({ kind: "webpush", endpoint: j.endpoint, keys: j.keys, label: navigator.userAgent.slice(0, 120) }) }).catch(() => undefined);
      setPushState("on");
    }).catch(() => setPushState("off"));
  }, [open]);
  /** Subscribe this browser with the server's VAPID key and register it as a device. */
  const enablePush = async () => {
    try {
      const { publicKey } = await api<{ publicKey: string }>("/me/push-key");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setPushState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(publicKey.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await api("/me/devices", { method: "POST", body: JSON.stringify({ kind: "webpush", endpoint: j.endpoint, keys: j.keys, label: navigator.userAgent.slice(0, 120) }) });
      setPushState("on");
    } catch { setPushState("error"); }
  };
  const markAll = async () => { await api("/me/notifications/read", { method: "POST", body: JSON.stringify({ all: true }) }).catch(() => undefined); void load(); };
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open}
        className={cn("relative grid h-10 w-10 place-items-center rounded-[10px] transition-colors duration-[var(--dur)]", open ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}
        onClick={() => setOpen(!open)}>
        <Bell size={20} strokeWidth={1.8} aria-hidden />
        {unread > 0 && <span aria-hidden className="tabular absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--accent)] px-1 text-[12px] font-medium leading-none text-[var(--accent-fg)] shadow-[0_0_0_2px_var(--bg)]">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Notifications"
            initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-2 top-16 z-50 flex max-h-[min(75dvh,560px)] origin-top flex-col overflow-hidden rounded-[14px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+6px)] sm:w-[23rem] sm:origin-top-right">
            <div className="flex items-center gap-2 px-4 pb-2 pt-3">
              <h2 className="font-display text-[15px] font-medium">Notifications</h2>
              {unread > 0 && <span className="tabular rounded-[6px] bg-[var(--accent-soft)] px-1.5 text-[12px] font-medium leading-5 text-[var(--accent-ink)]">{unread} new</span>}
              {unread > 0 && <button type="button" className="ml-auto inline-flex h-8 items-center rounded-[8px] px-2 text-[13px] font-medium text-[var(--accent-ink)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]" onClick={() => void markAll()}>Mark all read</button>}
            </div>
            <div className="px-1.5">
              {pushState === "off" && (
                <button type="button" className="flex min-h-10 w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-[var(--accent-ink)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]" onClick={() => void enablePush()}>
                  <BellRing size={16} aria-hidden className="shrink-0" />Get push notifications on this device
                </button>
              )}
              {pushState === "denied" && <p className="rounded-[8px] bg-[var(--bg)] px-2.5 py-2 text-[13px] text-[var(--text-muted)]">Notifications are blocked for this site in your browser settings.</p>}
              {pushState === "error" && <p className="rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--danger)]">Couldn&apos;t turn on push here.</p>}
            </div>
            <ul className="mt-1 min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] p-1.5">
              {items.length === 0 && (
                <li className="flex flex-col items-center gap-1 px-4 pb-5 pt-3 text-center">
                  <Spot name="bell" className="h-20 w-28" />
                  <p className="font-display text-[15px] font-medium">Nothing yet</p>
                  <p className="text-[13px] text-[var(--text-muted)]">When something needs you, it shows up here.</p>
                </li>
              )}
              {items.map((n) => (
                <li key={n.id}>
                  <Link href={n.link ?? "#"} className={cn("flex gap-2.5 rounded-[8px] px-2.5 py-2.5 text-sm transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]", !n.read_at && "bg-[color-mix(in_srgb,var(--accent-soft)_55%,transparent)]")}
                    onClick={() => { setOpen(false); void api("/me/notifications/read", { method: "POST", body: JSON.stringify({ ids: [n.id] }) }).then(load).catch(() => undefined); }}>
                    <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-[var(--accent)]")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block", n.read_at ? "text-[var(--text)]" : "font-medium text-[var(--text)]")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block text-[13px] leading-snug text-[var(--text-muted)]">{n.body}</span>}
                      <time dateTime={n.created_at} title={new Date(n.created_at).toLocaleString()} className="mt-0.5 block text-[12px] text-[var(--text-subtle)]">{ago(n.created_at)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
