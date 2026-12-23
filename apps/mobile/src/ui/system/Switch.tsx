// Pocket's switch (pocket-controls § Switch): a 52 × 32 track, Encre with a
// white thumb and a 16dp Encre check when on, outlined when off. The thumb
// grows while pressed and slides with the fast spatial spring, by transform
// (it jumps under reduced motion); its check cross-fades with effects.fast, Remove
// animations included (an opacity change, like the field halo).
// TOGGLE_ON / TOGGLE_OFF haptics. The whole row toggles. With supporting
// text it is the kit's two-line list row: 72dp, the second line right under
// the label; when that line is a target of its own, the label sits on the
// row's foot, right above it (FO-20).
import { corner, motion, size, space, type } from "@pocket/tokens";
import { useContext, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { fadeFor, springFor } from "../motion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { InlineFields } from "./FieldFrame";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { RingPressable } from "./RingPressable";
import {
  SWITCH_TRACK_HEIGHT,
  switchHaptic,
  switchIcon,
  switchLook,
  switchThumb,
} from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const THUMB_SPRING = springFor(motion.expressive.spatialFast);
/** An opacity fade, which reduced motion keeps (06-motion § Reduced motion). */
const ICON_FADE = fadeFor(motion.expressive.effectsFast);
/** The thumb is laid out once, as large as it gets, and drawn smaller. */
const THUMB = size.switchThumbPressed;

export type SwitchProps = {
  label: string;
  supportingText?: string;
  /**
   * Its second line is the next row, a target of its own (a reminder's
   * time, D10): the label sits at the row's foot, right above it, as a
   * two-line row's (FO-20).
   */
  secondBelow?: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /**
   * Among a form's outlined fields: no side padding, so its label starts on
   * the fields' labels' edge (AP-08). No hairline: that is the inline rows'.
   */
  flush?: boolean;
  testID?: string;
};

export function Switch({
  label,
  supportingText,
  secondBelow = false,
  checked,
  onChange,
  disabled = false,
  flush = false,
  testID,
}: SwitchProps) {
  const theme = useTheme();
  // Among a form's inline fields: on their edge, under their hairline.
  const inline = useContext(InlineFields);
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const look = switchLook(checked, disabled, theme);
  const thumb = switchThumb(checked, pressed && !disabled);
  // The check keeps its last colour while it fades out.
  const [lastTint, setLastTint] = useState(look.icon ?? look.thumb);
  const icon = switchIcon(look, lastTint);
  if (icon.tint !== lastTint) setLastTint(icon.tint);
  const iconOpacity = useSharedValue(icon.opacity);
  useEffect(() => {
    iconOpacity.value = withSpring(icon.opacity, ICON_FADE);
  }, [icon.opacity, iconOpacity]);
  const iconStyle = useAnimatedStyle(() => ({ opacity: iconOpacity.value }));

  // One colour clock keeps the border, track and thumb in phase even
  // if the toggle is reversed before the size spring settles.
  const off = switchLook(false, disabled, theme);
  const on = switchLook(true, disabled, theme);
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      iconOpacity.value,
      [0, 1],
      [off.track, on.track],
    ),
    borderColor: interpolateColor(
      iconOpacity.value,
      [0, 1],
      [off.trackBorder ?? off.track, on.trackBorder ?? on.track],
    ),
  }));

  const at = thumb.left + thumb.size / 2 - THUMB / 2;
  const scale = thumb.size / THUMB;
  const x = useSharedValue(at);
  const grown = useSharedValue(scale);
  useEffect(() => {
    const go = (v: number) => (reducedMotion ? v : withSpring(v, THUMB_SPRING));
    x.value = go(at);
    grown.value = go(scale);
  }, [at, scale, reducedMotion, x, grown]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      iconOpacity.value,
      [0, 1],
      [off.thumb, on.thumb],
    ),
    transform: [{ scale: grown.value }],
  }));

  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;

  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      onPress={() => {
        haptic(switchHaptic(!checked));
        onChange(!checked);
      }}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={supportingText}
      accessibilityState={{ checked, disabled }}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      testID={testID}
      style={[
        styles.row,
        // Two lines: the kit's two-line list row (FO-20).
        supportingText ? styles.twoLine : null,
        secondBelow ? styles.secondBelow : null,
        flush && styles.flush,
        inline && [styles.inline, { borderTopColor: theme.pocket.divider }],
      ]}
    >
      <View style={styles.text}>
        <Text style={[textStyle("bodyLarge"), { color: text }]}>{label}</Text>
        {supportingText ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {supportingText}
          </Text>
        ) : null}
      </View>
      <Animated.View
        style={[styles.track, secondBelow && styles.onLabel, trackStyle]}
      >
        <Animated.View style={[styles.thumb, slide]}>
          <Animated.View style={[styles.disc, thumbStyle]} />
          <Animated.View style={iconStyle}>
            <Icon name="check" size={size.switchIcon} color={icon.tint} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.touchTarget,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
  },
  twoLine: { minHeight: size.listTwoLine },
  // The label on the row's foot, its second line the next row's first.
  secondBelow: { alignItems: "flex-end", paddingBottom: 0 },
  // The track centred on the label's line.
  onLabel: {
    marginBottom: (type.bodyLarge.lineHeight - SWITCH_TRACK_HEIGHT) / 2,
  },
  flush: { paddingHorizontal: 0 },
  inline: { paddingHorizontal: 0, borderTopWidth: StyleSheet.hairlineWidth },
  // The label wraps: it shrinks from no minimum width (a bare `flex: 1`
  // kept its one-line width at 200 % and pushed the track off the screen).
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  track: {
    flexShrink: 0,
    width: size.switchTrackWidth,
    height: SWITCH_TRACK_HEIGHT,
    borderRadius: corner.full,
    borderWidth: size.selectionOutline,
  },
  // Positioned inside the 2dp border: offsets are from the track's outer edge.
  thumb: {
    position: "absolute",
    top: (SWITCH_TRACK_HEIGHT - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    marginLeft: -size.selectionOutline,
    marginTop: -size.selectionOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  disc: { ...StyleSheet.absoluteFill, borderRadius: corner.full },
});
