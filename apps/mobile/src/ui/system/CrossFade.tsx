// A value that cross-fades in place when it changes (06-motion § Other
// changes), as the web's ui/system/cross-fade: the old one fades out over
// the new one fading in, on `effectsDefault`. The layout takes the new
// value's size at once and nothing moves. After the person's own change
// (own-change) the new one also comes `offset.change` from the side it
// changed from: up when it grew, on a highlighter mark that fades once it has
// settled. Reduced motion: the fades alone.
//
//   <CrossFade value={cents} scope={month} align="end">
//     <MoneyText cents={cents} kind="real" />
//   </CrossFade>
//
// Still on arrival, on a redraw, and when `scope` changes (another month has
// other figures, not a change of this one). Changed again meanwhile, each
// value leaves from the opacity it had. The old copy is hidden from TalkBack;
// the new one is a new view, so wrap words and figures, never a control.
// `FadeOnChange` is for words that mostly never change (a control's own):
// a plain view until they do.
// `useValueFade` is for a text being edited: one copy, which dips and
// comes back.
import { motion, space } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { fadeFor, springFor } from "../motion";
import { ownChangeNow } from "../own-change";
import { useTheme } from "../theme";
import { changeDirection } from "./cross-fade-logic";
import { useLastShown } from "./last-shown";
import { useReducedMotion } from "./useReducedMotion";

const FADE = fadeFor(motion.expressive.effectsDefault);
const FADE_MS = motion.web.effectsDefault.duration;
const MARK_OUT = fadeFor(motion.expressive.effectsSlow);
const MOVE = springFor(motion.standard.spatialFast);
const DIP = fadeFor(motion.expressive.effectsFast);

type Value = string | number;
type Align = "start" | "end" | "center";
type Shown = {
  id: number;
  value: Value;
  /** Null at rest; else the way it comes in (0: in place). */
  enters: -1 | 0 | 1 | null;
  /** An amount the person just changed: on the highlighter. */
  marked: boolean;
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
  /** Drawn plain until now (`FadeOnChange`): it leaves as `value` comes in. */
  was?: { value: Value; content: ReactNode; width: number | undefined };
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
  was,
  style,
  children,
}: CrossFadeProps) {
  const [{ of, layers }, setShown] = useState<{
    of: Value | undefined;
    layers: readonly Shown[];
  }>(() => ({
    of: scope,
    layers: was
      ? [
          { id: 0, value: was.value, enters: null, marked: false },
          { id: 1, value, enters: 0, marked: false },
        ]
      : [{ id: 0, value, enters: null, marked: false }],
  }));
  const top = layers.at(-1) as Shown;
  // The value at rest, for when it leaves: its drawing and its width.
  const rests = top.enters === null && top.value === value && of === scope;
  const before = useLastShown(children, rests);
  const width = useRef(was?.width);
  // Decided while rendering: the new value never shows ahead of its fade.
  if (of !== scope) {
    setShown({
      of: scope,
      layers: [{ id: top.id + 1, value, enters: null, marked: false }],
    });
  } else if (top.value !== value) {
    const moves = !quiet && (own ?? ownChangeNow());
    const enters = moves ? changeDirection(top.value, value) : 0;
    setShown({
      of,
      layers: [
        ...layers,
        { id: top.id + 1, value, enters, marked: enters !== 0 },
      ],
    });
  }
  return (
    <View style={style}>
      {layers.map((layer) =>
        // Nothing animated, not even asked for (`StateLayer` says why).
        layer === top && layer.enters === null ? (
          <View
            key={layer.id}
            onLayout={(e) => {
              width.current = e.nativeEvent.layout.width;
            }}
          >
            {children}
          </View>
        ) : (
          <Layer
            key={layer.id}
            live={layer === top}
            enters={layer.enters}
            marked={layer.marked}
            align={align}
            leftAt={layer.enters === null ? width.current : undefined}
            onGone={() =>
              setShown((s) => ({
                ...s,
                layers: s.layers.filter((l) => l.id !== layer.id),
              }))
            }
          >
            {layer.enters !== null
              ? children
              : was && layer.id === 0
                ? was.content
                : before}
          </Layer>
        ),
      )}
    </View>
  );
}

/**
 * Words that cross-fade when they change (`CrossFade`, in place), and are a
 * plain view, with nothing animated, until they first do.
 */
export function FadeOnChange({
  value,
  children,
}: {
  value: Value;
  children: ReactNode;
}) {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  const still = !changed && value === first;
  const before = useLastShown(children, still);
  const width = useRef<number | undefined>(undefined);
  if (!still && !changed) setChanged(true);
  if (still)
    return (
      <View
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
      >
        {children}
      </View>
    );
  return (
    <CrossFade
      quiet
      value={value}
      was={{ value: first, content: before, width: width.current }}
    >
      {children}
    </CrossFade>
  );
}

function Layer({
  live,
  enters,
  marked,
  align,
  leftAt,
  onGone,
  children,
}: {
  live: boolean;
  enters: Shown["enters"];
  marked: boolean;
  align: Align;
  /** The width it had, for one that is leaving as it mounts. */
  leftAt: number | undefined;
  onGone: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const content = useLastShown(children, live);
  // Out of the flow it keeps its width, so its words don't wrap in a
  // shorter value's.
  const width = useRef(leftAt);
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
      style={[
        // The mark is as wide as the value, not as its column.
        marked ? { alignSelf: SIDE[align] } : null,
        live ? null : leavingAt(align, width.current),
        fading,
      ]}
    >
      {marked && live ? <Mark /> : null}
      {content}
    </Animated.View>
  );
}

const SIDE = {
  start: "flex-start",
  end: "flex-end",
  center: "center",
} as const;

/** The highlighter behind an amount as it moves in, then gone. */
function Mark() {
  const { pocket } = useTheme();
  const opacity = useSharedValue(1);
  useLayoutEffect(() => {
    opacity.value = withDelay(
      FADE_MS,
      withSpring(0, MARK_OUT),
      ReduceMotion.Never,
    );
  }, [opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID="amount-mark"
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: pocket.highlight, borderRadius: space.half },
        fading,
      ]}
    />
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
