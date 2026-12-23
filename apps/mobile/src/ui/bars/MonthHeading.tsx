// The month heading (bars spec § Header, Month heading; § Month states):
// a button holding the month's name and, under it, its range with the sync
// segment. Tap opens the month list; a horizontal swipe of 40dp or more
// steps the month (right: previous, left: next) with `SEGMENT_TICK`. It is
// the page's heading for TalkBack, named with `monthSwitcherText`'s spoken
// label (_Décembre, du 5 décembre au 4 janvier, en cours, hors ligne.
// Choisir un mois._). The header sits above the scroll view, so the swipe
// never meets the list's vertical scroll.
//
// The name's state: the highlighter swipe under the current month (a state,
// it doesn't draw in), filled `task_alt` after a closed one, pencil for a
// future one, nothing for a past month not closed. No status dot. Another
// month's name, its range and another sync state cross-fade in place.
import type { MonthSwitcherText } from "@pocket/shared";
import { corner, motion, size, space, type TypeRole } from "@pocket/tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { type RangeSyncView, SYNC_COPY } from "../sync/sync-status";
import { CrossFade } from "../system/CrossFade";
import { Fade } from "../system/Fade";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { Glyph } from "./Glyph";
import { type MonthMark, swipeStep } from "./header";
import { SyncIcon } from "./SyncIcon";

const EASE = springFor(motion.expressive.effectsDefault);

/** The swipe takes over once the finger has moved this far across. */
const CLAIM_DP = space[2];
/** The highlighter: 3dp past the word each side (the spec's numbers). */
const OVERHANG = 3;
const SWIPE_RADIUS = 3;
/** The sync segment's reach under the month's keys: never over them. */
const UNDER_KEYS = {
  top: 0,
  left: space[3],
  right: space[3],
  bottom: space[3],
};

export function MonthHeading({
  text,
  mark,
  nameRole,
  showRange = true,
  sync,
  onSync,
  onPress,
  onStep,
  syncIcon = null,
  nameScale = 1,
  style,
}: {
  text: MonthSwitcherText;
  mark: MonthMark;
  nameRole: Extract<TypeRole, "headlineSmall" | "titleLarge" | "titleMedium">;
  showRange?: boolean;
  sync: RangeSyncView | null;
  /** Opens _Pas encore envoyées_ when the segment offers it. */
  onSync: (() => void) | null;
  onPress: () => void;
  onStep: (step: -1 | 1) => void;
  /**
   * The sync state as an icon after the name, while Accueil's header hides
   * the range; its words are in the heading's spoken label.
   */
  syncIcon?: RangeSyncView | null;
  /** The name's scale, eased (Accueil on scroll: 21 ÷ 24). */
  nameScale?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const step = useRef(onStep);
  step.current = onStep;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) =>
          Math.abs(g.dx) > CLAIM_DP && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          const s = swipeStep(g.dx, g.dy);
          if (s !== 0) step.current(s);
        },
      }),
    [],
  );
  const reduced = useReducedMotion();
  const scale = useSharedValue(nameScale);
  useEffect(() => {
    scale.value = reduced ? nameScale : withSpring(nameScale, EASE);
  }, [nameScale, reduced, scale]);
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const range = showRange ? text.range : null;
  const segment = showRange ? sync : null;
  const shownSync = segment ?? syncIcon;
  return (
    <View {...pan.panHandlers} style={[styles.root, style]}>
      <RingPressable
        ring={{ radius: corner.small }}
        onPress={onPress}
        accessibilityRole="header"
        accessibilityLabel={text.spoken}
        accessibilityActions={
          onSync && shownSync?.opensSheet
            ? [
                { name: "activate" },
                { name: "sync", label: SYNC_COPY.sheetTitle },
              ]
            : [{ name: "activate" }]
        }
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "sync") onSync?.();
          else onPress();
        }}
        style={styles.button}
      >
        <View style={styles.nameRow}>
          <Animated.View style={[styles.scaled, scaleStyle]}>
            <CrossFade
              quiet
              value={`${text.title} ${mark}`}
              style={styles.shrink}
            >
              <MonthName
                title={text.title}
                mark={mark}
                style={textStyle(nameRole)}
              />
            </CrossFade>
            <Fade shown={syncIcon !== null} style={styles.mark}>
              {syncIcon ? (
                <CrossFade quiet value={syncIcon.icon}>
                  <SyncIcon view={syncIcon} size={size.iconInline} />
                </CrossFade>
              ) : null}
            </Fade>
          </Animated.View>
        </View>
        <Reveal open={Boolean(range || segment)}>
          <RangeLine range={range} sync={segment} onSync={onSync} />
        </Reveal>
      </RingPressable>
    </View>
  );
}

/** The month's name with its state mark, on one line with an ellipsis. */
export function MonthName({
  title,
  mark,
  style,
}: {
  title: string;
  mark: MonthMark;
  style: TextStyle;
}) {
  const { colors, pocket } = useTheme();
  const pencil = mark === "pencil";
  return (
    <View style={styles.name}>
      <View style={styles.word}>
        {mark === "highlight" ? (
          <View
            pointerEvents="none"
            style={[styles.swipe, { backgroundColor: pocket.highlight }]}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            style,
            { color: pencil ? pocket.pencil : colors.onSurface },
            pencil && styles.oblique,
          ]}
        >
          {title}
        </Text>
      </View>
      {mark === "closed" ? (
        <View style={styles.mark}>
          <Glyph
            name="task_alt"
            filled
            color={pocket.ink}
            size={size.iconInline}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * _5 déc. → 4 janv. · ⛅ hors ligne_: the range, then the sync segment. The
 * segment goes under the range, neither cut, when the two don't fit side by
 * side (_hors ligne · 3 en attente_ beside the capsule: G-24), measured on a
 * hidden copy, and always from 130 % text (G-9).
 */
export function RangeLine({
  range,
  sync,
  onSync,
}: {
  range: string | null;
  sync: RangeSyncView | null;
  onSync: (() => void) | null;
}) {
  const { colors } = useTheme();
  const muted = colors.onSurfaceVariant;
  const body = textStyle("bodySmall");
  const large = stacksAt(useWindowDimensions().fontScale);
  const both = range !== null && sync !== null;
  const [room, setRoom] = useState(0);
  const [natural, setNatural] = useState(0);
  const stacked = large || (both && room > 0 && natural > room);
  const lines = stacked ? undefined : 1;
  const words = sync ? (
    <CrossFade quiet value={`${sync.icon} ${sync.text}`} style={styles.shrink}>
      <View style={styles.segment}>
        <SyncIcon view={sync} size={size.syncIcon} />
        <Text
          numberOfLines={lines}
          style={[body, styles.shrink, { color: muted }]}
        >
          {sync.text}
        </Text>
      </View>
    </CrossFade>
  ) : null;
  return (
    <View
      testID="range-line"
      onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
      style={stacked ? styles.rangeStacked : styles.rangeRow}
      importantForAccessibility="no-hide-descendants"
    >
      {range ? (
        <CrossFade quiet value={range} style={styles.shrink}>
          <Text numberOfLines={lines} style={[body, { color: muted }]}>
            {sync && !stacked ? `${range} · ` : range}
          </Text>
        </CrossFade>
      ) : null}
      <Fade shown={sync !== null} style={styles.shrink}>
        {sync?.opensSheet && onSync ? (
          <RingPressable
            ring={{ radius: corner.extraSmall }}
            onPress={onSync}
            // Alone on its line, it has the month's keys above it.
            hitSlop={range ? space[3] : UNDER_KEYS}
          >
            {words}
          </RingPressable>
        ) : (
          words
        )}
      </Fade>
      {both && !large ? (
        // Both on one line, unseen: what they need side by side.
        <View pointerEvents="none" style={styles.measure}>
          <View
            testID="range-line-natural"
            onLayout={(e) => setNatural(e.nativeEvent.layout.width)}
            style={styles.rangeRow}
          >
            <Text style={body}>{`${range} · `}</Text>
            <View style={styles.segment}>
              <View style={styles.syncIcon} />
              <Text style={body}>{sync.text}</Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexShrink: 1, minWidth: 0 },
  button: { justifyContent: "center", minHeight: size.touchTarget },
  nameRow: { flexDirection: "row", alignItems: "center" },
  // Scaled from its start, so the name stays on the 16dp keyline.
  scaled: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    transformOrigin: "0% 50%",
  },
  name: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  word: { flexShrink: 1 },
  // From 44 % of the line height to 98 %, skewed and tilted like a hand's
  // stroke; a state, so no draw-in.
  swipe: {
    position: "absolute",
    left: -OVERHANG,
    right: -OVERHANG,
    top: "44%",
    bottom: "2%",
    borderRadius: SWIPE_RADIUS,
    transform: [{ skewX: "-10deg" }, { rotate: "-1.2deg" }],
  },
  // Pocket's pencil: the name leans forward 10°.
  oblique: { transform: [{ skewX: "-10deg" }] },
  mark: { marginStart: space["1half"] },
  rangeStacked: { flexDirection: "column", alignItems: "flex-start" },
  rangeRow: { flexDirection: "row", alignItems: "center" },
  segment: { flexDirection: "row", alignItems: "center", gap: space[1] },
  syncIcon: { width: size.syncIcon },
  shrink: { flexShrink: 1 },
  // Wider than any line, so the copy never wraps.
  measure: {
    position: "absolute",
    opacity: 0,
    width: "500%",
    flexDirection: "row",
  },
});
