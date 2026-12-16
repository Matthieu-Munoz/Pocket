// When the second action shows behind Add (pocket-objects § Second action):
// a finger's hold, a mouse's hover, arrow up. Pure but for its timers;
// add-button-second.tsx wires it to the events.

/** 06-motion's `holdAdd` timings. */
export const HOLD_MS = 380;
export const HOVER_MS = 140;
export const LEAVE_MS = 260;
/** A finger that moves more than this before the hold is scrolling. */
const SLOP = 8;

type Point = { id: number; x: number; y: number };

export function holdControl({
  show,
  hot,
  choose,
}: {
  /** `touch`: the page behind dims. */
  show: (open: boolean, touch: boolean) => void;
  /** The finger is on the second action. */
  hot: (on: boolean) => void;
  choose: () => void;
}) {
  let open = false;
  let held = false;
  let finger: Point | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const set = (next: boolean, touch = false) => {
    stop();
    if (open === next) return;
    open = next;
    if (!next) hot(false);
    show(next, touch);
  };
  const later = (ms: number, next: boolean) => {
    stop();
    timer = setTimeout(() => set(next), ms);
  };
  return {
    isOpen: () => open,
    /** The finger down is holding: the page must not scroll under it. */
    isHolding: () => held && finger !== null,
    /** A finger comes down on Add. */
    down(point: Point) {
      held = false;
      finger = point;
      stop();
      timer = setTimeout(() => {
        held = true;
        set(true, true);
      }, HOLD_MS);
    },
    /** Another finger, anywhere: no hold. */
    other(id: number) {
      if (finger && finger.id !== id) this.cancel();
    },
    move(point: Point, over: boolean) {
      if (!finger || finger.id !== point.id) return;
      if (held) hot(over);
      else if (Math.hypot(point.x - finger.x, point.y - finger.y) > SLOP)
        this.cancel();
    },
    /** Lifted on the second action, on Add (it stays, to be tapped), or away. */
    up(id: number, where: "second" | "add" | "away") {
      if (!finger || finger.id !== id) return;
      finger = null;
      if (!held) return stop();
      if (where === "add") return;
      set(false);
      if (where === "second") choose();
    },
    /** The browser took the finger (a scroll), or a second one came. */
    cancel() {
      finger = null;
      stop();
      if (held) set(false);
    },
    /** Whether the click on Add only ends the hold that opened the action. */
    endsHold(): boolean {
      const ends = held;
      held = false;
      return ends;
    },
    enter: () => (open ? stop() : later(HOVER_MS, true)),
    leave: () => (open ? later(LEAVE_MS, false) : stop()),
    open: () => set(true),
    close: () => set(false),
  };
}
