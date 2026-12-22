"use client";
import { type ReactNode, useLayoutEffect, useRef } from "react";
// The app's screens arrive once per navigation (06-motion § Screen
// arrival, WS-P2): the page's rows rise `offset-arrive` and fade in,
// `stagger-list` apart (`.pocket-arrive`; reduced motion, the fade alone) on a forward
// navigation, a tab change and the first load once the store shows the
// budget. Never on back, nor when a sync or a write renders the same
// screen again: the element stays, only its class is played again. The
// screen is the layout's page (its `children` segments), not the URL: Add
// opened over a page (`@modal/(.)add`, Activité's Modifier too) makes the
// URL `/add` while the page stays under its dialog, and opening a dialog is
// not a navigation.
import { useSelectedLayoutSegments } from "@/lib/route";
import { useOptionalStoreSelect } from "@/local";
import { useFirstPullDone } from "@/ui/plan/local-data";
import {
  ArrivalTracker,
  arrivalStale,
  cameBack,
  replayArrival,
} from "./screen-arrival-logic";

/**
 * How long after a navigation a page swapping its skeleton for its content
 * still arrives: the content's rows play the arrival in the skeleton's place.
 */
const SWAP_WINDOW_MS = 2000;

export function ScreenArrival({ children }: { children: ReactNode }) {
  const page = `/${useSelectedLayoutSegments().join("/")}`;
  const ready = useOptionalStoreSelect((s) => s?.phase === "ready");
  const pulled = useFirstPullDone();
  const ref = useRef<HTMLDivElement>(null);
  const tracker = useRef<ArrivalTracker | null>(null);
  tracker.current ??= new ArrivalTracker();

  // Budget screens wait for the first pull. The recovery grid comes from
  // this device and swaps its own skeleton. Waiting for a budget pull here
  // would hide and reanimate the already readable words and hint.
  const screen = page === "/phrase" || (ready && pulled) ? page : null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!(tracker.current?.next(screen, cameBack()) && el)) return;
    replayArrival(el);
    // The rows arrive one after another (stagger-list): a page that streams
    // in after this (its Suspense skeleton, then the content) arrives once
    // its rows are there.
    const swaps = new MutationObserver(() => {
      if (arrivalStale(el)) replayArrival(el);
    });
    swaps.observe(el, { childList: true, subtree: true });
    const done = setTimeout(() => swaps.disconnect(), SWAP_WINDOW_MS);
    return () => {
      swaps.disconnect();
      clearTimeout(done);
    };
  }, [screen]);

  return (
    <div ref={ref} data-arrival="">
      {children}
    </div>
  );
}
