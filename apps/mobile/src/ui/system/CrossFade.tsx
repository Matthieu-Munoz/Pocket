// A value that cross-fades in place when it changes (06-motion § Other
// changes), as the web's ui/system/cross-fade: the old one fades out over
// the new one fading in, on `effectsDefault`. The layout takes the new
// value's size at once and nothing moves. After the person's own change
// (own-change) the new one also comes `offset.change` from the side it
// changed from: up when it grew. Reduced motion: the fade alone.
//
//   <CrossFade value={cents} scope={month} align="end">
//     <MoneyText cents={cents} kind="real" />
//   </CrossFade>
//
// Still on arrival, on a redraw, and when `scope` changes (another month has
// other figures, not a change of this one). Changed again meanwhile, each
// value leaves from the opacity it had. The old copy is hidden from TalkBack;
// the new one is a new view, so wrap words and figures, never a control.
// `useValueFade` is for a text being edited: one copy, which dips and
// comes back.
import { motion } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { fadeFor, springFor } from "../motion";
import { ownChangeNow } from "../own-change";
import { changeDirection } from "./cross-fade-logic";
import { useLastShown } from "./last-shown";
import { useReducedMotion } from "./useReducedMotion";

const FADE = fadeFor(motion.expressive.effectsDefault);
const FADE_MS = motion.web.effectsDefault.duration;
const MOVE = springFor(motion.standard.spatialFast);
const DIP = fadeFor(motion.expressive.effectsFast);

type Value = string | number;
type Align = "start" | "end" | "center";
type Shown = {
  id: number;
  value: Value;
  /** Null at rest; else the way it comes in (0: in place). */
  enters: -1 | 0 | 1 | null;
};

export type CrossFadeProps = {
  /** What changes: the amount drawn, or the text. */
  value: Value;
  /** What the value is of (a month, a filter): another one doesn't fade. */
  scope?: Value;
  /** The edge the value is set against. */
  align?: Align;
  /** Never moves, own change or not (the hero card's figures). */
  quiet?: boolean;
  /** Whose change it is, where the screen knows better than `ownChangeNow`. */
  own?: boolean;
  /** Layout in the parent: what the value's own text had (`flexShrink`). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

export function CrossFade({
  value,
  scope,
  align = "start",
  quiet = false,
  own,
  style,
  children,
}: CrossFadeProps) {
  const [{ of, layers }, setShown] = useState<{
    of: Value | undefined;
    layers: readonly Shown[];
  }>(() => ({ of: scope, layers: [{ id: 0, value, enters: null }] }));
  const top = layers.at(-1) as Shown;
  // Decided while rendering: the new value never shows ahead of its fade.
  if (of !== scope) {
    setShown({ of: scope, layers: [{ id: top.id + 1, value, enters: null }] });
  } else if (top.value !== value) {
    const moves = !quiet && (own ?? ownChangeNow());
    const enters = moves ? changeDirection(top.value, value) : 0;
    setShown({ of, layers: [...layers, { id: top.id + 1, value, enters }] });
  }
  return (
    <View style={style}>
      {layers.map((layer) => (
        <Layer
          key={layer.id}
          live={layer.id === top.id}
          enters={layer.enters}
          align={align}
          onGone={() =>
            setShown((s) => ({
              ...s,
              layers: s.layers.filter((l) => l.id !== layer.id),
            }))
          }
        >
          {children}
        </Layer>
      ))}
    </View>
  );
}

function Layer({
  live,
  enters,
  align,
  onGone,
  children,
}: {
  live: boolean;
  enters: Shown["enters"];
  align: Align;
  onGone: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const content = useLastShown(children, live);
  // Out of the flow it keeps its width, so its words don't wrap in a
  // shorter value's.
  const width = useRef<number | undefined>(undefined);
  const opacity = useSharedValue(enters === null ? 1 : 0);
  const y = useSharedValue(
    enters === null || reduced ? 0 : enters * motion.offset.change,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: once in, once out
  useLayoutEffect(() => {
    if (live) {
      if (enters === null) return;
      opacity.value = withSpring(1, FADE);
      if (enters !== 0 && !reduced) y.value = withSpring(0, MOVE);
      return;
    }
    opacity.value = withSpring(0, FADE);
    const timer = setTimeout(onGone, FADE_MS);
    return () => clearTimeout(timer);
  }, [live]);
  const fading = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));
  return (
    <Animated.View
      pointerEvents={live ? "auto" : "none"}
      importantForAccessibility={live ? "auto" : "no-hide-descendants"}
      onLayout={(e) => {
        if (live) width.current = e.nativeEvent.layout.width;
      }}
      style={[live ? null : leavingAt(align, width.current), fading]}
    >
      {content}
    </Animated.View>
  );
}

function leavingAt(align: Align, width: number | undefined): ViewStyle {
  const at: ViewStyle = { ...StyleSheet.flatten(styles.leaving), width };
  if (align === "end") return { ...at, right: 0 };
  if (align === "center" && width !== undefined)
    return { ...at, left: "50%", marginLeft: -width / 2 };
  return { ...at, left: 0 };
}

/**
 * The fade of a text that is being edited (the result strip): it dips to
 * three quarters on `effectsFast` and comes back, from where it is. Only the
 * committed text is in the tree. Undefined: no value yet, nothing plays.
 */
export function useValueFade(value: Value | undefined) {
  const opacity = useSharedValue(1);
  const previous = useRef(value);
  useLayoutEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    opacity.value =
      value === undefined
        ? 1
        : withSequence(withSpring(0.75, DIP), withSpring(1, DIP));
  }, [opacity, value]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

const styles = StyleSheet.create({
  leaving: { position: "absolute", top: 0 },
});
