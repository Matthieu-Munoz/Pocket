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
 * the router (or anything else) renders it. Without the API: never.
 */
export function watchTraversals(nav: Navigation | undefined): () => boolean {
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
  readonly offsetWidth: number;
  getAnimations(): readonly { finished: Promise<unknown> }[];
};

const ARRIVE = "pocket-arrive";
const plays = new WeakMap<Animated, number>();

/**
 * Plays `.pocket-arrive` on `el` from its start, then takes the class off
 * once it ends: nothing stays filled (a kept `translate` would make the
 * screen the containing block of its fixed parts), and a newer arrival keeps
 * its own.
 */
export function replayArrival(el: Animated): void {
  const play = (plays.get(el) ?? 0) + 1;
  plays.set(el, play);
  el.classList.remove(ARRIVE);
  // Reading layout ends the old animation before the class comes back.
  void el.offsetWidth;
  el.classList.add(ARRIVE);
  Promise.all(el.getAnimations().map((a) => a.finished)).then(
    () => {
      if (plays.get(el) === play) el.classList.remove(ARRIVE);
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
      );
