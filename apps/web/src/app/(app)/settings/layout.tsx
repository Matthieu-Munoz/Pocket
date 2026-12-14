import { type ReactNode, Suspense } from "react";
import { MonthsStoreRoot } from "@/ui/close/store-root";
import { SettingsSkeleton } from "@/ui/settings/settings-screen";

/** Réglages read the browser's store (local-first plan, Task WM1). */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <MonthsStoreRoot fallback={<SettingsSkeleton />}>
        {children}
      </MonthsStoreRoot>
    </Suspense>
  );
}
