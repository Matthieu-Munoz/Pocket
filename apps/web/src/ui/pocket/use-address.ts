"use client";
// The address of the page on screen, its fragment and its search included:
// Next's own hooks say neither. A page reads it here, and writes it with
// `goTo` when only what it shows of itself changes.
import { useLayoutEffect, useRef, useState } from "react";
import {
  addressParams,
  namesRecords,
  placeKey,
  placeOnScreen,
  SEARCH_STATE,
  searchOfEntry,
} from "./address";

export type Address = {
  /** The query, and the records the fragment names. */
  params: URLSearchParams;
  /** The place on the page the fragment names instead (`virements`), or "". */
  anchor: string;
  /** Activité's search. */
  q: string;
};

const followers = new Set<() => void>();
const tell = () => {
  for (const follow of followers) follow();
};
/** A link opened another page, which hasn't been put at its top yet. */
let arrived = false;

if (typeof window !== "undefined") {
  const { history, location } = window;
  for (const how of ["pushState", "replaceState"] as const) {
    const write = history[how];
    history[how] = (...to: Parameters<History["pushState"]>) => {
      const from = location.pathname;
      write.apply(history, to);
      if (location.pathname !== from) arrived = true;
      // The router writes as React commits, when no state may be set.
      queueMicrotask(tell);
    };
  }
  window.addEventListener("popstate", () => {
    arrived = false;
    tell();
  });
}

/**
 * Another address of the page on screen, without asking the server for
 * anything. In a transition, the page reads it in the same one.
 */
export function goTo(
  href: string,
  { replace = false, q = "" }: { replace?: boolean; q?: string } = {},
): void {
  const state = q ? { [SEARCH_STATE]: q } : null;
  window.history[replace ? "replaceState" : "pushState"](state, "", href);
  tell();
}

/**
 * The address of the page at `path`; null until it can be read: on the
 * server, and in the render that brings the page, before the router has
 * written it. It is read before the page is painted. Under another path (Add
 * open over it, the page left and kept hidden) it stays what it was.
 */
export function useAddress(path: string): Address | null {
  const [address, setAddress] = useState<Address | null>(null);
  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    const read = () => {
      const { pathname, search, hash } = window.location;
      if (pathname !== path) return;
      const now = placeKey(placeOnScreen());
      if (now === shown.current) return;
      shown.current = now;
      setAddress({
        params: addressParams(search, hash),
        anchor: namesRecords(hash) ? "" : hash.slice(1),
        q: searchOfEntry(),
      });
    };
    read();
    // The router looks for the element a fragment names, and leaves the page
    // where it is when there is none. Add opens over a page, which stays.
    if (arrived && path !== "/add") {
      arrived = false;
      if (namesRecords(window.location.hash)) window.scrollTo(0, 0);
    }
    followers.add(read);
    return () => void followers.delete(read);
  }, [path]);
  return address;
}
