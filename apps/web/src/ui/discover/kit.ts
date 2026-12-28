"use client";
// The discovery slips' own code (onboarding design § One slip, on its own
// screen): which one a screen shows, and what this browser keeps of it.
// Fetched only by a Pocket in its first 30 days (`isNew`).
import {
  type DiscoveryInput,
  type DiscoveryKey,
  type DiscoverySlip,
  discoveryAway,
  discoveryFacts,
  discoveryShown,
  discoverySlip,
  type IsoDate,
  type LocalState,
  type SlipView,
  stackDiscovery,
} from "@pocket/shared";
import { landOwnChange } from "@/ui/pocket/own-change";
import { changeDiscovery, readDiscovery } from "./device-record";

export type SlipAt = Omit<DiscoveryInput, "record" | "facts">;

export const slipOf = (state: LocalState, at: SlipAt): DiscoverySlip | null =>
  discoverySlip({
    ...at,
    record: readDiscovery(),
    facts: discoveryFacts(state),
  });

/** Whether the slip, behind the screen's own, is drawn with its name. */
export const isNamed = (
  waiting: readonly SlipView[],
  slip: DiscoverySlip | null,
): boolean => stackDiscovery(waiting, slip).named;

export const keepShown = (key: DiscoveryKey, today: IsoDate): void =>
  changeDiscovery((r) => discoveryShown(r, key, today));

/** _Compris_ and _Plus tard_, for good on this device; answers its _Annuler_. */
export function putAway(key: DiscoveryKey): () => void {
  landOwnChange();
  changeDiscovery((r) => discoveryAway(r, key));
  return () => {
    landOwnChange();
    changeDiscovery((r) =>
      r.away.includes(key)
        ? { ...r, away: r.away.filter((k) => k !== key) }
        : r,
    );
  };
}
