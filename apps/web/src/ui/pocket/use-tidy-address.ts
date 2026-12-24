"use client";

import { useEffect, useRef } from "react";
import { useOptionalLatestStore } from "@/lib/latest-store";
import { firstPullDone } from "@/local";
import { goTo } from "./use-address";

/** Longer than a write in another tab takes to be read here. */
const WAIT_MS = 1000;

/**
 * The address names a record this budget hasn't: `tidy` is the page's without
 * it, which takes its place in the history. Not while the budget is still on
 * its way to this browser, which may bring it.
 */
export function useTidyAddress(tidy: { href: string; q?: string } | null) {
  const latest = useOptionalLatestStore();
  const to = useRef(tidy);
  to.current = tidy;
  const missing = tidy !== null;
  useEffect(() => {
    if (!missing) return;
    const timer = setInterval(() => {
      if (!to.current || !firstPullDone(latest()?.sync)) return;
      clearInterval(timer);
      goTo(to.current.href, { replace: true, q: to.current.q });
    }, WAIT_MS);
    return () => clearInterval(timer);
  }, [missing, latest]);
}
