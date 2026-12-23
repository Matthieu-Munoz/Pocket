// A finger on Add (navigation.add.second-action; pocket-objects § Add's
// shortcuts): a tap adds, 380 ms still offers the shortcuts, sliding onto one
// and lifting chooses it, sliding away and lifting puts them back. A finger
// that moves first, or a second one, isn't a hold. Pure: it says what
// happened, `AddButtonSecond` does it.

/** How long the finger holds. */
export const HOLD_MS = 380;
/** Android's touch slop (dp): past it the finger isn't still. */
const SLOP = 8;
/** Around a pill, a finger is on it. */
const REACH = 8;

export type Point = { x: number; y: number };
export type Frame = { x: number; y: number; width: number; height: number };

export function within(p: Point, f: Frame | null): boolean {
  return (
    f !== null &&
    p.x >= f.x - REACH &&
    p.x <= f.x + f.width + REACH &&
    p.y >= f.y - REACH &&
    p.y <= f.y + f.height + REACH
  );
}

/**
 * The pill under the finger. The pills stand closer than twice the reach, so
 * two can claim a point between them: the nearer middle wins.
 */
export function pillAt(
  p: Point,
  frames: readonly (Frame | null)[],
): number | null {
  let best: number | null = null;
  let least = Number.POSITIVE_INFINITY;
  frames.forEach((f, i) => {
    if (f === null || !within(p, f)) return;
    const far = Math.abs(p.y - (f.y + f.height / 2));
    if (far < least) {
      best = i;
      least = far;
    }
  });
  return best;
}

export type HoldEvents = {
  show: () => void;
  hide: () => void;
  /** The pill the finger came onto; null once it left them. */
  hot: (index: number | null) => void;
  choose: (index: number) => void;
  /** Where the pills are, once they show. */
  frames: () => readonly (Frame | null)[];
};

export function holdOnAdd(on: HoldEvents) {
  let from: Point = { x: 0, y: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  let hot: number | null = null;
  let slid = false;
  const heat = (next: number | null) => {
    if (next === hot) return;
    hot = next;
    on.hot(next);
  };
  const stop = () => {
    clearTimeout(timer);
    if (held) on.hide();
    heat(null);
  };
  return {
    /** Whether this touch was a hold: its release isn't a tap. */
    held: () => held,
    start(at: Point, fingers: number) {
      stop();
      held = false;
      slid = false;
      if (fingers > 1) return;
      from = at;
      timer = setTimeout(() => {
        held = true;
        on.show();
      }, HOLD_MS);
    },
    move(at: Point, fingers: number) {
      if (fingers > 1) return stop();
      const far = Math.hypot(at.x - from.x, at.y - from.y) > SLOP;
      if (!held) {
        if (far) clearTimeout(timer);
        return;
      }
      slid ||= far;
      heat(pillAt(at, on.frames()));
    },
    end() {
      clearTimeout(timer);
      if (held) {
        if (hot !== null) on.choose(hot);
        // Lifted where it held: the pills wait for a tap.
        else if (slid) on.hide();
      }
      heat(null);
      // The press of this same touch, if any, comes before this.
      setTimeout(() => {
        held = false;
      });
    },
    cancel() {
      stop();
      held = false;
    },
  };
}
