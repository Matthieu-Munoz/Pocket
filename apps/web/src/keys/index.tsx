"use client";
// Lane keys-ux (local-first, wave LC): the 12 words, pairing and unlocking,
// _Appareils_ and the status part of _Synchronisation_. Screens render these;
// the (app) layout renders `KeyRoot` (`@/keys/root`, server) around them.
import type { ReactNode } from "react";

export { DevicesSection } from "./devices-section";
export { KeyGate, useKeysDevice } from "./gate";
export { KitPage, PhraseBanner, PhraseScreen, VerifyScreen } from "./phrase";
export { SyncSection } from "./sync-section";

/**
 * The web never scans (pairing.md: a browser shows its code, a phone reads
 * it); kept for the stub's callers.
 */
export function PairingScanner(_props: {
  onCode: (code: string) => void;
}): ReactNode {
  return null;
}
