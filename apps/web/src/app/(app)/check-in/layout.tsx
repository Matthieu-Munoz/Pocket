import type { ReactNode } from "react";
import { MonthsStore } from "@/ui/close/months-store";

/**
 * The check-in reads the browser's store (local-first plan, Task WM1): today and
 * the automatic entries (`MonthsStore`), over the app's one store. The page
 * shows its own loading state until the store has pulled once.
 */
export default function CheckInLayout({ children }: { children: ReactNode }) {
  return <MonthsStore>{children}</MonthsStore>;
}
