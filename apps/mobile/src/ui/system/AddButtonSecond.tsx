// What else Add can do (pocket-objects § Add's shortcuts,
// `navigation.add.second-action`): hold Add and pills rise over it, slide
// onto one and lift, or lift and tap it. A tap elsewhere and Back put them
// away. TalkBack has them in Add's own menu. The pills are drawn over the
// page, not in the button: Android drops a touch outside a parent's box.
import { corner, motion, objectType, size, space } from "@pocket/tokens";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  BackHandler,
  type GestureResponderEvent,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { textFamily, textStyle } from "../fonts";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { sessionStore } from "../session-store";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { type Frame, holdOnAdd } from "./add-button-hold";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { Pressable } from "./Pressable";
import { RingPressable } from "./RingPressable";
import { SelectedLayer } from "./SelectedLayer";
import { useReducedMotion } from "./useReducedMotion";

export type SecondAction = {
  /** Names it in Add's TalkBack menu. */
  id: string;
  /** _Revenu_, _Virement_, _Tester un achat_. */
  label: string;
  icon: SymbolName;
  onPress: () => void;
};

export type SecondActionState = {
  /** Top to bottom: the last one stands next to Add. */
  offers: readonly SecondAction[];
  /** Offered: the pills show. */
  up: boolean;
  /** The one under the finger. */
  hot: number | null;
  hide: () => void;
  choose: (index: number) => void;
  /** Add's own press: not the release of a hold. */
  press: (add: () => void) => void;
  /** For `AddButton`: the finger, followed past the button. */
  touch: {
    onTouchStart: (e: GestureResponderEvent) => void;
    onTouchMove: (e: GestureResponderEvent) => void;
    onTouchEnd: (e: GestureResponderEvent) => void;
    onTouchCancel: () => void;
  };
  actions: readonly AccessibilityActionInfo[];
  onAction: (e: AccessibilityActionEvent) => void;
  pill: (index: number) => (view: HostInstance | null) => void;
};

/**
 * What _Tester un achat_ opens, registered by the screen that has its sheet
 * and cleared when it goes. With none, Add doesn't offer it.
 */
export const testPurchase = sessionStore<(() => void) | null>(null);

/**
 * The state `AddButton` and its pills share; null with nothing to offer.
 * Pass the same list while its offers don't change.
 */
export function useSecondAction(
  offers: readonly SecondAction[],
): SecondActionState | null {
  const [up, setUp] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const pills = useRef<(HostInstance | null)[]>([]);
  const run = useRef(offers);
  useEffect(() => {
    run.current = offers;
  }, [offers]);
  const hide = useCallback(() => {
    setUp(false);
    setHot(null);
  }, []);
  const choose = useCallback(
    (index: number) => {
      hide();
      run.current[index]?.onPress();
    },
    [hide],
  );
  const [hold] = useState(() =>
    holdOnAdd({
      show: () => {
        haptic("longPress");
        setUp(true);
      },
      hide,
      hot: setHot,
      choose,
      frames: (): (Frame | null)[] =>
        run.current.map(
          (_, i) => pills.current[i]?.getBoundingClientRect?.() ?? null,
        ),
    }),
  );
  useEffect(() => () => hold.cancel(), [hold]);
  const offered = offers.length > 0;
  useEffect(() => {
    if (!offered) hide();
  }, [offered, hide]);
  useEffect(() => {
    if (!up) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      hide();
      return true;
    });
    return () => sub.remove();
  }, [up, hide]);
  return useMemo(() => {
    if (offers.length === 0) return null;
    const at = (e: GestureResponderEvent) => ({
      x: e.nativeEvent.pageX,
      y: e.nativeEvent.pageY,
    });
    return {
      offers,
      up,
      hot,
      hide,
      choose,
      press: (add) => {
        if (hold.held()) return;
        hide();
        add();
      },
      touch: {
        onTouchStart: (e) => hold.start(at(e), e.nativeEvent.touches.length),
        onTouchMove: (e) => hold.move(at(e), e.nativeEvent.touches.length),
        onTouchEnd: () => hold.end(),
        onTouchCancel: () => hold.cancel(),
      },
      actions: offers.map((o) => ({ name: o.id, label: o.label })),
      onAction: (e) => {
        const index = offers.findIndex(
          (o) => o.id === e.nativeEvent.actionName,
        );
        if (index >= 0) choose(index);
      },
      pill: (index) => (view) => {
        pills.current[index] = view;
      },
    };
  }, [offers, up, hot, hide, choose, hold]);
}

const RISE = springFor(motion.expressive.spatialFast);
const FADE = fadeFor(motion.expressive.effectsFast);

/** 0 to 1 as the pills are offered, and whether anything of them still shows. */
function useOffer(up: boolean) {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(up);
  const rise = useSharedValue(0);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (up) {
      setDrawn(true);
      rise.value = reduced ? 1 : withSpring(1, RISE);
      fade.value = withSpring(1, FADE);
      return;
    }
    if (!reduced) rise.value = withTiming(0, EXIT);
    fade.value = withTiming(0, EXIT_FADE);
    const timer = setTimeout(() => setDrawn(false), EXIT.duration);
    return () => clearTimeout(timer);
  }, [up, reduced, rise, fade]);
  return { drawn: up || drawn, rise, fade };
}

/** The page, behind, at a quarter of itself. Under the dock and Add. */
export function SecondActionVeil({ state }: { state: SecondActionState }) {
  const { colors } = useTheme();
  const { drawn, fade } = useOffer(state.up);
  const style = useAnimatedStyle(() => ({ opacity: 0.74 * fade.value }));
  if (!drawn) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.surface },
        style,
      ]}
    />
  );
}

/**
 * Over the dock, under Add: a tap anywhere else puts the pills away and does
 * nothing more. TalkBack uses Back, or a pill.
 */
export function SecondActionCatcher({ state }: { state: SecondActionState }) {
  if (!state.up) return null;
  return (
    <Pressable
      accessible={false}
      importantForAccessibility="no"
      testID="second-action-away"
      onPress={state.hide}
      style={StyleSheet.absoluteFill}
    />
  );
}

/**
 * The pills, as wide as the widest, `space.5` over Add and their end edges in
 * line with it. They rise together.
 */
export function SecondActionPills({ state }: { state: SecondActionState }) {
  const { drawn, rise, fade } = useOffer(state.up);
  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: motion.offset.snackbar * (1 - rise.value) }],
  }));
  if (!drawn) return null;
  return (
    <Animated.View
      pointerEvents={state.up ? "box-none" : "none"}
      style={[styles.pills, style]}
    >
      {state.offers.map((offer, index) => (
        <Pill key={offer.id} state={state} offer={offer} index={index} />
      ))}
    </Animated.View>
  );
}

function Pill({
  state,
  offer,
  index,
}: {
  state: SecondActionState;
  offer: SecondAction;
  index: number;
}) {
  const theme = useTheme();
  const { colors, pocket, highContrast } = theme;
  const [pressed, setPressed] = useState(false);
  const filled = state.hot === index || pressed;
  const content = filled ? colors.onPrimary : colors.primary;
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: pocket.slip,
          boxShadow: `0 8px 24px -6px ${withOpacity(colors.shadow, theme.dark ? 0.67 : 0.3)}`,
        },
        highContrast && {
          borderWidth: size.fieldBorder,
          borderColor: pocket.pencilLine,
        },
      ]}
    >
      <SelectedLayer
        on={filled}
        style={[styles.pill, { backgroundColor: colors.primary }]}
      />
      <RingPressable
        ref={state.pill(index)}
        // The pill draws its own pressed fill.
        layer={false}
        ring={{ radius: corner.slip }}
        accessibilityRole="button"
        accessibilityLabel={offer.label}
        onPress={() => state.choose(index)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={styles.target}
      >
        <Icon name={offer.icon} size={ICON} color={content} />
        <Text
          style={[textStyle("titleMedium"), styles.label, { color: content }]}
        >
          {offer.label}
        </Text>
      </RingPressable>
    </View>
  );
}

/**
 * Add, what it stands on (the dock) and what a hold offers, one over the
 * other: the veil, the dock, the catcher, Add, the pills. Fills its parent.
 */
export function SecondActionLayers({
  state,
  dock,
  add,
  addBox,
}: {
  state: SecondActionState | null;
  dock?: ReactNode;
  add: ReactNode;
  /** Where Add is: from the bottom and the end. */
  addBox: { bottom: number; right: number };
}) {
  return (
    <>
      {state ? <SecondActionVeil state={state} /> : null}
      {dock}
      {state ? <SecondActionCatcher state={state} /> : null}
      <View pointerEvents="box-none" style={[styles.at, addBox]}>
        {add}
      </View>
      {state ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.at,
            { right: addBox.right, bottom: addBox.bottom + OVER_ADD },
          ]}
        >
          <SecondActionPills state={state} />
        </View>
      ) : null}
    </>
  );
}

const ICON = 22;
/** Add, its base and the room over it. */
const OVER_ADD = size.fab + size.pressDepth + space[5];

const styles = StyleSheet.create({
  at: { position: "absolute", maxWidth: "90%" },
  pills: { gap: space[2] },
  pill: { borderRadius: corner.slip },
  target: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2] + space.half,
    minHeight: size.secondAction,
    paddingLeft: space[4],
    paddingRight: space[5],
  },
  label: { flexShrink: 1, fontFamily: textFamily(objectType.label.fontWeight) },
});
