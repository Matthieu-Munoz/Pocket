// The tabs' headers (bars spec § Header): the header says when (the month),
// the dock says where.
//
// - Accueil (`HomeHeader`): one 66dp row, the month heading, the capsule
//   and the actions, easing to 58dp on scroll (name 21/26, no range but its
//   sync icon beside the name, on `spring.effects.default`); two rows above
//   1.15 font scale.
// - Activité and Plan (`MonthStripHeader`): a 56dp title row (no swipe)
//   that collapses past 24dp of scroll, its actions with it, over a sticky
//   month strip whose capsule wraps under the name only when they don't fit.
// - Comptes (`TitleHeader`): the title with _Soldes au 10 déc._ under it.
//
// The page's colour behind them and the fade below are the `Screen`'s.
import {
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { LocalData } from "@/data/view";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useRelayRangeSync } from "../sync/useRelayRangeSync";
import { haptic } from "../system/haptics";
import { useScreenScrollY } from "../system/Screen";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import {
  homeHeaderLayout,
  monthMark,
  nameScale,
  stepMonth,
  titleRowCollapsed,
} from "./header";
import { MonthCapsule } from "./MonthCapsule";
import { MonthHeading, RangeLine } from "./MonthHeading";
import { MonthListSheet } from "./MonthListSheet";

const EASE = springFor(motion.expressive.effectsDefault);

/** What a month header needs: the month, its bounds and how to change it. */
export type MonthHeaderModel = {
  month: MonthKey;
  today: IsoDate;
  rules: MonthStartRule[];
  bounds: { first: MonthKey; current: MonthKey; last: MonthKey };
  closed: ReadonlySet<MonthKey>;
  onChange: (month: MonthKey) => void;
  /** The range line's sync segment (the relay's status) once the screen has its data; none when omitted. */
  sync?: LocalData | null;
  /** Only Plan shows the saved margin in the list. */
  marginFor?: (month: MonthKey) => number;
  activityTotals?: ReadonlyMap<MonthKey, number>;
};

/** The heading's words, mark, steps and list sheet for a month header. */
function useMonthHeader(m: MonthHeaderModel) {
  const sync = useRelayRangeSync(Boolean(m.sync));
  const [listOpen, setListOpen] = useState(false);
  const closed = m.closed.has(m.month);
  const text = monthSwitcherText(m.month, m.today, m.rules, {
    closed,
    status: sync.view?.text ?? null,
  });
  const mark = monthMark({
    isCurrent: text.isCurrent,
    isFuture: text.isFuture,
    closed,
  });
  const step = (s: -1 | 1) => {
    const next = stepMonth(m.month, s, m.bounds);
    if (next === null) return;
    haptic("segmentTick");
    m.onChange(next);
  };
  const overlays = (
    <>
      {sync.sheet}
      {listOpen ? (
        <MonthListSheet
          bounds={m.bounds}
          selected={m.month}
          marginFor={m.marginFor}
          activityTotals={m.activityTotals}
          today={m.today}
          rules={m.rules}
          closed={m.closed}
          onChoose={m.onChange}
          onClose={() => setListOpen(false)}
        />
      ) : null}
    </>
  );
  return {
    text,
    mark,
    sync,
    step,
    canPrevious: m.month > m.bounds.first,
    canNext: m.month < m.bounds.last,
    openList: () => setListOpen(true),
    overlays,
  };
}

/** The screen's scroll as JS state through `pick` (a worklet). */
function useScrollState<T extends boolean>(
  pick: (y: number, before: boolean) => T,
  initiallyScrolled = false,
): boolean {
  const scrollY = useScreenScrollY();
  const fallback = useSharedValue(0);
  const y = scrollY ?? fallback;
  const [state, setState] = useState(initiallyScrolled);
  const last = useSharedValue(false);
  useAnimatedReaction(
    () => pick(y.value, last.value),
    (now, before) => {
      last.value = now;
      if (before === null ? now : now !== before) scheduleOnRN(setState, now);
    },
  );
  return state;
}

const scrolledPast = (y: number) => {
  "worklet";
  return y > 0;
};

export function HomeHeader({
  initiallyScrolled = false,
  model,
  actions,
}: {
  model: MonthHeaderModel;
  initiallyScrolled?: boolean;
  actions?: ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const h = useMonthHeader(model);
  const scrolled = useScrollState(scrolledPast, initiallyScrolled);
  const layout = homeHeaderLayout({ fontScale, scrolled });
  const height = useSharedValue(layout.height);
  useEffect(() => {
    height.value = reduced ? layout.height : withSpring(layout.height, EASE);
  }, [layout.height, reduced, height]);
  const rowStyle = useAnimatedStyle(() => ({ minHeight: height.value }));
  const capsule = (
    <MonthCapsule
      canPrevious={h.canPrevious}
      canNext={h.canNext}
      onStep={h.step}
    />
  );
  const actionRow = actions ? (
    <View style={styles.actions}>{actions}</View>
  ) : null;
  const heading = (showRange: boolean) => (
    <MonthHeading
      text={h.text}
      // The hero's figure keeps Home's one highlighter (audit M5); Activité
      // and Plan mark the current month's name.
      mark={h.mark === "highlight" ? "none" : h.mark}
      nameRole="headlineSmall"
      nameScale={nameScale(layout.name)}
      showRange={showRange}
      sync={h.sync.view}
      // Without the range its sync state stays, as an icon by the name.
      syncIcon={layout.showRange ? null : h.sync.view}
      onSync={h.sync.open}
      onPress={h.openList}
      onStep={h.step}
      style={styles.grow}
    />
  );
  // Once the sync segment has its own line, that line is the header's whole
  // width, under the capsule: beside it, _hors ligne · 3 en attente_ ran up
  // against the chevrons at 200 % (G-34).
  const syncApart = h.sync.view !== null && stacksAt(fontScale);
  const beside = syncApart ? null : h.sync.view;
  if (layout.rows === 2)
    return (
      <View style={styles.bigHeader}>
        <Animated.View style={[styles.row, styles.homeRow, rowStyle]}>
          {heading(false)}
          {actionRow}
        </Animated.View>
        <View style={styles.secondRow}>
          <View style={styles.grow}>
            {layout.showRange && (h.text.range || beside) ? (
              <RangeLine
                range={h.text.range}
                sync={beside}
                onSync={h.sync.open}
              />
            ) : null}
          </View>
          {capsule}
        </View>
        {layout.showRange && syncApart ? (
          <View style={styles.syncRow}>
            <RangeLine range={null} sync={h.sync.view} onSync={h.sync.open} />
          </View>
        ) : null}
        {h.overlays}
      </View>
    );
  return (
    <Animated.View
      style={[
        styles.row,
        styles.homeRow,
        // The spec's 4dp end leaves room for the last icon button's own
        // padding; with no action the capsule keeps the 16dp margin.
        actions ? null : styles.noActions,
        rowStyle,
      ]}
    >
      {heading(layout.showRange)}
      {capsule}
      {actionRow}
      {h.overlays}
    </Animated.View>
  );
}

export function MonthStripHeader({
  title,
  actions,
  model,
}: {
  title: string;
  actions?: ReactNode;
  model: MonthHeaderModel;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const h = useMonthHeader(model);
  const collapsed = useScrollState(titleRowCollapsed);
  // The row's own height, measured while it shows (larger at 200 % text).
  // A shared value, so the animated style's closure never changes (one
  // that does re-runs during render and reads `open`).
  const natural = useSharedValue<number>(size.topAppBarCompact);
  const open = useSharedValue(1);
  useEffect(() => {
    const to = collapsed ? 0 : 1;
    open.value = reduced ? to : withSpring(to, EASE);
  }, [collapsed, reduced, open]);
  const titleStyle = useAnimatedStyle(() => ({
    height: natural.value * open.value,
    opacity: open.value,
  }));
  const onTitleLayout = (e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (h > 0) natural.value = h;
  };
  return (
    <View>
      <Animated.View
        style={[styles.clip, titleStyle]}
        importantForAccessibility={collapsed ? "no-hide-descendants" : "auto"}
        pointerEvents={collapsed ? "none" : "auto"}
      >
        <View onLayout={onTitleLayout} style={[styles.row, styles.titleRow]}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[
              textStyle("headlineSmall"),
              styles.grow,
              { color: colors.onSurface },
            ]}
          >
            {title}
          </Text>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>
      </Animated.View>
      <View style={styles.strip}>
        <MonthHeading
          text={h.text}
          mark={h.mark}
          nameRole="titleMedium"
          sync={h.sync.view}
          onSync={h.sync.open}
          onPress={h.openList}
          onStep={h.step}
          style={styles.stripHeading}
        />
        <View style={styles.stripCapsule}>
          <MonthCapsule
            canPrevious={h.canPrevious}
            canNext={h.canNext}
            onStep={h.step}
          />
        </View>
      </View>
      {h.overlays}
    </View>
  );
}

/**
 * Comptes: the title, and _Soldes au 10 déc._ with the sync segment. Home
 * before setup: the month, and its dates once they are known.
 */
export function TitleHeader({
  title,
  subtitle,
  sync,
  actions,
}: {
  title: string;
  subtitle: string | null;
  sync?: LocalData | null;
  actions?: ReactNode;
}) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  // Let the action use its own line before the word Comptes would split.
  const stacked = width / fontScale < 280;
  const status = useRelayRangeSync(Boolean(sync));
  return (
    <View
      style={[
        styles.row,
        styles.homeRow,
        styles.titleOnly,
        stacked && styles.titleStack,
      ]}
    >
      <View style={!stacked && styles.grow}>
        <Text
          accessibilityRole="header"
          style={[textStyle("headlineSmall"), { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {subtitle === null ? null : (
          <View
            accessible
            accessibilityLabel={
              status.view ? `${subtitle}, ${status.view.text}` : subtitle
            }
          >
            <RangeLine
              range={subtitle}
              sync={status.view}
              onSync={status.open}
            />
          </View>
        )}
      </View>
      {actions ? (
        <View style={[styles.actions, styles.titleActions]}>{actions}</View>
      ) : null}
      {status.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  homeRow: {
    paddingStart: space[4],
    paddingEnd: space[1],
    gap: space["1half"],
  },
  titleOnly: { minHeight: size.monthHeader, flexWrap: "wrap" },
  titleStack: { flexDirection: "column", alignItems: "stretch" },
  titleActions: { marginStart: "auto" },
  noActions: { paddingEnd: space[4] },
  bigHeader: { paddingBottom: space[2] },
  secondRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space["1half"],
    marginTop: space[2],
    paddingStart: space[4],
    // The capsule ends on the 16dp keyline, like every last item on the page.
    paddingEnd: space[4],
  },
  syncRow: { paddingHorizontal: space[4] },
  actions: { flexDirection: "row", alignItems: "center" },
  clip: { overflow: "hidden" },
  titleRow: {
    minHeight: size.topAppBarCompact,
    paddingStart: space[4],
    paddingEnd: space[1],
  },
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space[2],
    minHeight: size.monthStrip,
    paddingStart: space[4],
    // The capsule ends on the 16dp keyline (spacing pass, 9 December).
    paddingEnd: space[4],
    paddingBottom: space["1half"],
  },
  stripHeading: { flexGrow: 1, flexShrink: 1, maxWidth: "100%" },
  stripCapsule: { marginStart: "auto" },
});
