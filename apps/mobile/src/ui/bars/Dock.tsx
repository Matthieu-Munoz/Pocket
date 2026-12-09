// The navigation dock (bars spec § Dock, Dock 2): a floating 64dp pill with
// the four destinations. The selected tab is a 40dp `navIndicator` pill
// holding its filled icon and its label; the other three are icon-only
// targets named for TalkBack, with their name as a plain tooltip on long
// press. The pill moves to a new tab on `spring.spatial.fast` (width and
// position), the icon fills on `spring.effects.default`. A tablist of tabs
// with `selected`. Widths come from `dockGeometry` (dock.ts).
//
// Comptes carries a count badge for the _virements à faire_ (system-
// components § Badges; Phase 4): `primary` / `onPrimary` (never red), on the
// icon's top-end corner, _9+_ above 9, its count in the tab's name
// (_Comptes, 2 virements à faire_). Drawn here rather than with Expo UI's
// `BadgedBox`: the dock is an RN view, its icons RN glyphs.
import { comptesBadge } from "@pocket/shared";
import { corner, elevation, motion, size, space, type } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  ZoomIn,
} from "react-native-reanimated";
import { useAccounts } from "@/data/accounts";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { usePlainTooltip } from "../system/Tooltip";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import {
  DOCK_LABEL_SCALE_CAP,
  DOCK_TABS,
  dockGeometry,
  dockLook,
  pillFrame,
  type TabName,
  tabFrames,
} from "./dock-geometry";
import { Glyph, type GlyphName } from "./Glyph";

const MOVE = springFor(motion.expressive.spatialFast);
const LABEL_IN = FadeIn.springify()
  .dampingRatio(motion.expressive.effectsDefault.dampingRatio)
  .stiffness(motion.expressive.effectsDefault.stiffness)
  .reduceMotion(ReduceMotion.Never);

/** `labelMedium` in the semibold instance (weight 600). */
const LABEL = {
  fontFamily: "PocketText-SemiBold",
  fontSize: type.labelMedium.fontSize,
  lineHeight: type.labelMedium.lineHeight,
  letterSpacing: type.labelMedium.letterSpacing,
} as const;

export function Dock({
  selected,
  onPress,
}: {
  selected: TabName;
  onPress: (tab: TabName) => void;
}) {
  const theme = useTheme();
  const look = dockLook(theme);
  const { width, fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const badge = comptesBadge(useAccounts().pending);
  // Each label's width as drawn (at the capped scale), measured off screen.
  const [labels, setLabels] = useState<Partial<Record<TabName, number>>>({});
  const index = Math.max(
    0,
    DOCK_TABS.findIndex((t) => t.name === selected),
  );
  const g = dockGeometry({
    screenWidth: width,
    labelWidth: labels[selected] ?? 0,
    fontScale,
    end: index === 0 || index === DOCK_TABS.length - 1,
  });
  const frames = tabFrames(g, index, DOCK_TABS.length);
  const frame = pillFrame(
    g,
    frames[index] ?? { x: space[1], width: g.slot },
    index,
  );

  const pillX = useSharedValue(frame.x);
  const pillW = useSharedValue(frame.width);
  useEffect(() => {
    pillX.value = reduced ? frame.x : withSpring(frame.x, MOVE);
    pillW.value = reduced ? frame.width : withSpring(frame.width, MOVE);
  }, [frame.x, frame.width, reduced, pillX, pillW]);
  const pillStyle = useAnimatedStyle(() => ({
    left: pillX.value,
    width: pillW.value,
  }));

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.dock,
        { width: g.dockWidth, backgroundColor: look.container },
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.hairline, { borderColor: look.hairline }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { backgroundColor: look.pill }, pillStyle]}
      />
      {DOCK_TABS.map((tab, i) => (
        <DockTab
          key={tab.name}
          name={tab.name}
          label={tab.label}
          icon={tab.icon as GlyphName}
          selected={i === index}
          badge={
            tab.name === "accounts" && badge.label !== null && badge.spoken
              ? { label: badge.label, spoken: badge.spoken }
              : null
          }
          frame={frames[i] ?? { x: 0, width: g.other }}
          inset={
            i !== index
              ? { start: 0, end: 0 }
              : {
                  start: i === 0 ? g.endInset : 0,
                  end: i === DOCK_TABS.length - 1 ? g.endInset : 0,
                }
          }
          hitSlop={i === index ? 0 : g.hitSlop}
          padding={g.padding}
          labelMax={g.labelMax}
          reduced={reduced}
          look={look}
          onPress={() => onPress(tab.name)}
        />
      ))}
      {/* The labels measured at the dock's scale, never seen. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}
      >
        {DOCK_TABS.map((tab) => (
          <Text
            key={tab.name}
            maxFontSizeMultiplier={DOCK_LABEL_SCALE_CAP}
            style={LABEL}
            onLayout={(e) => {
              const w = Math.ceil(e.nativeEvent.layout.width);
              setLabels((all) =>
                all[tab.name] === w ? all : { ...all, [tab.name]: w },
              );
            }}
          >
            {tab.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function DockTab({
  label,
  icon,
  selected,
  badge,
  frame,
  inset,
  hitSlop,
  padding,
  labelMax,
  reduced,
  look,
  onPress,
}: {
  name: TabName;
  label: string;
  icon: GlyphName;
  selected: boolean;
  /** Comptes' count: drawn on the icon, said in the tab's name. */
  badge: { label: string; spoken: string } | null;
  frame: { x: number; width: number };
  /** A selected end tab's pill keeps 12dp from the dock's edge. */
  inset: { start: number; end: number };
  /** Brings an icon tab narrower than 48dp to a 48dp target. */
  hitSlop: number;
  padding: { start: number; end: number; gap: number };
  labelMax: number;
  reduced: boolean;
  look: ReturnType<typeof dockLook>;
  onPress: () => void;
}) {
  const { show, tooltip } = usePlainTooltip(label);
  const x = useSharedValue(frame.x);
  const w = useSharedValue(frame.width);
  useEffect(() => {
    x.value = reduced ? frame.x : withSpring(frame.x, MOVE);
    w.value = reduced ? frame.width : withSpring(frame.width, MOVE);
  }, [frame.x, frame.width, reduced, x, w]);
  const box = useAnimatedStyle(() => ({ left: x.value, width: w.value }));
  return (
    <Animated.View style={[styles.tab, box]}>
      <Pressable
        onPress={onPress}
        onLongPress={selected ? undefined : show}
        hitSlop={hitSlop > 0 ? { left: hitSlop, right: hitSlop } : undefined}
        accessibilityRole="tab"
        accessibilityLabel={badge ? badge.spoken : label}
        accessibilityState={{ selected }}
        android_ripple={{ color: look.pressed, foreground: true }}
        style={[
          styles.target,
          { marginStart: inset.start, marginEnd: inset.end },
          selected && {
            paddingStart: padding.start,
            paddingEnd: padding.end,
            gap: padding.gap,
          },
        ]}
      >
        {tooltip}
        <View>
          <Glyph
            name={icon}
            filled={selected}
            color={selected ? look.onPill : look.icon}
          />
          {badge ? <CountBadge label={badge.label} reduced={reduced} /> : null}
        </View>
        {selected ? (
          <Animated.Text
            entering={reduced ? undefined : LABEL_IN}
            numberOfLines={1}
            maxFontSizeMultiplier={DOCK_LABEL_SCALE_CAP}
            style={[LABEL, { color: look.onPill, maxWidth: labelMax }]}
          >
            {label}
          </Animated.Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** A large (count) badge on a 24dp icon's top-end corner (decorative: the tab says it). */
function CountBadge({ label, reduced }: { label: string; reduced: boolean }) {
  const { colors } = useTheme();
  return (
    <Animated.View
      key={label}
      entering={reduced ? FadeIn : ZoomIn.springify()}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.badge, { backgroundColor: colors.primary }]}
    >
      <Text
        maxFontSizeMultiplier={DOCK_LABEL_SCALE_CAP}
        style={[
          textStyle("labelSmall"),
          styles.badgeText,
          { color: colors.onPrimary },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    // M3: the top `space.1` above the icon's, the start 12dp before its end.
    top: -space[1],
    start: size.icon - space[3],
    minWidth: size.badge,
    height: size.badge,
    paddingHorizontal: space[1],
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { textAlign: "center" },
  dock: {
    height: size.dock,
    borderRadius: corner.full,
    elevation: elevation.level1,
  },
  hairline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: corner.full,
    borderWidth: 1,
  },
  pill: {
    position: "absolute",
    top: (size.dock - size.dockIndicator) / 2,
    height: size.dockIndicator,
    borderRadius: corner.full,
  },
  tab: {
    position: "absolute",
    top: (size.dock - size.touchTarget) / 2,
    height: size.touchTarget,
  },
  target: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: corner.full,
    overflow: "hidden",
  },
  measure: {
    position: "absolute",
    top: 0,
    left: 0,
    opacity: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    width: 1000,
  },
});
