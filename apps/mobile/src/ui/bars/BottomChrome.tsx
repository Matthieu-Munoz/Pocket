// The tabs' bottom chrome, as expo-router Tabs' `tabBar` (bars spec § Dock,
// § Add, § Back-to-now accessory, § Scroll-edge fade): over the content,
// positioned absolutely so every tab gets it, from the back up: the fade,
// the dock with Add `space.2` after it (its face centred on the dock's
// centre line), and the accessory `space.3` above the dock while the
// focused month tab is away from the current month. Pushed routes sit on
// the root stack, above all of this. Add always opens a new expense (B3) and
// comes after the dock in the focus order.

import { corner, elevation, motion, size, space } from "@pocket/tokens";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { openAdd } from "../activity/routes";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useSessionStore } from "../session-store";
import { AddButton } from "../system/AddButton";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  accessoryFor,
  backHandlers,
  focusedTab,
  reselectHandlers,
  tabChrome,
} from "./chrome-store";
import { Dock } from "./Dock";
import {
  accessoryBottom,
  addBottom,
  DOCK_TABS,
  dockBottom,
  type TabName,
} from "./dock-geometry";

/** 09-content § Navigation and titles: the Add button's name. */
const ADD_LABEL = "Ajouter une dépense";
/** The accessory's rise: fade and 10dp up (no token; the spec's number). */
const RISE = 10;
const SPATIAL_FAST = springFor(motion.expressive.spatialFast);
const EFFECTS = springFor(motion.expressive.effectsDefault);

const isTab = (name: string): name is TabName =>
  DOCK_TABS.some((t) => t.name === name);

export function BottomChrome({
  state,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [chrome] = useSessionStore(tabChrome);
  const route = state.routes[state.index];
  const current: TabName = route && isTab(route.name) ? route.name : "index";

  useEffect(() => {
    focusedTab.set(current);
  }, [current]);
  useEffect(() => () => focusedTab.set(null), []);

  if (chrome[current].hidden) return null;
  const accessory = accessoryFor(chrome, current);

  // False when the tab didn't change (a listener prevented it): the dock,
  // which moved at the tap, goes back.
  const press = (tab: TabName): boolean => {
    const target = state.routes.find((r) => r.name === tab);
    if (!target) return false;
    const event = emitter.emit({
      type: "tabPress",
      target: target.key,
      canPreventDefault: true,
    });
    if (tab === current) reselectHandlers.call(tab);
    else if (event.defaultPrevented) return false;
    else navigateToTab(target.key);
    return true;
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <ScrollEdgeFade />
      {accessory ? (
        <Accessory
          label={accessory}
          bottom={accessoryBottom(insets.bottom)}
          onPress={() => {
            haptic("segmentTick");
            backHandlers.call(current);
          }}
        />
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.dock, { bottom: dockBottom(insets.bottom) }]}
      >
        <Dock selected={current} onPress={press} />
      </View>
      <View
        pointerEvents="box-none"
        style={[styles.add, { bottom: addBottom(insets.bottom) }]}
      >
        <AddButton label={ADD_LABEL} onPress={openAdd} />
      </View>
    </View>
  );
}

/**
 * Behind the dock, over the content: transparent at the top to the page
 * colour at 62 %, solid to the screen's bottom edge. No blur, no touches.
 */
function ScrollEdgeFade() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={styles.fade}>
      <Svg width="100%" height={size.scrollEdgeFade}>
        <Defs>
          <LinearGradient id="scrollEdgeFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.surface} stopOpacity={0} />
            <Stop offset="0.62" stopColor={colors.surface} stopOpacity={1} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width="100%"
          height={size.scrollEdgeFade}
          fill="url(#scrollEdgeFade)"
        />
      </Svg>
    </View>
  );
}

/**
 * _Revenir à décembre_ (bars spec § Back-to-now accessory): a 40dp tonal
 * pill centred on the screen, rising in on `spring.spatial.fast` (fade and
 * 10dp up) and leaving the same way; under reduced motion, the fade alone.
 */
function Accessory({
  label,
  bottom,
  onPress,
}: {
  label: string;
  bottom: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const rise = reduced ? 0 : RISE;
  const entering = (_v: EntryAnimationsValues) => {
    "worklet";
    return {
      initialValues: { opacity: 0, transform: [{ translateY: rise }] },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateY: withSpring(0, SPATIAL_FAST) }],
      },
    };
  };
  const exiting = (_v: ExitAnimationsValues) => {
    "worklet";
    return {
      initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
      animations: {
        opacity: withSpring(0, EFFECTS),
        transform: [{ translateY: withSpring(rise, SPATIAL_FAST) }],
      },
    };
  };
  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      pointerEvents="box-none"
      style={[styles.accessoryRow, { bottom }]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        // 40dp tall: 4dp more each way makes the 48dp target.
        hitSlop={(size.touchTarget - size.monthCapsule) / 2}
        android_ripple={{
          color: withOpacity(
            colors.onPrimaryContainer,
            motion.stateLayer.pressed,
          ),
          foreground: true,
        }}
        style={[styles.accessory, { backgroundColor: colors.primaryContainer }]}
      >
        <Icon
          name="undo"
          color={colors.onPrimaryContainer}
          size={size.iconDense}
        />
        <Text
          numberOfLines={1}
          style={[
            textStyle("labelLarge"),
            { color: colors.onPrimaryContainer },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: size.scrollEdgeFade,
  },
  dock: { position: "absolute", left: space[4] },
  add: { position: "absolute", right: space[4] },
  accessoryRow: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  accessory: {
    height: size.monthCapsule,
    flexDirection: "row",
    alignItems: "center",
    gap: space["1half"],
    paddingStart: space[3],
    paddingEnd: space[4],
    borderRadius: corner.full,
    overflow: "hidden",
    elevation: elevation.level1,
  },
});
