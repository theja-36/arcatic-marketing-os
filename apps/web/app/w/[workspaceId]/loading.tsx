import { Skeleton } from "@arcatic/ui";

/** The page's outline while it loads: a title, a wide card and two below it. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-6 md:p-8">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="mt-2 h-48 w-full rounded-[18px]" />
      <div className="grid gap-5 md:grid-cols-12"><Skeleton className="h-40 rounded-[18px] md:col-span-8" /><Skeleton className="h-40 rounded-[18px] md:col-span-4" /></div>
    </div>
  );
}
