import { type ReactNode, Suspense } from "react";
import { CloseLoading } from "@/ui/close/close-loading";
import { MonthsStoreRoot } from "@/ui/close/store-root";

/** The close reads the browser's store (local-first plan, Task WM1). */
export default function CloseLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CloseLoading />}>
      <MonthsStoreRoot fallback={<CloseLoading />}>{children}</MonthsStoreRoot>
    </Suspense>
  );
}
