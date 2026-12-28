"use client";
import type { DiscoveryScreen, IsoDate } from "@pocket/shared";
import { lazy, Suspense } from "react";
import { useOptionalStoreSelect } from "@/local/react";
import { isNew } from "./is-new";

export type DiscoveryMouthProps = {
  screen: DiscoveryScreen;
  today: IsoDate;
  /** Activité: how many lines have spending in the month shown. */
  colours?: number;
  /** What the slip's button opens, for one that isn't _Compris_. */
  onOpen?: () => void;
};

// Offline before it was ever fetched: no slip this time.
const Mouth = lazy(() =>
  import("./mouth").catch(() => ({ default: () => null })),
);

/**
 * The place of a screen's discovery slip in its pocket's mouth. Its code is
 * fetched after the first paint, and only by a Pocket in its first days.
 */
export function DiscoveryMouth(props: DiscoveryMouthProps) {
  const open = useOptionalStoreSelect((s) =>
    isNew(s?.state ?? null, props.today),
  );
  return open ? (
    <Suspense>
      <Mouth {...props} />
    </Suspense>
  ) : null;
}
