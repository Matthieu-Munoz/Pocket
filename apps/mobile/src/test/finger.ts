// Test only: a finger on a recorded `Pressable`, as React Native plays it
// (Libraries/Pressability/Pressability.js, 0.88): press-in after
// `unstable_pressDelay` or at release for a quicker tap, the long press after
// 500 ms, a finger outside `pressRetentionOffset` lets go for good until it is
// back, and the list taking the touch (`takenByList`) ends it. Native decides
// when the list takes it; `scripts/gestures` checks that on the emulator.
type Rect = { top?: number; left?: number; right?: number; bottom?: number };
type Handler = ((e: unknown) => void) | null | undefined;

const LONG_PRESS_MS = 500;
/** The pressable's own box, in dp. */
const BOX = { left: 0, top: 0, right: 300, bottom: 60 };

export function fingerOn(read: () => Record<string, unknown>) {
  const START = { x: 150, y: 30 };
  let at = START;
  let down = false;
  let active = false;
  let inside = true;
  let long = false;
  let pressIn: ReturnType<typeof setTimeout> | undefined;
  let longPress: ReturnType<typeof setTimeout> | undefined;
  const call = (name: string, touching = true) => {
    const touch = { pageX: at.x, pageY: at.y };
    (read()[name] as Handler)?.({
      nativeEvent: {
        ...touch,
        touches: touching ? [touch] : [],
        changedTouches: [touch],
      },
    });
  };
  const activate = () => {
    if (!down || active || !inside) return;
    active = true;
    call("onPressIn");
  };
  const deactivate = () => {
    if (active) call("onPressOut");
    active = false;
  };
  const end = () => {
    clearTimeout(pressIn);
    clearTimeout(longPress);
    down = false;
  };
  return {
    down() {
      at = START;
      down = true;
      inside = true;
      long = false;
      const delay = (read().unstable_pressDelay as number | undefined) ?? 0;
      if (delay > 0) pressIn = setTimeout(activate, delay);
      else activate();
      longPress = setTimeout(() => {
        if (!active || !inside) return;
        long = true;
        call("onLongPress");
      }, LONG_PRESS_MS);
      call("onTouchStart");
    },
    /** The finger goes to `dx`, `dy` from where it came down. */
    move(dx: number, dy: number) {
      at = { x: START.x + dx, y: START.y + dy };
      call("onTouchMove");
      call("onPressMove");
      const r = (read().pressRetentionOffset ?? {}) as Rect;
      inside =
        at.x > BOX.left - (r.left ?? 20) &&
        at.x < BOX.right + (r.right ?? 20) &&
        at.y > BOX.top - (r.top ?? 20) &&
        at.y < BOX.bottom + (r.bottom ?? 30);
      if (inside) return;
      clearTimeout(longPress);
      deactivate();
    },
    up() {
      const pressed = inside && !(long && read().onLongPress);
      if (inside) activate();
      deactivate();
      end();
      if (pressed) call("onPress", false);
      call("onTouchEnd", false);
    },
    takenByList() {
      deactivate();
      end();
      call("onTouchCancel", false);
    },
  };
}
