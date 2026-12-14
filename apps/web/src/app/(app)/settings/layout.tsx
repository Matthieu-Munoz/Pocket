import { type ReactNode, Suspense } from "react";
import { MonthsStoreRoot } from "@/ui/close/store-root";
import { SettingsSkeleton } from "@/ui/settings/settings-screen";

/**
 * Réglages read the browser's store (local-first plan, Task WM1). The
 * fallback, while the session is read and when it has no device yet, is the
 * page with the store's rows as skeletons: Compte Google is there, since
 * signing out and deleting the account need only the connection.
 */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <MonthsStoreRoot fallback={<SettingsSkeleton />}>
        {children}
      </MonthsStoreRoot>
    </Suspense>
  );
}
