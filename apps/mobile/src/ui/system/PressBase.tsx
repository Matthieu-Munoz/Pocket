// The press-down primitive (rebrand spec § Press-down behavior): a pressable
// object on a solid base offset `size.pressDepth` below it. Pressed, the object
// travels down onto the base; released, it springs back (standard fast spatial
// spring, no overshoot). The action fires on release with no delay, and
// sliding off cancels (Pressable's press retention). Reduced motion shows the
// pressed position at once. Disabled: flat, no base, no travel, no haptic.
// The touch target is layout (`minTarget`), never hitSlop: Android drops a
// touch outside a parent's box before it reads a child's hitSlop.
import type { PressVariant } from "@pocket/shared";
import { corner, motion, size } from "@pocket/tokens";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { FocusRing, useKeyboardFocus } from "./FocusRing";
import type { Haptic } from "./haptic-kinds";
import { haptic as playHaptic } from "./haptics";
import { Pressable } from "./Pressable";
import { hasBase, pressBaseColor, pressedLook, pressHaptic } from "./press";
import { StateLayer } from "./StateLayer";
import { useReducedMotion } from "./useReducedMotion";

const GLEAM = springFor(motion.expressive.effectsFast);
const PRESS_SPRING = springFor(motion.standard.spatialFast);

export type PressBaseProps = {
  variant: PressVariant;
  disabled?: boolean;
  /**
   * Held down by the app (the save key while saving): shows pressed with no
   * finger on it. Given, false too, the key comes up with the render that
   * follows the finger, which knows whether the press now holds it.
   */
  held?: boolean;
  /** Fires on release, never on press-in. */
  onPress: () => void;
  /**
   * The press-in haptic. Default: the variant's (`pressHaptic`); null for
   * none, when the action plays its own (the month keys' `SEGMENT_TICK`).
   */
  haptic?: Haptic | null;
  onLongPress?: () => void;
  /**
   * The finger let go: lifted, slid off, or taken by a list. What a hold
   * repeats stops here (06-motion-haptics § Touch reactions).
   */
  onPressOut?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  accessibilityHint?: string;
  /** More than the press, in TalkBack's own menu (Add's second action). */
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  /** Corner radius of the object and its base. Default `corner.full` (pill). */
  radius?: number;
  /** The keyboard focus ring's colour; `primary` by default. */
  focusColor?: string;
  /** The ring's corners where the object isn't a rounded rectangle. */
  focusCorners?: ViewStyle;
  /** Draws a base that isn't a rounded rectangle (the pocket Add button). */
  renderBase?: (color: string) => ReactNode;
  /** The pressed state layer's color (`StateLayer`); none when omitted. */
  stateLayer?: string;
  /**
   * The smallest the pressable may be, both ways (`size.touchTarget` for a
   * 40dp button): the object and its base are centered in it.
   */
  minTarget?: number;
  /** Layout of the whole control (target, object and the base's room). */
  style?: StyleProp<ViewStyle>;
  /** The object itself: its fill, border, padding. */
  objectStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** A custom face may follow this same travel without a second press handler. */
  faceTravel?: SharedValue<number>;
  children: ReactNode;
};

export function PressBase({
  variant,
  disabled = false,
  held,
  onPress,
  haptic,
  onLongPress,
  onPressOut,
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  radius = corner.full,
  focusColor,
  focusCorners,
  renderBase,
  stateLayer,
  style,
  objectStyle,
  minTarget,
  testID,
  children,
  faceTravel,
}: PressBaseProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const { focused, focusProps } = useKeyboardFocus();
  const at = { variant, held: held ?? false, disabled, reducedMotion };
  const look = pressedLook({ ...at, pressed });
  const baseColor = pressBaseColor(look, theme.pocket);
  const room = hasBase(variant) ? size.pressDepth : 0;

  const primary = variant === "primary" && !disabled && !reducedMotion;
  const gleam = useSharedValue(0);
  const glint = useAnimatedStyle(() => ({ opacity: gleam.value }));
  const localTravel = useSharedValue(0);
  const travel = faceTravel ?? localTravel;
  const target = useRef(0);
  const go = useCallback(
    (to: { offset: number; animate: boolean }) => {
      if (target.current === to.offset) return;
      target.current = to.offset;
      travel.value = to.animate
        ? withSpring(to.offset, PRESS_SPRING)
        : to.offset;
    },
    [travel],
  );
  useEffect(() => {
    go({ offset: look.offset, animate: look.animate });
  }, [go, look.offset, look.animate]);
  const moving = useAnimatedStyle(() => ({
    transform: [{ translateY: travel.value }],
  }));

  return (
    <Pressable
      {...focusProps}
      onPress={() => {
        if (disabled || accessibilityState?.busy) return;
        if (primary) {
          gleam.value = withSequence(
            withSpring(motion.stateLayer.pressed * 2, GLEAM),
            withSpring(0, GLEAM),
          );
        }
        onPress();
      }}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (accessibilityState?.busy) return;
        setPressed(true);
        // With the finger, not a render later.
        go(pressedLook({ ...at, pressed: true }));
        const kind = haptic === undefined ? pressHaptic(variant) : haptic;
        if (kind && !disabled) playHaptic(kind);
      }}
      onPressOut={() => {
        setPressed(false);
        if (held === undefined) go(pressedLook({ ...at, pressed: false }));
        onPressOut?.();
      }}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      accessibilityState={{ disabled, ...accessibilityState }}
      testID={testID}
      style={[
        minTarget
          ? {
              minHeight: minTarget,
              minWidth: minTarget,
              justifyContent: "center",
            }
          : null,
        style,
      ]}
    >
      <View style={{ paddingBottom: room }}>
        {baseColor ? (
          renderBase ? (
            <View
              pointerEvents="none"
              style={[styles.base, { top: size.pressDepth }]}
            >
              {renderBase(baseColor)}
            </View>
          ) : (
            <View
              pointerEvents="none"
              style={[
                styles.base,
                {
                  top: size.pressDepth,
                  borderRadius: radius,
                  backgroundColor: baseColor,
                },
              ]}
            />
          )
        ) : null}
        <Animated.View style={[{ borderRadius: radius }, objectStyle, moving]}>
          {children}
          {primary ? (
            <Animated.View
              pointerEvents="none"
              accessible={false}
              style={[
                StyleSheet.absoluteFill,
                {
                  borderRadius: radius,
                  borderColor: theme.colors.onPrimary,
                  borderWidth: size.hairline,
                },
                glint,
              ]}
            />
          ) : null}
          {stateLayer ? (
            <StateLayer
              color={stateLayer}
              pressed={pressed && !disabled}
              radius={radius}
            />
          ) : null}
        </Animated.View>
        {focused ? (
          <FocusRing
            radius={radius}
            color={focusColor}
            corners={focusCorners}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
