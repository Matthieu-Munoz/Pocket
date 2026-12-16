// A finger on Add (navigation.add.second-action; pocket-objects § Second
// action): a tap adds, 380 ms still offers the second action, sliding onto it
// and lifting chooses it, sliding away and lifting puts it back. A finger
// that moves first, or a second one, isn't a hold. Pure: it says what
// happened, `AddButtonSecond` does it.

/** How long the finger holds. */
export const HOLD_MS = 380;
/** Android's touch slop (dp): past it the finger isn't still. */
const SLOP = 8;
/** Around the pill, a finger is on it. */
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

export type HoldEvents = {
  show: () => void;
  hide: () => void;
  /** The finger came onto the pill, or left it. */
  hot: (on: boolean) => void;
  choose: () => void;
  /** Where the pill is, once it shows. */
  frame: () => Frame | null;
};

export function holdOnAdd(on: HoldEvents) {
  let from: Point = { x: 0, y: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  let hot = false;
  let slid = false;
  const heat = (next: boolean) => {
    if (next === hot) return;
    hot = next;
    on.hot(next);
  };
  const stop = () => {
    clearTimeout(timer);
    if (held) on.hide();
    heat(false);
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
      heat(within(at, on.frame()));
    },
    end() {
      clearTimeout(timer);
      if (held) {
        if (hot) on.choose();
        // Lifted where it held: the pill waits for a tap.
        else if (slid) on.hide();
      }
      heat(false);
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
