// Every pressable of the app (owner round 4 § 2; 06-motion-haptics § Touch
// reactions): React Native's, which knows when a scroll began on it. In a
// scroll container (`ScrollPress`: the screen's, a sheet's) the press, its
// ripple and its haptic start 100 ms after the finger comes down, or at
// release for a quicker tap, as Android's own lists do; a finger that moves
// more than 8 dp lets go for good, so nothing presses, opens or long-presses.
// The list taking the touch, or a touch that stops a moving list, ends it
// natively before those 100 ms. Anywhere else (the keypad, the dock, a footer
// button) it is React Native's `Pressable`, unchanged: the press is immediate.
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useState,
} from "react";
import {
  type GestureResponderEvent,
  type PressableProps,
  Pressable as RNPressable,
} from "react-native";

/** How long a finger rests before a press shows (Android's tap timeout). */
const PRESS_DELAY_MS = 100;
/** Android's touch slop (dp): past it, the finger scrolls. */
const MOVE_SLOP = 8;
const InScroll = createContext(false);

/**
 * Around a scroll container: the pressables in it wait to see whether a
 * scroll begins. `on={false}` around a drawer, which its opener's list may
 * hold: its footer doesn't scroll.
 */
export function ScrollPress({
  on = true,
  children,
}: {
  on?: boolean;
  children: ReactNode;
}) {
  return <InScroll.Provider value={on}>{children}</InScroll.Provider>;
}

/** One pressable's touch: where it began, and whether it moved since. */
function touchGuard() {
  let from: { x: number; y: number } | null = null;
  let moved = false;
  const over = () => {
    from = null;
    moved = false;
  };
  return (props: PressableProps): PressableProps => {
    const room = props.pressRetentionOffset;
    // A finger that moved is outside the press for good: React Native reads
    // this at each move, right after `onPressMove`, and lets go of the press,
    // the ripple and the long press by itself.
    // Until then, undefined leaves React Native's own room around the press.
    const side = (name: "top" | "left" | "right" | "bottom") => {
      if (moved) return Number.NEGATIVE_INFINITY;
      return typeof room === "number" ? room : room?.[name];
    };
    const unlessMoved =
      (act: PressableProps["onPress"]) => (e: GestureResponderEvent) => {
        if (!moved) act?.(e);
      };
    return {
      unstable_pressDelay: PRESS_DELAY_MS,
      pressRetentionOffset: {
        get top() {
          return side("top");
        },
        get left() {
          return side("left");
        },
        get right() {
          return side("right");
        },
        get bottom() {
          return side("bottom");
        },
      },
      onTouchStart: (e) => {
        // A second finger isn't a new touch.
        if (e.nativeEvent.touches.length <= 1) {
          from = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          moved = false;
        }
        props.onTouchStart?.(e);
      },
      onPressMove: (e) => {
        const { pageX, pageY } = e.nativeEvent;
        if (from && Math.hypot(pageX - from.x, pageY - from.y) > MOVE_SLOP)
          moved = true;
        props.onPressMove?.(e);
      },
      // The touch is over: TalkBack's and a key's press come with none.
      onTouchEnd: (e) => {
        over();
        props.onTouchEnd?.(e);
      },
      onTouchCancel: (e) => {
        over();
        props.onTouchCancel?.(e);
      },
      // Before React Native has measured the press it can't let go of it.
      onPressIn: props.onPressIn ? unlessMoved(props.onPressIn) : undefined,
      onPress: props.onPress ? unlessMoved(props.onPress) : undefined,
      onLongPress: props.onLongPress
        ? unlessMoved(props.onLongPress)
        : undefined,
    };
  };
}

export function Pressable(props: ComponentProps<typeof RNPressable>) {
  const scrolls = useContext(InScroll);
  const [guard] = useState(touchGuard);
  return <RNPressable {...props} {...(scrolls ? guard(props) : null)} />;
}
