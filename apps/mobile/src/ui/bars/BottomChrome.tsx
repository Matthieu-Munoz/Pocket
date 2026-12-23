// The tabs' bottom chrome, as expo-router Tabs' `tabBar` (bars spec § Dock,
// § Add, § Back-to-now accessory, § Scroll-edge fade): over the content,
// positioned absolutely so every tab gets it, from the back up: the fade,
// the dock with Add `space.2` after it (its face centred on the dock's
// centre line), and the accessory `space.3` above the dock while the
// focused month tab is away from the current month. Pushed routes sit on
// the root stack, above all of this. Add always opens a new expense (B3) and
// comes after the dock in the focus order. Held, it offers _Tester un achat_
// wherever it stands (`PurchaseHost`, mounted here so every tab has it): the
// page pales behind, under the dock and Add. Before setup Home has no Add.

import { OBJECTS_COPY } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { openAdd, openAddAs } from "../activity/routes";
import { PurchaseHost } from "../home/PurchaseSheet";
import { beforeSetup } from "../home/purchase";
import { useSessionStore } from "../session-store";
import { AddButton } from "../system/AddButton";
import {
  type SecondAction,
  SecondActionLayers,
  testPurchase,
  useSecondAction,
} from "../system/AddButtonSecond";
import { haptic } from "../system/haptics";
import { useTheme } from "../theme";
import { BackToNowAccessory } from "./BackToNowAccessory";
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

/** What holding Add offers, top to bottom. */
function addShortcuts(test: (() => void) | null): SecondAction[] {
  const offers: SecondAction[] = [
    {
      id: "add-income",
      label: OBJECTS_COPY.addIncome,
      icon: "payments",
      onPress: () => openAddAs("income"),
    },
    {
      id: "add-transfer",
      label: OBJECTS_COPY.addTransfer,
      icon: "swap_horiz",
      onPress: () => openAddAs("transfer"),
    },
  ];
  if (test) {
    offers.push({
      id: "test-purchase",
      label: OBJECTS_COPY.test,
      icon: "shopping_bag",
      onPress: test,
    });
  }
  return offers;
}

const isTab = (name: string): name is TabName =>
  DOCK_TABS.some((t) => t.name === name);

export function BottomChrome(props: BottomTabBarProps) {
  return (
    <>
      <Chrome {...props} />
      <PurchaseHost />
    </>
  );
}

function Chrome({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [chrome] = useSessionStore(tabChrome);
  const route = state.routes[state.index];
  const current: TabName = route && isTab(route.name) ? route.name : "index";

  useEffect(() => {
    focusedTab.set(current);
  }, [current]);
  useEffect(() => () => focusedTab.set(null), []);

  const [test] = useSessionStore(testPurchase);
  const [unset] = useSessionStore(beforeSetup);
  const second = useSecondAction(useMemo(() => addShortcuts(test), [test]));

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
        <BackToNowAccessory
          label={accessory}
          bottom={accessoryBottom(insets.bottom)}
          onPress={() => {
            haptic("segmentTick");
            backHandlers.call(current);
          }}
        />
      ) : null}
      <SecondActionLayers
        state={second}
        dock={
          <View
            pointerEvents="box-none"
            style={[styles.dock, { bottom: dockBottom(insets.bottom) }]}
          >
            <Dock selected={current} onPress={press} />
          </View>
        }
        add={
          unset && current === "index" ? null : (
            <AddButton label={ADD_LABEL} onPress={openAdd} second={second} />
          )
        }
        addBox={{ bottom: addBottom(insets.bottom), right: space[4] }}
      />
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

const styles = StyleSheet.create({
  fade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: size.scrollEdgeFade,
  },
  dock: { position: "absolute", left: space[4] },
});
