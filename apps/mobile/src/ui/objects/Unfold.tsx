// What opens under an object, in place (`home.lines.open`): its height goes
// to the content's on the standard spring, with no overshoot over the lines
// below, and the content fades in. Closed again on the way, it leaves from
// the height it had. Reduced motion: at once.
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";

const HEIGHT = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const FADE = springFor(motion.standard.effectsDefault);
/** The content stays mounted until it is out of sight. */
const OUT_MS = motion.webStandard.spatialDefault.duration;

export function Unfold({
  open,
  onOpened,
  children,
}: {
  open: boolean;
  /**
   * Once per opening by a tap, with the height it opens to (Home's reveal
   * above the dock, D14.4); never for content drawn open.
   */
  onOpened?: (height: number) => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [kept, setKept] = useState(open);
  // Open when it first draws: there is nothing to unfold from.
  const still = useRef(open);
  const tall = useRef(0);
  // Told once per opening: a later relayout while open is not an opening.
  const told = useRef(false);
  const height = useSharedValue(0);
  const opacity = useSharedValue(open ? 1 : 0);
  const goTo = (to: number) => {
    const at = reduced || still.current;
    height.value = at ? to : withSpring(to, HEIGHT);
    opacity.value = at ? 1 : withSpring(to > 0 ? 1 : 0, FADE);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it opens or closes
  useEffect(() => {
    if (open) {
      setKept(true);
      // Closed and open again: the content's height is known.
      if (tall.current > 0) {
        goTo(tall.current);
        if (!still.current && !told.current) {
          told.current = true;
          onOpened?.(tall.current);
        }
      }
      return;
    }
    told.current = false;
    still.current = false;
    if (!kept) return;
    goTo(0);
    const done = () => {
      tall.current = 0;
      setKept(false);
    };
    if (reduced) {
      done();
      return;
    }
    const timer = setTimeout(done, OUT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  const frame = useAnimatedStyle(() => ({
    height: height.value,
    opacity: opacity.value,
  }));
  if (!open && !kept) return null;
  return (
    <Animated.View
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      style={[styles.frame, frame]}
    >
      <View
        style={styles.content}
        onLayout={(e) => {
          const next = e.nativeEvent.layout.height;
          if (!open || next === tall.current) return;
          tall.current = next;
          goTo(next);
          // Opened by a tap (not drawn open): say how tall it goes.
          if (!told.current) {
            told.current = true;
            if (!still.current) onOpened?.(next);
          }
          still.current = false;
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden" },
  content: { position: "absolute", top: 0, left: 0, right: 0 },
});
