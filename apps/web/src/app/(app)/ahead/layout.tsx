import { type ReactNode, Suspense } from "react";
import { ComingSkeleton } from "@/ui/ahead/ahead-content";
import { AHEAD_PAGE } from "@/ui/ahead/ahead-page";
import { MonthsStoreRoot } from "@/ui/close/store-root";

/** À venir reads the browser's store (local-first plan, Task WM1). */
export default function AheadLayout({ children }: { children: ReactNode }) {
  const fallback = (
    <div className={AHEAD_PAGE}>
      <ComingSkeleton />
    </div>
  );
  return (
    <Suspense fallback={fallback}>
      <MonthsStoreRoot fallback={fallback}>{children}</MonthsStoreRoot>
    </Suspense>
  );
}
