// Screen arrival (06-motion § Screen arrival): when a screen arrives, and
// how its `.pocket-arrive` animation is played again on the same element.

/**
 * Tells, for each screen the app shows, whether it arrives: once per
 * navigation forward or to a tab, and on first load once the store can show
 * it (`null` until then, so a skeleton never arrives); never on back (`back`:
 * the history entry was reached by a traversal), nor when the same screen
 * renders again (a sync, a data change, a query).
 */
export class ArrivalTracker {
  private shown: string | null = null;

  next(screen: string | null, back: boolean): boolean {
    if (screen === null || screen === this.shown) return false;
    this.shown = screen;
    return !back;
  }
}

type Navigation = EventTarget & {
  readonly currentEntry: { readonly key: string } | null;
};

/**
 * Whether the current history entry was reached by back or forward: the
 * Navigation API's `navigate` event names a traversal's destination before
 * the router (or anything else) renders it. Without the API (`win`), a
 * `popstate` marks the URL it lands on as reached by back, until the URL
 * changes again (WF-1).
 */
export function watchTraversals(
  nav: Navigation | undefined,
  win?: EventTarget & { readonly location: { readonly href: string } },
): () => boolean {
  if (!nav && win) {
    let poppedTo: string | null = null;
    win.addEventListener("popstate", () => {
      poppedTo = win.location.href;
    });
    return () => {
      if (poppedTo === null) return false;
      if (poppedTo === win.location.href) return true;
      // A new URL since the back: forward from here on.
      poppedTo = null;
      return false;
    };
  }
  let traversedTo: string | null = null;
  nav?.addEventListener("navigate", (e) => {
    const event = e as Event & {
      navigationType?: string;
      destination?: { key: string };
    };
    if (event.navigationType === "traverse" && event.destination) {
      traversedTo = event.destination.key;
    }
  });
  return () => traversedTo !== null && nav?.currentEntry?.key === traversedTo;
}

type Animated = {
  classList: { add(name: string): void; remove(name: string): void };
  style: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): void;
  };
  readonly offsetWidth: number;
  getAnimations(): readonly { finished: Promise<unknown> }[];
  /** Elements, each an HTML or SVG element in the page (a `style`). */
  readonly children: ArrayLike<unknown>;
};

const ARRIVE = "pocket-arrive";
const plays = new WeakMap<Animated, { play: number; rows: Animated[] }>();

/**
 * The screen's rows, top to bottom: the children of the first element under
 * `el` that has more than one (the page's wrappers passed through); a screen
 * of one block is that block.
 */
export function arrivalRows(el: Animated): Animated[] {
  let at = el;
  while (at.children.length === 1) at = at.children[0] as Animated;
  return at.children.length > 1
    ? (Array.from(at.children) as Animated[])
    : [el];
}

/**
 * Plays `.pocket-arrive` on the screen's rows from their start, each with
 * its index as `--i` (06-motion § Screen arrival: `stagger-list` apart,
 * capped at `stagger-cap`, in CSS), then takes the class and `--i` off once
 * they end: nothing stays filled (a kept `translate` would make a row the
 * containing block of its fixed parts), and a newer arrival keeps its own.
 */
export function replayArrival(el: Animated): void {
  const before = plays.get(el);
  const play = (before?.play ?? 0) + 1;
  const rows = arrivalRows(el);
  plays.set(el, { play, rows });
  const clear = (row: Animated) => {
    row.classList.remove(ARRIVE);
    row.style.removeProperty("--i");
  };
  for (const row of before?.rows ?? []) if (!rows.includes(row)) clear(row);
  rows.forEach((row, i) => {
    row.classList.remove(ARRIVE);
    row.style.setProperty("--i", String(i));
  });
  // Reading layout ends the old animations before the class comes back.
  void el.offsetWidth;
  for (const row of rows) row.classList.add(ARRIVE);
  Promise.all(
    rows.flatMap((row) => row.getAnimations().map((a) => a.finished)),
  ).then(
    () => {
      if (plays.get(el)?.play === play) for (const row of rows) clear(row);
    },
    () => {},
  );
}

/** Watched from the module's first load, before any navigation. */
export const cameBack: () => boolean =
  typeof window === "undefined"
    ? () => false
    : watchTraversals(
        "navigation" in window
          ? (window.navigation as unknown as Navigation)
          : undefined,
        window,
      );
