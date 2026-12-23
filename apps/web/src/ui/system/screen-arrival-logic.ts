// Screen arrival (06-motion § Screen arrival): when a screen arrives, and
// how its `.pocket-arrive` animation is played again on the same element.

import { preference, reducedMotion, settled, webSpring } from "./web-motion";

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
  /** False for an element with no box (`display: none`, a hidden route). */
  checkVisibility?: () => boolean;
  readonly isConnected?: boolean;
  closest?: (selector: string) => unknown;
  querySelector?: (selector: string) => unknown;
  /** Elements, each an HTML or SVG element in the page (a `style`). */
  readonly children: ArrayLike<unknown>;
};

const ARRIVE = "pocket-arrive";
type Play = {
  play: number;
  /** The rows playing, which carry the class. */
  rows: Animated[];
  /** What a skeleton was shown with: the page waits, these stay still. */
  still: Animated[] | null;
  /** How many of them come before the skeleton (the page's header). */
  lead: number;
};
const plays = new WeakMap<Animated, Play>();

const SKELETON = "[data-skeleton]";

/** Whether an element draws no box of its own (`display: contents`). */
export type IsContents = (el: Animated) => boolean;

const cssContents: IsContents = (el) =>
  typeof getComputedStyle === "function" &&
  getComputedStyle(el as unknown as Element).display === "contents";

/**
 * An element's children that are drawn, a `display: contents` wrapper's
 * own children in its place (a route kept hidden draws nothing).
 */
function shown(el: Animated, isContents: IsContents): Animated[] {
  return (Array.from(el.children) as Animated[]).flatMap((child) =>
    isContents(child)
      ? shown(child, isContents)
      : (child.checkVisibility?.() ?? true)
        ? [child]
        : [],
  );
}

/**
 * The screen's rows, top to bottom: the drawn children of the first element
 * under `el` that has more than one (the page's wrappers passed through); a
 * screen of one block is that block.
 */
export function arrivalRows(
  el: Animated,
  isContents: IsContents = cssContents,
): Animated[] {
  let rows = shown(el, isContents);
  while (rows.length === 1) rows = shown(rows[0] as Animated, isContents);
  return rows.length > 1 ? rows : [el];
}

const inSkeleton = (row: Animated) => Boolean(row.closest?.(SKELETON));

/**
 * The page waits with its skeleton: nothing plays (WR5), and the rows shown
 * beside it, its header, are remembered. False when it shows its content.
 */
export function holdArrival(
  el: Animated,
  isContents: IsContents = cssContents,
): boolean {
  const rows = arrivalRows(el, isContents);
  const lead = rows.findIndex(inSkeleton);
  if (lead < 0) return false;
  const before = plays.get(el);
  for (const row of before?.rows ?? []) clear(row);
  plays.set(el, {
    play: (before?.play ?? 0) + 1,
    rows: [],
    still: rows.filter((row) => !inSkeleton(row)),
    lead,
  });
  return true;
}

const clear = (row: Animated) => {
  row.classList.remove(ARRIVE);
  row.style.removeProperty("--i");
};

/**
 * Plays `.pocket-arrive` on the screen's rows from their start, each with
 * its index as `--i` (06-motion § Screen arrival: `stagger-list` apart,
 * capped at `stagger-cap`, in CSS), then takes the class and `--i` off once
 * they end: nothing stays filled (a kept `translate` would make a row the
 * containing block of its fixed parts), and a newer arrival keeps its own.
 *
 * A skeleton never arrives: false, and the page waits (`holdArrival`).
 * `swapped`: the content takes its skeleton's place, so what was already
 * there, the header, stays still. A row still holding a skeleton of its own
 * stays still too.
 */
export function replayArrival(
  el: Animated,
  isContents: IsContents = cssContents,
  swapped = false,
): boolean {
  if (holdArrival(el, isContents)) return false;
  const before = plays.get(el);
  const play = (before?.play ?? 0) + 1;
  const { still = null, lead = 0 } = (swapped && before) || {};
  const rows = arrivalRows(el, isContents).filter(
    (row, i) =>
      i >= lead && !still?.includes(row) && !row.querySelector?.(SKELETON),
  );
  plays.set(el, { play, rows, still: null, lead: 0 });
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
  return true;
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

const slides = new WeakMap<Element, () => void>();

/**
 * The shared axis (06-motion § Transitions between screens): `el`'s new
 * content comes in `offset-shared-axis` from the side it lies on and fades
 * in. `from` 1: the end (a later month, a detail); -1: the start (an earlier
 * month, back to the list); 0: in place, a fade (the wide pane). Reduced
 * motion keeps the fade. Browser back and forward play nothing: `back` is
 * for a change the history knows nothing of. The returned function stops it
 * (on unmount); a newer call replaces it from the opacity it had reached.
 */
export function sharedAxis(
  el: HTMLElement,
  from: 1 | -1 | 0,
  back = cameBack(),
): () => void {
  const opacity = slides.has(el) ? getComputedStyle(el).opacity : 0;
  slides.get(el)?.();
  if (back) return () => {};
  const plays = [
    el.animate([{ opacity }, {}], webSpring("effects-default")),
    ...(from && !reducedMotion()
      ? [
          el.animate(
            [
              { translate: `calc(${from} * var(--offset-shared-axis))` },
              { translate: "0px" },
            ],
            webSpring("spatial-default"),
          ),
        ]
      : []),
  ];
  const media = preference();
  const stop = () => {
    for (const play of plays) play.cancel();
    media.removeEventListener("change", stop);
    if (slides.get(el) === stop) slides.delete(el);
  };
  slides.set(el, stop);
  media.addEventListener("change", stop);
  settled(el).then(() => slides.get(el) === stop && stop());
  return stop;
}
