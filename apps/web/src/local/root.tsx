// The local store's provider with the server's values: POCKET_DEV_KEY
// (outside production) and the pinned today (E2E). A layout renders it
// around the screens that read the store, with the session's Pocket and
// device (web-auth, keys-ux).
import "server-only";
import type { Id } from "@pocket/shared";
import type { ReactNode } from "react";
import { todayOverride } from "@/server/today";
import { pageDevKey } from "./dev-key";
import { LocalStoreProvider } from "./react";

export function LocalStoreRoot({
  pocketId,
  deviceId,
  children,
}: {
  pocketId: Id;
  deviceId: Id | null;
  children: ReactNode;
}) {
  return (
    <LocalStoreProvider
      pocketId={pocketId}
      deviceId={deviceId}
      devKey={pageDevKey()}
      pinnedToday={todayOverride()}
    >
      {children}
    </LocalStoreProvider>
  );
}
