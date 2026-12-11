// Stubs for lane keys-ux (local-first, wave LC): other lanes render these
// before keys-ux fills them. Each renders nothing until then.
import type { ReactNode } from "react";

/** Home's first banner until the recovery phrase is checked. */
export function PhraseBanner(): ReactNode {
  return null;
}

/** The camera view that reads a pairing QR code. */
export function PairingScanner(_props: {
  onCode: (code: string) => void;
}): ReactNode {
  return null;
}

/** Réglages › Appareils. */
export function DevicesSection(): ReactNode {
  return null;
}

/** Réglages › Synchronisation (its status part; the switch is local-only's). */
export function SyncSection(): ReactNode {
  return null;
}
