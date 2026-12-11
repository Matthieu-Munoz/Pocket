// Stubs for lane device-safety (local-first, wave LD): the app lock and the
// backup row. Until that lane lands, the lock lets everything through and the
// row renders nothing.
import type { ReactNode } from "react";

/** Wraps the app; shows the lock screen when the app lock is on and due. */
export function LockGate({ children }: { children: ReactNode }): ReactNode {
  return children;
}

/** Réglages › the backup file row. */
export function BackupRow(): ReactNode {
  return null;
}
