"use client";
import type { DiscoveryKey, DiscoverySlip, SlipView } from "@pocket/shared";
import {
  type RefObject,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useOptionalStoreSelect } from "@/local/react";
import { useLoadedState } from "@/ui/plan/local-data";
import { readText, subscribeDiscovery } from "./device-store";
import { isNew } from "./is-new";
import type { SlipAt } from "./kit";

type Kit = typeof import("./kit");

const nothing = () => null;
const NONE: readonly SlipView[] = [];

type Where = SlipAt & {
  /** What waits in the same stack, before it. */
  waiting?: readonly SlipView[];
  /** Another month, or a screen with no place for one. */
  off?: boolean;
  /** One whose gesture has nothing to be made on here. */
  unable?: DiscoveryKey | null;
  /** What holds it: hidden behind another pane, nobody has seen it. */
  within?: RefObject<HTMLElement | null>;
};

/**
 * The discovery slip a screen shows now, or null; drawn with its name, it is
 * kept as shown. The same object until the budget or this browser's record
 * changes, as a stack of slips asks (`stillDone`).
 */
export function useSlipOf(
  kit: Kit | null,
  {
    screen,
    today,
    mouse,
    colours,
    busy,
    waiting = NONE,
    off = false,
    unable,
    within,
  }: Where,
): DiscoverySlip | null {
  const state = useLoadedState();
  const version = useOptionalStoreSelect((s) => s?.version ?? 0);
  const record = useSyncExternalStore(subscribeDiscovery, readText, nothing);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` and `record` stand for what the kit reads
  const next = useMemo(
    () =>
      kit && state && !off
        ? kit.slipOf(state, { screen, today, mouse, colours, busy })
        : null,
    [kit, state, version, record, screen, today, mouse, colours, busy, off],
  );
  const slip = next?.action.slip === unable ? null : next;
  // After each drawing: a pane that hid it may just have gone.
  useEffect(() => {
    if (!kit || !slip || !kit.isNamed(waiting, slip)) return;
    if (within && !within.current?.getClientRects().length) return;
    kit.keepShown(slip.action.slip, today);
  });
  return slip;
}

const load = () => import("./kit");

/** `useSlipOf` for a screen with a stack of its own: the kit comes after its first paint. */
export function useDiscoverySlip(where: Where) {
  const state = useLoadedState();
  const [kit, setKit] = useState<Kit | null>(null);
  const wanted = !kit && isNew(state, where.today);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    load().then(
      (is) => {
        if (live) setKit(is);
      },
      // No slip this time.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [wanted]);
  return { slip: useSlipOf(kit, where), putAway: kit?.putAway };
}
