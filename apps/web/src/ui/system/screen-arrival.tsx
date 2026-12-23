"use client";
import { type ReactNode, useLayoutEffect, useRef } from "react";
// The app's screens arrive once per navigation (06-motion § Screen
// arrival, WS-P2): the page's rows rise `offset-arrive` and fade in,
// `stagger-list` apart (`.pocket-arrive`; reduced motion, the fade alone) on a forward
// navigation, a tab change and the first load once the store shows the
// budget. Never on back, nor when a sync or a write renders the same
// screen again: the element stays, only its class is played again. The
// screen is the page on screen (`usePagePath`), not the URL: Add opened over
// it, Activité's Modifier too, is not a navigation.
import { useOptionalStoreSelect } from "@/local";
import { useFirstPullDone } from "@/ui/plan/local-data";
import {
  ArrivalTracker,
  cameBack,
  holdArrival,
  replayArrival,
} from "./screen-arrival-logic";
import { usePagePath } from "./use-page-path";

/** Comptes and its details are one screen: opening one moves its pane only. */
const screenOf = (page: string) =>
  page.startsWith("/accounts/") ? "/accounts" : page;

export function ScreenArrival({ children }: { children: ReactNode }) {
  const page = usePagePath();
  const ready = useOptionalStoreSelect((s) => s?.phase === "ready");
  const pulled = useFirstPullDone();
  const ref = useRef<HTMLDivElement>(null);
  const tracker = useRef<ArrivalTracker | null>(null);
  tracker.current ??= new ArrivalTracker();
  // Whether the page has shown its skeleton since it opened.
  const waited = useRef(false);

  // Budget screens wait for the first pull. The recovery grid comes from
  // this device and swaps its own skeleton. Waiting for a budget pull here
  // would hide and reanimate the already readable words and hint.
  const screen =
    page === "/phrase" || (ready && pulled) ? screenOf(page) : null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (screen === null) {
      waited.current = holdArrival(el);
      return;
    }
    const swapped = waited.current;
    waited.current = false;
    if (!tracker.current?.next(screen, cameBack())) return;
    if (replayArrival(el, undefined, swapped)) return;
    // A page that streams in shows its skeleton first, and that never
    // arrives: its content does, once, whenever it takes its place.
    const swap = new MutationObserver(() => {
      if (replayArrival(el, undefined, true)) swap.disconnect();
    });
    swap.observe(el, { childList: true, subtree: true });
    return () => swap.disconnect();
  }, [screen]);

  return (
    <div ref={ref} data-arrival="">
      {children}
    </div>
  );
}
