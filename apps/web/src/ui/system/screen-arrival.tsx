"use client";
// The app's screens arrive once per navigation (06-motion § Screen
// arrival, WS-P2): the page rises `offset-arrive` and fades in
// (`.pocket-arrive`; reduced motion, the fade alone) on a forward
// navigation, a tab change and the first load once the store shows the
// budget. Never on back, nor when a sync or a write renders the same
// screen again: the element stays, only its class is played again.
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useOptionalStoreSelect } from "@/local";
import { useFirstPullDone } from "@/ui/plan/local-data";
import { ArrivalTracker, replayArrival } from "./screen-arrival-logic";

export function ScreenArrival({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ready = useOptionalStoreSelect((s) => s?.phase === "ready");
  const pulled = useFirstPullDone();
  const ref = useRef<HTMLDivElement>(null);
  const tracker = useRef<ArrivalTracker | null>(null);
  tracker.current ??= new ArrivalTracker();

  useEffect(() => {
    const onBack = () => tracker.current?.back();
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  // Before the store shows the budget the page is its skeleton: no arrival.
  const screen = ready && pulled ? pathname : null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (tracker.current?.next(screen) && el) replayArrival(el);
  }, [screen]);

  return (
    <div ref={ref} data-arrival="">
      {children}
    </div>
  );
}
