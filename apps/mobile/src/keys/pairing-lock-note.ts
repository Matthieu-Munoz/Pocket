// What the lock screen says while a pairing code waits behind it (pairing.md):
// its own file, so the lock doesn't load the pairing's dialogs.
import { KEYS_COPY as C } from "@pocket/shared";
import { useSyncExternalStore } from "react";
import { pendingCode } from "./pending-code";

/** The lock screen's line while a code waits behind it, or null. */
export function usePairingLockNote(): string | null {
  const waiting = useSyncExternalStore(
    pendingCode.subscribe,
    pendingCode.waiting,
    pendingCode.waiting,
  );
  return waiting ? C.codeLocked : null;
}
