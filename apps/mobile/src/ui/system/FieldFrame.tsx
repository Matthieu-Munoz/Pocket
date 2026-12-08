// The anatomy every Pocket field shares (rebrand spec § Text fields): the
// label above (`labelLarge`, ink, Encre when focused), a white box with a
// visible border (`size.textField` tall at least, `corner.medium`; search is a
// pill), a 4dp halo outside the border while focused that fades in over
// `effects.fast` (under Remove animations too: it only fades, 06-motion
// § Reduced motion), then the error (icon + text, never color alone) or the
// supporting text below. The box grows with the font scale; the label wraps.
import { fieldLook } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useState } from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { type FieldColors, fieldColors, fieldPadding } from "./field-colors";
import { Icon } from "./Icon";

/** An opacity fade, which reduced motion keeps (06-motion § Reduced motion). */
const HALO_SPRING = {
  ...springFor(motion.standard.effectsFast),
  reduceMotion: ReduceMotion.Never,
};

export type FieldState = {
  focused: boolean;
  error: boolean;
  disabled: boolean;
};

export type FieldFrameProps = FieldState & {
  label: string;
  /** Adds _(facultatif)_ after the label, in pencil. */
  optional?: boolean;
  /** No visible label (the search pill): the input carries it. */
  hideLabel?: boolean;
  supportingText?: string | null;
  errorText?: string | null;
  /** `polite` by default; `assertive` only where an error must interrupt. */
  errorLiveRegion?: "polite" | "assertive";
  shape?: "field" | "pill";
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Taller box for multi-line notes. */
  minHeight?: number;
  /** Align the content to the top (notes) instead of the center. */
  alignTop?: boolean;
  boxStyle?: StyleProp<ViewStyle>;
  /** The input, or the trigger's value text; gets the resolved colors. */
  children: (colors: FieldColors) => ReactNode;
};

export function FieldFrame({
  label,
  optional = false,
  hideLabel = false,
  supportingText,
  errorText,
  errorLiveRegion = "polite",
  shape = "field",
  leading,
  trailing,
  minHeight = size.textField,
  alignTop = false,
  boxStyle,
  focused,
  error,
  disabled,
  children,
}: FieldFrameProps) {
  const theme = useTheme();
  const look = fieldLook({ focused, error, disabled });
  const c = fieldColors(look, theme);
  const radius = shape === "pill" ? corner.full : corner.medium;

  // The halo keeps its last color while it fades out.
  const [haloColor, setHaloColor] = useState(c.halo);
  if (c.halo !== null && c.halo !== haloColor) setHaloColor(c.halo);
  const haloOpacity = useSharedValue(c.halo ? 1 : 0);
  const haloOn = c.halo !== null;
  useEffect(() => {
    haloOpacity.value = withSpring(haloOn ? 1 : 0, HALO_SPRING);
  }, [haloOn, haloOpacity]);
  const haloStyle = useAnimatedStyle(() => ({ opacity: haloOpacity.value }));

  const below = errorText ?? supportingText ?? null;
  const labelStyle = textStyle("labelLarge");
  const small = textStyle("bodySmall");

  return (
    <View style={styles.root}>
      {hideLabel ? null : (
        <Text
          importantForAccessibility="no"
          style={[labelStyle, { color: c.label }]}
        >
          {label}
          {optional ? (
            <Text style={{ color: theme.pocket.pencil }}>
              {` ${COPY.field.optional}`}
            </Text>
          ) : null}
        </Text>
      )}
      <View>
        {haloColor ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.halo,
              {
                borderRadius: radius + size.focusHalo,
                borderColor: haloColor,
              },
              haloStyle,
            ]}
          />
        ) : null}
        <View
          style={[
            styles.box,
            {
              minHeight,
              borderRadius: radius,
              backgroundColor: c.fill,
              borderColor: c.border ?? undefined,
              borderWidth: c.borderWidth,
              paddingHorizontal: fieldPadding(c.borderWidth),
              alignItems: alignTop ? "flex-start" : "center",
            },
            boxStyle,
          ]}
        >
          {leading}
          <View style={styles.content}>{children(c)}</View>
          {trailing}
          {error && !disabled ? (
            <Icon name="error" size={size.icon} color={theme.colors.error} />
          ) : null}
        </View>
      </View>
      {below ? (
        <View
          accessibilityLiveRegion={errorText ? errorLiveRegion : "none"}
          style={styles.below}
        >
          {errorText ? (
            <Icon
              name="error"
              size={size.iconInline}
              color={theme.colors.error}
            />
          ) : null}
          <Text
            style={[
              small,
              styles.belowText,
              {
                color: errorText
                  ? theme.colors.error
                  : theme.colors.onSurfaceVariant,
              },
            ]}
          >
            {below}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2], alignSelf: "stretch" },
  halo: {
    position: "absolute",
    top: -size.focusHalo,
    left: -size.focusHalo,
    right: -size.focusHalo,
    bottom: -size.focusHalo,
    borderWidth: size.focusHalo,
  },
  box: { flexDirection: "row", gap: space[2] },
  content: { flex: 1, alignSelf: "stretch", justifyContent: "center" },
  below: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[1],
    paddingHorizontal: space[4],
  },
  belowText: { flexShrink: 1 },
});
