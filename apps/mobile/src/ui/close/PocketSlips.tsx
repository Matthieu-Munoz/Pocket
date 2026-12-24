// The slips of Clôture and Point de la semaine (cloture-point lock › Both):
// Home's slips, the front one tall with one question and its answers, the
// others by their name; no step count, the stack says what is left. Drawn
// above the pocket, which covers the front slip's foot.
//
// - `close.step.continue-or-return-through-the-review`: once the answer is
//   saved the front slip falls by its height (260 ms, exit curve) into the
//   pocket, then the pocket and what follows move up into its place
//   (350 ms, standard) and the next slip rises 28 dp (300 ms). An answer is
//   ignored while a slip falls (the screen holds the stack). Undo puts a
//   slip back still. Reduced: everything is in place at once.
// - `close.close.cloturer-the-budget-month`,
//   `check-in.finish.terminer-the-weekly-review`: after the last slip, the
//   yellow stroke of + is drawn across the pocket's top from the left
//   (300 ms after 250 ms). Reduced, or opened done: drawn at once. Undo or
//   _Rouvrir_ takes it away at once.
import { CLOTURE_COPY } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import {
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type HostInstance,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { textStyle } from "../fonts";
import { SLIP_FALL, SLIP_LIFT, timingFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Reveal } from "../system/Reveal";
import { useTheme } from "../theme";

/** close.step: the next slip rises from 28 dp under its place. */
const RISE = timingFor(motion.budget.pending);
const RISE_FROM = space[6] + space[1];
/** pocketClose: the stroke is drawn after the last slip went in. */
const STROKE_AFTER = motion.duration.potProjection;
const STROKE = timingFor(motion.budget.pending);

export type TallSlip = { key: string; name: string };

export type TallSlipsProps = {
  /** Front first. */
  slips: readonly TallSlip[];
  /** The front slip's question and answers. */
  front: ReactNode;
  /** The front slip falls; `onDropped` once it is in. */
  dropping: boolean;
  onDropped: () => void;
  /** The slip that rises in after a drop (never after an undo). */
  arriving: string | null;
  reduced: boolean;
  testID?: string;
};

export function TallSlips({
  slips,
  front,
  dropping,
  onDropped,
  arriving,
  reduced,
  testID,
}: TallSlipsProps) {
  const [first, ...rest] = slips;
  // The farthest on top, as the stack reads from the back.
  const behind = rest.slice(0, 3).reverse();
  return (
    <View style={styles.stack} testID={testID}>
      {behind.map((slip, i) => (
        <Behind key={slip.key} name={slip.name} far={i < behind.length - 1} />
      ))}
      {first ? (
        <Front
          key={first.key}
          dropping={dropping}
          onDropped={onDropped}
          rising={arriving === first.key && !reduced}
          reduced={reduced}
        >
          {front}
        </Front>
      ) : null}
    </View>
  );
}

function Front({
  dropping,
  onDropped,
  rising,
  reduced,
  children,
}: {
  dropping: boolean;
  onDropped: () => void;
  rising: boolean;
  reduced: boolean;
  children: ReactNode;
}) {
  const { pocket, highContrast } = useTheme();
  const y = useSharedValue(rising ? RISE_FROM : 0);
  const tall = useRef(0);
  const done = useRef(onDropped);
  done.current = onDropped;
  useEffect(() => {
    if (rising) y.value = withTiming(0, RISE);
  }, [rising, y]);
  useEffect(() => {
    if (!dropping) return;
    if (reduced) {
      done.current();
      return;
    }
    const finish = () => done.current();
    y.value = withTiming(tall.current, SLIP_FALL, (finished) => {
      if (finished) scheduleOnRN(finish);
    });
  }, [dropping, reduced, y]);
  const travel = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  return (
    <Animated.View
      onLayout={(e) => {
        tall.current = e.nativeEvent.layout.height;
      }}
      pointerEvents={dropping ? "none" : "auto"}
      style={[
        styles.front,
        { backgroundColor: pocket.slip },
        highContrast && { ...styles.outlined, borderColor: pocket.pencilLine },
        travel,
      ]}
      testID="slip-front"
    >
      {children}
    </Animated.View>
  );
}

function Behind({ name, far }: { name: string; far: boolean }) {
  const { pocket, highContrast } = useTheme();
  const label = textStyle("labelLarge");
  return (
    <View
      style={[
        styles.behind,
        far ? styles.far : styles.near,
        { backgroundColor: far ? pocket.slipFar : pocket.slipBehind },
        highContrast && { ...styles.outlined, borderColor: pocket.pencilLine },
      ]}
      testID="slip-behind"
    >
      <Text style={[label, { color: pocket.pencil }]}>
        {widenSeparators(name, label)}
      </Text>
    </View>
  );
}

/** The front slip's question: its heading, and what TalkBack goes to next. */
export function SlipQuestion({
  title,
  aside,
  sub,
  titleRef,
}: {
  title: string;
  /** Beside the title: a purchase's amount. */
  aside?: ReactNode;
  sub?: string | null;
  titleRef?: Ref<HostInstance | null>;
}) {
  const { colors, pocket } = useTheme();
  const head = textStyle("titleLarge");
  const small = textStyle("bodyMedium");
  return (
    <View style={styles.question}>
      <View style={styles.titleRow}>
        <Text
          ref={titleRef}
          accessibilityRole="header"
          style={[head, styles.title, { color: colors.onSurface }]}
        >
          {widenSeparators(title, head)}
        </Text>
        {aside}
      </View>
      {sub ? (
        <Text style={[small, { color: pocket.pencil }]}>
          {widenSeparators(sub, small)}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * What moved between the review and _Clôturer_, over the front slip's
 * question (`controls.message.open`): the snackbar said the month wasn't
 * closed, TalkBack lands here. Gone with the next answer.
 */
export function CloseChanges({
  ref,
  texts,
}: {
  ref: Ref<HostInstance | null>;
  texts: readonly string[];
}) {
  const { colors } = useTheme();
  const label = textStyle("labelLarge");
  const small = textStyle("bodyMedium");
  return (
    <Reveal open={texts.length > 0} gap={space[3]}>
      <View ref={ref} accessible style={styles.changes} testID="close-changes">
        <Text style={[label, { color: colors.onSurface }]}>
          {CLOTURE_COPY.changed}
        </Text>
        {texts.map((text) => (
          <Text key={text} style={[small, { color: colors.onSurfaceVariant }]}>
            {widenSeparators(text, small)}
          </Text>
        ))}
      </View>
    </Reveal>
  );
}

/** A lift no new height starts (the next slip is as tall) lets go. */
const LET_GO_MS = 1000;

/**
 * The pocket and what follows it move up into the place of the slip that
 * went in, or down when the next one is taller. `arm()` once the slip is in:
 * the commit that takes it away keeps a room as tall in `SlipsPlace`, and
 * only that room, so the page is still where it was when the new height is
 * known, then the room moves to it. The place stays when the last slip goes
 * and the stroke comes (so that lift runs too).
 */
export function useLift(reduced: boolean) {
  const [room, setRoom] = useState<number | null>(null);
  const height = useSharedValue<number | null>(null);
  const last = useRef(0);
  const release = () => setRoom(null);
  useLayoutEffect(() => {
    if (room === null && height.get() !== null) height.value = null;
  }, [room, height]);
  useEffect(() => {
    if (room === null) return;
    const timer = setTimeout(() => {
      if (height.get() === null) setRoom(null);
    }, LET_GO_MS);
    return () => clearTimeout(timer);
  }, [room, height]);
  const onLayout = (e: LayoutChangeEvent) => {
    const from = last.current;
    const to = e.nativeEvent.layout.height;
    last.current = to;
    if (room === null) return;
    // A slip put back as it closes (Annuler) is there at once.
    if (height.get() !== null && to >= from) return release();
    if (height.get() === null) height.value = room;
    height.value = withTiming(to, SLIP_LIFT, (finished) => {
      if (finished) scheduleOnRN(release);
    });
  };
  return {
    room,
    height,
    onLayout,
    arm: () => {
      if (!reduced && last.current > 0) setRoom(last.current);
    },
  };
}

/** Where the slips sit, then the stroke: the lift closes it. */
export function SlipsPlace({
  lift,
  children,
}: {
  lift: ReturnType<typeof useLift>;
  children: ReactNode;
}) {
  const { height, room, onLayout } = lift;
  const tall = useAnimatedStyle(() => ({
    height: height.value === null ? "auto" : height.value,
  }));
  return (
    <Animated.View style={[styles.place, tall]}>
      <View
        style={[styles.placed, room !== null && styles.apart]}
        onLayout={onLayout}
        testID="slips-place"
      >
        {children}
      </View>
      {room === null ? null : (
        <View style={{ height: room }} testID="slips-room" />
      )}
    </Animated.View>
  );
}

/**
 * The stroke of + across the pocket's top, once nothing is left to answer.
 * `animate`: it was just finished here (not opened done, not reduced).
 */
export function ClosingStroke({ animate }: { animate: boolean }) {
  const { pocket } = useTheme();
  const scale = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) scale.value = withDelay(STROKE_AFTER, withTiming(1, STROKE));
    else scale.value = 1;
  }, [animate, scale]);
  const draw = useAnimatedStyle(() => ({
    transform: [{ scaleX: scale.value }, { rotate: "-1deg" }],
  }));
  return (
    <View style={styles.strokeRoom} testID="pocket-stroke">
      <Animated.View
        importantForAccessibility="no-hide-descendants"
        style={[styles.stroke, { backgroundColor: pocket.heroSwipe }, draw]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  place: { flexDirection: "row", alignItems: "flex-start" },
  placed: { flex: 1 },
  /** Out of the room's way: it alone gives the place its height. */
  apart: { position: "absolute", left: 0, right: 0 },
  // A falling slip can be taller than the pocket: it is cut at the foot it
  // hides under the pocket's edge, so it never comes out below.
  stack: {
    paddingHorizontal: space[2],
    paddingBottom: lock.size.slipHidden,
    marginBottom: -lock.size.slipHidden,
    overflow: "hidden",
  },
  front: {
    paddingTop: space[4],
    paddingHorizontal: space[4],
    paddingBottom: space[5] + lock.size.slipHidden,
    marginBottom: -lock.size.slipHidden,
    borderTopLeftRadius: corner.pocket,
    borderTopRightRadius: corner.pocket,
    gap: space[3],
  },
  outlined: { borderWidth: size.fieldBorder },
  behind: {
    minHeight: size.slipBehind + space[10],
    marginBottom: -space[10],
    paddingTop: space[1],
    paddingBottom: space[10] + space[1],
    paddingRight: space[3],
    borderTopLeftRadius: corner.medium,
    borderTopRightRadius: corner.medium,
  },
  near: { marginHorizontal: space["1half"], paddingLeft: space[3] },
  far: { marginHorizontal: space[3], paddingLeft: space["1half"] },
  question: { gap: space.half },
  changes: { gap: space.half },
  // A purchase's amount wraps under its name when both don't fit, so the
  // name keeps its words whole (_Pharmaci/e_ at 2.0 on the emulator).
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[3],
  },
  // Android grows a line height less than the text it holds (22 over 28 is 35
  // over 37 at 2.0), and React Native cuts a text at its lines unless told
  // otherwise: the foot of a _g_ was lost.
  title: { flexShrink: 1, overflow: "visible" },
  strokeRoom: { height: space[5], justifyContent: "flex-end" },
  stroke: {
    marginHorizontal: "3%",
    marginBottom: space[1] - space.half,
    height: lock.space.inner,
    borderRadius: corner.small,
    transformOrigin: "left center",
  },
});

/** The bar's title over its line: _Clôturer novembre_ / _Du 5 novembre au 4 décembre_. */
export function BarTitle({
  title,
  subtitle,
  testID = "close-title",
}: {
  title: string;
  subtitle: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="header" testID={testID}>
      <Text
        numberOfLines={1}
        style={[textStyle("titleLarge"), { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <Text
        numberOfLines={1}
        style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
      >
        {subtitle}
      </Text>
    </View>
  );
}
