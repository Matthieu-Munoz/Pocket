// The navigation dock (bars spec § Dock, Dock 2): a floating 64dp pill with
// the four destinations. The selected tab is a 40dp `navIndicator` pill
// holding its filled icon and its label; the other three are icon-only
// targets named for TalkBack, with their name as a plain tooltip on long
// press. The pill moves to a new tab on `spring.spatial.fast` (width and
// position), the icon fills on `spring.effects.default`. A tablist of tabs
// with `selected`. Widths come from `dockGeometry` (dock.ts).
//
// A switch stays on the UI thread and lays nothing out while it plays
// (round 2, item 10): the dock takes the tapped tab at once and the
// navigation follows a frame later, so the screen's render never holds the
// pill back; the pill is three pieces moved by transform (`pillParts`); the
// icons and labels sit in a layer of their own, moved by `translateX`, every
// label mounted and revealed by opacity; the touch targets, which nobody
// sees, take their new frames at once. Under reduced motion nothing slides:
// the pill cross-fades to the new tab, as the icons and labels do.
//
// Comptes carries a count badge for the _virements à faire_ (system-
// components § Badges; Phase 4): `primary` / `onPrimary` (never red), on the
// icon's top-end corner, _9+_ above 9, its count in the tab's name
// (_Comptes, 2 virements à faire_). Drawn here rather than with Expo UI's
// `BadgedBox`: the dock is an RN view, its icons RN glyphs.
import { allPendingTransfersOf, comptesBadge } from "@pocket/shared";
import { corner, elevation, motion, size, space, type } from "@pocket/tokens";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useBundle } from "@/data/local-store";
import { textFamily } from "../fonts";
import { EXIT_FADE, fadeFor, springFor } from "../motion";
import { CrossFade } from "../system/CrossFade";
import { RingPressable } from "../system/RingPressable";
import { usePlainTooltip } from "../system/Tooltip";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { badgePops, CountBadge } from "./CountBadge";
import {
  DOCK_LABEL_SCALE_CAP,
  DOCK_TABS,
  dockGeometry,
  dockLook,
  iconStart,
  PILL_INSET,
  PILL_MIDDLE,
  pillFrame,
  pillParts,
  type TabName,
  tabFrames,
} from "./dock-geometry";
import { Glyph, type GlyphName } from "./Glyph";

const MOVE = springFor(motion.expressive.spatialFast);
const LABEL_IN = fadeFor(motion.expressive.effectsDefault);

/** `labelMedium` in the semibold instance (weight 600). */
const LABEL = {
  fontFamily: textFamily(600),
  fontSize: type.labelMedium.fontSize,
  lineHeight: type.labelMedium.lineHeight,
  letterSpacing: type.labelMedium.letterSpacing,
} as const;

export function Dock({
  selected,
  onPress,
}: {
  selected: TabName;
  /** False when the press didn't navigate (a listener prevented it). */
  onPress: (tab: TabName) => boolean;
}) {
  const theme = useTheme();
  const look = dockLook(theme);
  const { width, fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  // The transfers to make, from the local store: _C’est fait_ takes the
  // badge down at once, offline too.
  const transfers = useBundle(allPendingTransfersOf);
  const badge = comptesBadge(transfers ?? []);
  // The count shown before this one: a new badge pops, the first one read
  // doesn't (`badgePops`).
  const ready = transfers !== null;
  const [counts, setCounts] = useState<{
    before: string | null | undefined;
    now: string | null | undefined;
  }>({ before: undefined, now: ready ? badge.label : undefined });
  if (ready && counts.now !== badge.label)
    setCounts({ before: counts.now, now: badge.label });
  // Each label's width as drawn (at the capped scale), measured off screen.
  const [labels, setLabels] = useState<Partial<Record<TabName, number>>>({});
  // The tab just tapped, until the navigation shows it.
  const [pending, setPending] = useState<TabName | null>(null);
  useEffect(() => {
    if (pending === selected) setPending(null);
  }, [pending, selected]);
  const shown = pending ?? selected;
  const index = Math.max(
    0,
    DOCK_TABS.findIndex((t) => t.name === shown),
  );
  const g = dockGeometry({
    screenWidth: width,
    labelWidth: labels[shown] ?? 0,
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
  // Until the labels are measured the dock isn't at its place: it goes there
  // at once, and only a switch moves it.
  const measured = labels[shown] !== undefined;
  const placed = useRef(false);
  useLayoutEffect(() => {
    const still = reduced || !placed.current;
    pillX.value = still ? frame.x : withSpring(frame.x, MOVE);
    pillW.value = still ? frame.width : withSpring(frame.width, MOVE);
  }, [frame.x, frame.width, reduced, pillX, pillW]);
  // After the faces' own effects, which read it too.
  useLayoutEffect(() => {
    if (measured) placed.current = true;
  }, [measured]);
  const startStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillParts(pillX.value, pillW.value).start }],
  }));
  const endStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillParts(pillX.value, pillW.value).end }],
  }));
  const middleStyle = useAnimatedStyle(() => {
    const p = pillParts(pillX.value, pillW.value);
    return {
      transform: [{ translateX: p.middleX }, { scaleX: p.middleScale }],
    };
  });

  const press = (tab: TabName) => {
    if (tab === shown) {
      onPress(tab);
      return;
    }
    // The dock moves on this frame; the screen's render waits for the next.
    setPending(tab);
    requestAnimationFrame(() => {
      if (!onPress(tab)) setPending(null);
    });
  };

  const pill = { backgroundColor: look.pill };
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
      {reduced ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CrossFade quiet value={index}>
            <View
              style={[
                styles.pillEnd,
                pill,
                { left: frame.x, width: frame.width },
              ]}
            />
          </CrossFade>
        </View>
      ) : (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.pillEnd, pill, startStyle]}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.pillMiddle, pill, middleStyle]}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.pillEnd, pill, endStyle]}
          />
        </>
      )}
      {DOCK_TABS.map((tab, i) => {
        const f = frames[i] ?? { x: 0, width: g.other };
        return (
          <TabFace
            key={tab.name}
            label={tab.label}
            icon={tab.icon as GlyphName}
            selected={i === index}
            badge={tab.name === "accounts" ? badge.label : null}
            badgePops={badgePops(counts.before, badge.label)}
            x={iconStart(g, f, i, index, DOCK_TABS.length)}
            gap={g.padding.gap}
            labelMax={g.labelMax}
            reduced={reduced}
            placed={placed}
            look={look}
          />
        );
      })}
      {DOCK_TABS.map((tab, i) => (
        <DockTarget
          key={tab.name}
          label={tab.label}
          selected={i === index}
          spoken={
            tab.name === "accounts" && badge.label !== null && badge.spoken
              ? badge.spoken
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
          look={look}
          onPress={() => press(tab.name)}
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

/** A spring to `to`, or a jump: reduced motion, or a dock not yet placed. */
function useSpringTo(
  value: SharedValue<number>,
  to: number,
  reduced: boolean,
  placed: RefObject<boolean>,
) {
  useLayoutEffect(() => {
    value.value = reduced || !placed.current ? to : withSpring(to, MOVE);
  }, [value, to, reduced, placed]);
}

/**
 * What a tab shows: its icon (and Comptes' badge), then its label, moved
 * along the dock by transform; the label shows on the selected tab only.
 * Seen, never touched (the target under it takes the touches and speaks).
 */
function TabFace({
  label,
  icon,
  selected,
  badge,
  badgePops: pops,
  x,
  gap,
  labelMax,
  reduced,
  placed,
  look,
}: {
  label: string;
  icon: GlyphName;
  selected: boolean;
  badge: string | null;
  /** The badge's count just changed (`badgePops`). */
  badgePops: boolean;
  /** The icon's start from the dock's edge (`iconStart`). */
  x: number;
  gap: number;
  labelMax: number;
  reduced: boolean;
  /** The dock has its widths: from then on it moves. */
  placed: RefObject<boolean>;
  look: ReturnType<typeof dockLook>;
}) {
  const at = useSharedValue(x);
  useSpringTo(at, x, reduced, placed);
  const shown = useSharedValue(selected ? 1 : 0);
  const was = useRef(selected);
  useLayoutEffect(() => {
    if (was.current === selected) return;
    was.current = selected;
    shown.value = selected ? withSpring(1, LABEL_IN) : withTiming(0, EXIT_FADE);
  }, [selected, shown]);
  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value }],
  }));
  const reveal = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.face, move]}
    >
      <View>
        <Glyph
          name={icon}
          filled={selected}
          color={look.icon}
          filledColor={look.onPill}
        />
        <CountBadge label={badge} pops={pops} reduced={reduced} />
      </View>
      <Animated.Text
        numberOfLines={1}
        maxFontSizeMultiplier={DOCK_LABEL_SCALE_CAP}
        style={[
          LABEL,
          { color: look.onPill, marginStart: gap },
          selected ? { maxWidth: labelMax } : null,
          reveal,
        ]}
      >
        {label}
      </Animated.Text>
    </Animated.View>
  );
}

/** A tab's touch target, at its new frame at once: a switch shows no layout. */
function DockTarget({
  label,
  selected,
  spoken,
  frame,
  inset,
  hitSlop,
  look,
  onPress,
}: {
  label: string;
  selected: boolean;
  /** Comptes' name with its count (_Comptes, 2 virements à faire_). */
  spoken: string | null;
  frame: { x: number; width: number };
  /** A selected end tab's pill keeps 12dp from the dock's edge. */
  inset: { start: number; end: number };
  /** Brings an icon tab narrower than 48dp to a 48dp target. */
  hitSlop: number;
  look: ReturnType<typeof dockLook>;
  onPress: () => void;
}) {
  const { show, tooltip } = usePlainTooltip(label);
  return (
    <View style={[styles.tab, { left: frame.x, width: frame.width }]}>
      <RingPressable
        ring={{
          radius: corner.full,
          inside: true,
          color: selected ? look.onPill : undefined,
        }}
        onPress={onPress}
        onLongPress={selected ? undefined : show}
        hitSlop={hitSlop > 0 ? { left: hitSlop, right: hitSlop } : undefined}
        accessibilityRole="tab"
        accessibilityLabel={spoken ?? label}
        accessibilityState={{ selected }}
        android_ripple={{ color: look.pressed, foreground: true }}
        style={[
          styles.target,
          { marginStart: inset.start, marginEnd: inset.end },
        ]}
      >
        {tooltip}
      </RingPressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
    borderWidth: size.hairline,
  },
  pillEnd: {
    position: "absolute",
    left: 0,
    top: PILL_INSET,
    width: size.dockIndicator,
    height: size.dockIndicator,
    borderRadius: corner.full,
  },
  pillMiddle: {
    position: "absolute",
    left: 0,
    top: PILL_INSET,
    width: PILL_MIDDLE,
    height: size.dockIndicator,
  },
  face: {
    position: "absolute",
    left: 0,
    top: 0,
    height: size.dock,
    flexDirection: "row",
    alignItems: "center",
  },
  tab: {
    position: "absolute",
    top: (size.dock - size.touchTarget) / 2,
    height: size.touchTarget,
  },
  target: {
    flex: 1,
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
