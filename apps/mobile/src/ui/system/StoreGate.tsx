// The one gate between a screen and the local store (patterns § Loading;
// audit RC21, RA-02, AS-13). While the store opens: blank for 300 ms, then
// the screen's skeleton. If it can't open: the one failure sentence, which is
// not about the server (the store is on the phone), and _Réessayer_, which
// opens it again. Then the screen, from the data, the skeleton fading out
// under it (`Handover`) if it had shown. Every screen root that reads the
// store goes through it, so none waits on a skeleton for ever.
//
// Keep one gate mounted from the wait to the data, inside the screen's
// `Arrival`: a screen that returns another tree once it has its data takes
// the skeleton away in one frame.
//
//   <Screen …>
//     <Arrival ready={data !== null}>
//       <StoreGate data={data} failed={failed} skeleton={<AheadSkeleton />}>
//         {(d) => rows(d).map((row, i) => <Arrive key={row.id} index={i}>…)}
//       </StoreGate>
//     </Arrival>
//   </Screen>
import { FAILURE_COPY } from "@pocket/shared";
import { type ReactNode, useEffect, useState } from "react";
import type { LocalPhase } from "@/data/local-store";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "./Button";
import { Handover } from "./Handover";

/** Blank this long before a skeleton (patterns § Loading). */
export const SKELETON_AFTER_MS = 300;

/** Whether the store failed to open. */
export function storePhase(phase: LocalPhase): boolean {
  return phase.phase === "failed";
}

/**
 * Opens the store again after it failed. Loaded on the tap: a screen that
 * only shows the gate doesn't load the store's native modules for it.
 */
export async function retryStore(): Promise<void> {
  const { localController } = await import("@/data/local-store/device");
  await localController().open();
}

/** Blank under 300 ms, then `children` (a skeleton). */
export function Delayed({ children }: { children: ReactNode }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SKELETON_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return late ? children : null;
}

/** The store couldn't open: the sentence and _Réessayer_. */
export function StoreFailed() {
  return (
    <EmptyState
      icon="error"
      title={FAILURE_COPY.sentence}
      action={
        <Button
          variant="text"
          label={FAILURE_COPY.retry}
          onPress={() => void retryStore().catch(() => {})}
        />
      }
    />
  );
}

export function StoreGate<T>({
  data,
  failed,
  skeleton = null,
  gap,
  children,
}: {
  /** Null (or undefined) while the store opens. */
  data: T | null | undefined;
  /** The store failed to open (`storePhase`, `useTodayStore`). */
  failed: boolean;
  /** What shows after 300 ms of waiting; none: blank. */
  skeleton?: ReactNode;
  /** The parent's `gap`, if it has one: the leaving skeleton takes none. */
  gap?: number;
  children: (data: T) => ReactNode;
}) {
  const here = data !== null && data !== undefined;
  return (
    <Handover
      waiting={!here && !failed}
      after={SKELETON_AFTER_MS}
      gap={gap}
      skeleton={skeleton}
    >
      {here ? children(data) : failed ? <StoreFailed /> : null}
    </Handover>
  );
}
