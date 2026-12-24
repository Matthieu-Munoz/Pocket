// A pairing code that came by a link (owner round 4: Lens or any scanner
// opens the code's address), kept between the link (`+native-intent.tsx`)
// and the confirmation (`PendingPairing`): in memory only, never in a route
// or a log, for the code holds the secret that opens the key.
import { PAIRING_PATH, parsePairingQr } from "@pocket/shared";
import { onBudgetRemoved } from "@/data/signed-out";

/** A code is valid 5 minutes: past that it asks nothing. */
export const PENDING_CODE_MS = 5 * 60_000;
/** A launch link this old is Android's own replay: the code's 5 minutes, and room for two clocks that differ. */
const STALE_CODE_MS = 15 * 60_000;

export type PendingCode = {
  /** One at a time: the latest wins. */
  put(text: string): void;
  /** The code, once; null when none waits. */
  take(): string | null;
  /** The code, left waiting. */
  peek(): string | null;
  waiting(): boolean;
  subscribe(listener: () => void): () => void;
};

export function createPendingCode(now: () => number = Date.now): PendingCode {
  let kept: { text: string; at: number } | null = null;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };
  const peek = () => {
    if (!kept) return null;
    const age = now() - kept.at;
    return age >= 0 && age < PENDING_CODE_MS ? kept.text : null;
  };
  return {
    put(text) {
      kept = { text, at: now() };
      tell();
    },
    take() {
      const text = peek();
      if (kept) {
        kept = null;
        tell();
      }
      return text;
    },
    peek,
    waiting: () => peek() !== null,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const pendingCode = createPendingCode();
// A code waits for the budget it was read with, no other.
onBudgetRemoved(() => void pendingCode.take());

const PAGE = PAIRING_PATH.slice(1);
const LINK = new RegExp(
  `^(pocket:pair:|pocket://${PAGE}/?(?=[?#]|$)|https?://[^/?#]+/${PAGE}/?(?=[?#]|$))`,
  "i",
);

/** A link to the code's page or an old-style code, whole or broken (`approval.ts` says which). */
export function isPairingLink(url: string): boolean {
  return LINK.test(url);
}

/** A whole code whose pairing was opened over 15 minutes ago (its id is a uuidv7). */
export function isStaleCode(text: string, now: number = Date.now()): boolean {
  try {
    const hex = parsePairingQr(text).pairingId.replace(/-/g, "").slice(0, 12);
    return now - Number.parseInt(hex, 16) > STALE_CODE_MS;
  } catch {
    return false;
  }
}
