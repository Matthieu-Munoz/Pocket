import {
  type DiscoveryInput,
  type DiscoveryKey,
  type DiscoverySlip,
  discoveryFacts,
  discoveryOpen,
  discoveryShown,
  discoverySlip,
  type IsoDate,
  type LocalState,
  type SlipView,
  stackDiscovery,
} from "@pocket/shared";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo } from "react";
import { deviceToday } from "@/data/today";
import { useTodayBundle } from "../home/store-data";
import { changeDiscovery, useDiscovery } from "./device-record";

/** What the budget knows, for a Pocket in its first days; null for any other. */
const factsOf = (state: LocalState, today: IsoDate) =>
  discoveryOpen(state.all("settings")[0]?.setupDoneAt ?? null, today)
    ? discoveryFacts(state)
    : null;

const NONE: readonly SlipView[] = [];

/**
 * The discovery slip a screen shows now, or null; drawn with its name on the
 * screen someone looks at, it is kept as shown.
 */
export function useDiscoverySlip({
  screen,
  colours,
  waiting = NONE,
  off = false,
  unable,
}: Pick<DiscoveryInput, "screen" | "colours"> & {
  /** What waits in the same stack, before it. */
  waiting?: readonly SlipView[];
  /** What it teaches can't be done here now (another month…). */
  off?: boolean;
  /** One whose gesture has nothing to be made on here. */
  unable?: DiscoveryKey | null;
}): DiscoverySlip | null {
  const today = deviceToday();
  const record = useDiscovery();
  const facts = useTodayBundle(factsOf);
  const focused = useIsFocused();
  const next = useMemo(
    () =>
      facts && !off
        ? discoverySlip({ screen, record, facts, today, colours })
        : null,
    [facts, off, screen, record, today, colours],
  );
  const slip = next?.action.slip === unable ? null : next;
  const named =
    focused && slip && stackDiscovery(waiting, slip).named
      ? slip.action.slip
      : null;
  useEffect(() => {
    if (named) changeDiscovery((r) => discoveryShown(r, named, today));
  }, [named, today]);
  return slip;
}
