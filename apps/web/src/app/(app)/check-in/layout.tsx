import { type ReactNode, Suspense } from "react";
import { CheckInLoading } from "@/ui/checkin/checkin-loading";
import { MonthsStoreRoot } from "@/ui/close/store-root";

/** The check-in reads the browser's store (local-first plan, Task WM1). */
export default function CheckInLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CheckInLoading />}>
      <MonthsStoreRoot fallback={<CheckInLoading />}>
        {children}
      </MonthsStoreRoot>
    </Suspense>
  );
}
