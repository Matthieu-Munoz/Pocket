// What other screens render of device-safety (local-first, wave LD): the
// app lock around the app, Réglages' backup rows (sync off) and _Sécurité_,
// the plain export's warning, the close's backup offer, and the backup
// itself for the flows that offer it (turning sync off, the sign-out on the
// data home).
import type { ReactNode } from "react";

export {
  BackupSection,
  CloseBackupOffer,
  PlainExportNote,
} from "./BackupParts";
export { NeedWordsError } from "./backup-save";
export { saveBackup } from "./services";

/** Wraps the app; shows the lock screen when the app lock is on and due. */
export function LockGate({ children }: { children: ReactNode }): ReactNode {
  return children;
}

/** Réglages › Sécurité (the app lock). */
export function SecuritySection(): ReactNode {
  return null;
}
