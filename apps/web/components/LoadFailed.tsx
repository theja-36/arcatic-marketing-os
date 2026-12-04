import { Spot } from "@/components/art/Spots";

/** A detail screen whose record couldn't be loaded: say so instead of waiting for ever. */
export function LoadFailed({ what, message }: { what: string; message: string }) {
  return (
    <div role="alert" className="rise flex items-center gap-5 rounded-[var(--radius-lg)] bg-[var(--surface)] p-6 shadow-[inset_0_0_0_1px_var(--border)]">
      <Spot name="kite-loose" className="hidden h-20 w-28 shrink-0 sm:block" />
      <div className="min-w-0">
        <h1 className="font-display text-xl font-semibold">{what} couldn&rsquo;t be opened</h1>
        <p className="mt-1 text-[15px] text-[var(--text-muted)]">{message}</p>
      </div>
    </div>
  );
}
