// A press counts where the finger came down (AN-09). A scroll page's
// pressables let go of a finger that moves (`system/Pressable`), but a busy
// phone can deliver those moves only with the release: a slip swiped across
// then opened its sheet. So the lift is compared with where it began. A
// press with no finger (TalkBack's, a key's) has no place, and always counts.
import { space } from "@pocket/tokens";
import { useRef } from "react";
import type { GestureResponderEvent } from "react-native";

/** Android's touch slop (dp), as `system/Pressable`. */
const SLOP = space[2];

/** Spread on a pressable instead of its `onPress`. */
export function useStillPress(act: (() => void) | undefined) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: ({ nativeEvent }: GestureResponderEvent) => {
      // A second finger isn't a new touch.
      if (nativeEvent.touches.length <= 1)
        from.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
    },
    onPress: (e?: GestureResponderEvent) => {
      const to = e?.nativeEvent;
      const start = from.current;
      from.current = null;
      if (
        start &&
        typeof to?.pageX === "number" &&
        Math.hypot(to.pageX - start.x, to.pageY - start.y) > SLOP
      )
        return;
      act?.();
    },
  };
}
