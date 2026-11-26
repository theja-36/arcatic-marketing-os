/** A detail screen whose record couldn't be loaded: say so instead of waiting for ever. */
export function LoadFailed({ what, message }: { what: string; message: string }) {
  return (
    <div role="alert" className="flex flex-col gap-1">
      <h1 className="text-xl font-semibold">{what} couldn&rsquo;t be opened</h1>
      <p className="text-sm text-[var(--text-muted)]">{message}</p>
    </div>
  );
}
