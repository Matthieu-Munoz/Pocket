import { type ReactNode, Suspense } from "react";
import { MonthsStoreRoot } from "@/ui/close/store-root";
import { ReportsSkeleton } from "@/ui/reports/reports-content";

/** Rapports read the browser's store (local-first plan, Task WM1). */
export default function ReportsLayout({ children }: { children: ReactNode }) {
  const fallback = (
    <div className="mx-auto w-full px-4 pt-20 medium:px-6 expanded:px-8 large:max-w-360">
      <ReportsSkeleton />
    </div>
  );
  return (
    <Suspense fallback={fallback}>
      <MonthsStoreRoot fallback={fallback}>{children}</MonthsStoreRoot>
    </Suspense>
  );
}
