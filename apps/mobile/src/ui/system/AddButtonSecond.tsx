// The second thing Add can do (pocket-objects § Second action,
// `navigation.add.second-action`): hold Add and a pill rises over it, slide
// onto it and lift, or lift and tap it. A tap elsewhere and Back put it away.
// TalkBack has it in Add's own menu. The pill is drawn over the page, not in
// the button: Android drops a touch outside a parent's box.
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { textFamily, textStyle } from "../fonts";
import { springFor } from "../motion";
import { sessionStore } from "../session-store";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { type Frame, holdOnAdd } from "./add-button-hold";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { Pressable } from "./Pressable";
import { RingPressable } from "./RingPressable";
import { useReducedMotion } from "./useReducedMotion";

export type SecondAction = {
  /** _Tester un achat_. */
  label: string;
  icon: SymbolName;
  onPress: () => void;
};

export type SecondActionState = {
  action: SecondAction;
  /** Offered: the pill shows. */
  up: boolean;
  /** Under the finger. */
  hot: boolean;
  hide: () => void;
  choose: () => void;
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
  pill: (view: HostInstance | null) => void;
};

/**
 * What _Tester un achat_ opens, registered by the screen that has its sheet
 * and cleared when it goes. With none, Add has no second action.
 */
export const testPurchase = sessionStore<(() => void) | null>(null);

const TEST = "second-action";

/** The state `AddButton` and `SecondAction` share; null without an action. */
export function useSecondAction(
  action: SecondAction | null,
): SecondActionState | null {
  const [up, setUp] = useState(false);
  const [hot, setHot] = useState(false);
  const pill = useRef<HostInstance | null>(null);
  const run = useRef(action?.onPress);
  useEffect(() => {
    run.current = action?.onPress;
  }, [action]);
  const hide = useCallback(() => {
    setUp(false);
    setHot(false);
  }, []);
  const choose = useCallback(() => {
    hide();
    run.current?.();
  }, [hide]);
  const [hold] = useState(() =>
    holdOnAdd({
      show: () => {
        haptic("longPress");
        setUp(true);
      },
      hide,
      hot: setHot,
      choose,
      frame: (): Frame | null =>
        pill.current?.getBoundingClientRect?.() ?? null,
    }),
  );
  useEffect(() => () => hold.cancel(), [hold]);
  const offered = action !== null;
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
    if (!action) return null;
    const at = (e: GestureResponderEvent) => ({
      x: e.nativeEvent.pageX,
      y: e.nativeEvent.pageY,
    });
    return {
      action,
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
      actions: [{ name: TEST, label: action.label }],
      onAction: (e) => {
        if (e.nativeEvent.actionName === TEST) choose();
      },
      pill: (view) => {
        pill.current = view;
      },
    };
  }, [action, up, hot, hide, choose, hold]);
}

const RISE = springFor(motion.expressive.spatialFast);
const FADE = springFor(motion.expressive.effectsFast);
const LEAVE = {
  duration: motion.web.exit.duration,
  easing: Easing.bezier(0.3, 0, 0.8, 0.15),
};

/** 0 to 1 as the pill is offered, and whether anything of it still shows. */
function useOffer(up: boolean) {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(up);
  const rise = useSharedValue(0);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (up) {
      setDrawn(true);
      rise.value = reduced ? 1 : withSpring(1, RISE);
      fade.value = reduced ? 1 : withSpring(1, FADE);
      return;
    }
    rise.value = reduced ? 0 : withTiming(0, LEAVE);
    fade.value = reduced ? 0 : withTiming(0, LEAVE);
    const timer = setTimeout(
      () => setDrawn(false),
      reduced ? 0 : LEAVE.duration,
    );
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
 * Over the dock, under Add: a tap anywhere else puts the pill away and does
 * nothing more. TalkBack uses Back, or the pill.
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

/** The pill, `space.5` over Add, their end edges in line. */
export function SecondActionPill({ state }: { state: SecondActionState }) {
  const theme = useTheme();
  const { colors, pocket, highContrast } = theme;
  const { drawn, rise, fade } = useOffer(state.up);
  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: motion.offset.snackbar * (1 - rise.value) }],
  }));
  const [pressed, setPressed] = useState(false);
  if (!drawn) return null;
  const filled = state.hot || pressed;
  const content = filled ? colors.onPrimary : colors.primary;
  return (
    <Animated.View
      pointerEvents={state.up ? "auto" : "none"}
      style={[
        styles.pill,
        {
          backgroundColor: filled ? colors.primary : pocket.slip,
          boxShadow: `0 8px 24px -6px ${withOpacity(colors.shadow, theme.dark ? 0.67 : 0.3)}`,
        },
        highContrast && {
          borderWidth: size.fieldBorder,
          borderColor: pocket.pencilLine,
        },
        style,
      ]}
    >
      <RingPressable
        ref={state.pill}
        ring={{ radius: corner.slip }}
        accessibilityRole="button"
        accessibilityLabel={state.action.label}
        onPress={state.choose}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={styles.target}
      >
        <Icon name={state.action.icon} size={ICON} color={content} />
        <Text
          style={[textStyle("titleMedium"), styles.label, { color: content }]}
        >
          {state.action.label}
        </Text>
      </RingPressable>
    </Animated.View>
  );
}

/**
 * Add, what it stands on (the dock) and its second action, one over the
 * other: the veil, the dock, the catcher, Add, the pill. Fills its parent.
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
          <SecondActionPill state={state} />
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
