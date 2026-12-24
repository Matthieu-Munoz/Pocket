"use client";
// The address of the page on screen, its fragment and its search included:
// Next's own hooks say neither. A page reads it here, and writes it with
// `goTo` when only what it shows of itself changes.
import { useLayoutEffect, useRef, useState } from "react";
import { addressParams, namesRecords, placeKey } from "./address";
import { hashOfEntry, placeOnScreen, searchOfEntry, writeEntry } from "./entry";

export type Address = {
  /** The query, and the records the fragment names. */
  params: URLSearchParams;
  /** The place on the page the fragment names instead (`virements`), or "". */
  anchor: string;
  /** Activité's search. */
  q: string;
  /** Read as the page came on screen; false for a move within it. */
  arrival: boolean;
};

const followers = new Set<() => void>();
const tell = () => {
  for (const follow of followers) follow();
};
/** Told as the address is written, before React commits the page for it. */
const hearers = new Set<() => void>();
const say = () => {
  for (const hear of hearers) hear();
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
      say();
      // The router writes as React commits, when no state may be set.
      queueMicrotask(tell);
    };
  }
  // Before the router's own listener, after which React may commit.
  window.addEventListener("popstate", say, { capture: true });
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
  // A second press on what is open already adds no step to go back through.
  const same = placeKey(placeOnScreen()) === placeKey({ href, q });
  writeEntry({ href, q }, { replace: replace || same });
  tell();
}

/**
 * The address of the page at `path`; null until it can be read: on the
 * server, and in the render that brings the page, before the router has
 * written it. It is read before the page is painted. Under another path (Add
 * open over it, the page left and kept hidden) it stays what it was.
 * `moved` hears of a move within the page at once, before it renders for it.
 */
export function useAddress(
  path: string,
  moved?: (address: Address) => void,
): Address | null {
  const [address, setAddress] = useState<Address | null>(null);
  const shown = useRef<string | null>(null);
  const told = useRef<string | null>(null);
  const moving = useRef(moved);
  moving.current = moved;
  useLayoutEffect(() => {
    const here = (arrival: boolean): Address | null => {
      const { pathname, search } = window.location;
      const hash = hashOfEntry();
      if (pathname !== path) return null;
      return {
        params: addressParams(search, hash),
        anchor: namesRecords(hash) ? "" : hash.slice(1),
        q: searchOfEntry(),
        arrival,
      };
    };
    const said = () => {
      const next = here(false);
      const now = placeKey(placeOnScreen());
      // The router writes an entry again to note its own state.
      if (!next || now === told.current) return;
      told.current = now;
      moving.current?.(next);
    };
    const read = (arrival = false) => {
      const next = here(arrival);
      const now = placeKey(placeOnScreen());
      if (!next || now === shown.current) return;
      shown.current = now;
      told.current = now;
      setAddress(next);
    };
    read(true);
    // The router looks for the element a fragment names, and leaves the page
    // where it is when there is none. Add opens over a page, which stays.
    if (arrived && path !== "/add") {
      arrived = false;
      if (namesRecords(window.location.hash)) window.scrollTo(0, 0);
    }
    const follow = () => read();
    followers.add(follow);
    hearers.add(said);
    return () => {
      followers.delete(follow);
      hearers.delete(said);
    };
  }, [path]);
  return address;
}
