// Screen arrival (06-motion § Screen arrival): when a screen arrives, and
// how its `.pocket-arrive` animation is played again on the same element.

/**
 * Tells, for each screen the app shows, whether it arrives: once per
 * navigation forward or to a tab, and on first load once the store can show
 * it (`null` until then, so a skeleton never arrives); never on back, nor
 * when the same screen renders again (a sync, a data change, a query).
 */
export class ArrivalTracker {
  private shown: string | null = null;
  private backPending = false;

  /** The browser went back or forward in its history (`popstate`). */
  back(): void {
    this.backPending = true;
  }

  /** The screen now shown (its path), or null while the store opens. */
  next(screen: string | null): boolean {
    if (screen === null || screen === this.shown) return false;
    this.shown = screen;
    const back = this.backPending;
    this.backPending = false;
    return !back;
  }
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
