// The anatomy every Pocket field shares (pocket-controls § Text field
// family): the label above (`labelLarge`, ink, Encre when focused), a white
// box with a visible border (`size.textField` tall at least, `corner.medium`;
// search is a pill), a 4dp halo outside the border while focused, then the
// error (icon + text, never color alone) or the supporting text `space.1`
// below, aligned with the label. On focus the border thickens 1.5 → 2 and
// turns primary, the halo fades in and the label turns primary, all on
// `effects.fast` (06-motion § Touch reactions, Text field); Remove animations
// keeps them (colour, width and opacity only). What comes under the field
// opens its height (`Reveal`). The box grows with the font
// scale; the label wraps.
import { fieldLook } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { COPY } from "../copy";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { fadeFor } from "../motion";
import { MoneyInText } from "../pocket/MoneyInText";
import { useTheme } from "../theme";
import { CrossFade } from "./CrossFade";
import { Fade } from "./Fade";
import { FocusLine } from "./FocusLine";
import { type FieldColors, fieldColors, fieldPadding } from "./field-colors";
import { Icon } from "./Icon";
import { Reveal } from "./Reveal";

/** Colour, width and opacity changes, which reduced motion keeps (06-motion § Reduced motion). */
const FIELD_SPRING = fadeFor(motion.standard.effectsFast);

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
  /**
   * The amount at the end of a row that shows its name (onboarding design
   * § Setup): a short box, the label said only, an error's icon under it.
   */
  inRow?: boolean;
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

/** Inline settings rows still use the same controls, menu, validation and focus targets. */
export const InlineFields = createContext(false);
/** An inline row's label share, beside its value. */
const INLINE_LABEL = "32%";
/** The locked in-row box: 130 × 46, 12 to its text. */
const IN_ROW = {
  width: 130,
  height: size.spendingBar,
  inset: space[4] - space[3],
};

export function FieldFrame({
  label,
  optional = false,
  hideLabel = false,
  inRow = false,
  supportingText,
  errorText,
  errorLiveRegion = "polite",
  shape = "field",
  leading,
  trailing,
  minHeight = inRow ? IN_ROW.height : size.textField,
  alignTop = false,
  boxStyle,
  focused,
  error,
  disabled,
  children,
}: FieldFrameProps) {
  const theme = useTheme();
  const inline = useContext(InlineFields);
  // From 130 % an inline row's label sits over its value (as FieldRow).
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const look = fieldLook({ focused, error, disabled });
  const c = fieldColors(look, theme);
  const radius = shape === "pill" ? corner.full : corner.medium;

  // The halo keeps its last color while it fades out.
  const [haloColor, setHaloColor] = useState(c.halo);
  if (c.halo !== null && c.halo !== haloColor) setHaloColor(c.halo);
  const haloOpacity = useSharedValue(c.halo ? 1 : 0);
  const haloOn = c.halo !== null;
  useEffect(() => {
    haloOpacity.value = withSpring(haloOn ? 1 : 0, FIELD_SPRING);
  }, [haloOn, haloOpacity]);
  const haloStyle = useAnimatedStyle(() => ({ opacity: haloOpacity.value }));

  // Border colour and width, and the label's colour, follow the state.
  const borderTarget = c.border ?? c.fill;
  const borderColor = useSharedValue(borderTarget);
  const borderWidth = useSharedValue<number>(c.borderWidth);
  const labelColor = useSharedValue(c.label);
  useEffect(() => {
    borderColor.value = withSpring(borderTarget, FIELD_SPRING);
  }, [borderTarget, borderColor]);
  useEffect(() => {
    borderWidth.value = withSpring(c.borderWidth, FIELD_SPRING);
  }, [c.borderWidth, borderWidth]);
  useEffect(() => {
    labelColor.value = withSpring(c.label, FIELD_SPRING);
  }, [c.label, labelColor]);
  const inset = inRow ? IN_ROW.inset : 0;
  const boxAnimated = useAnimatedStyle(() => ({
    borderColor: borderColor.value,
    borderWidth: borderWidth.value,
    // The text stays still while the border thickens.
    paddingHorizontal: fieldPadding(borderWidth.value) - inset,
  }));
  const labelAnimated = useAnimatedStyle(() => ({ color: labelColor.value }));

  const below = errorText ?? supportingText ?? null;
  const labelStyle = textStyle("labelLarge");
  const small = textStyle("bodySmall");

  if (inline) {
    const value = (
      <>
        {leading}
        <View style={styles.content}>
          {children({ ...c, fill: theme.colors.surface })}
        </View>
        {trailing}
      </>
    );
    return (
      <View>
        <View
          style={[
            styles.inline,
            { borderColor: theme.pocket.divider },
            stacked && styles.inlineStacked,
          ]}
        >
          <Text
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[
              textStyle("bodyLarge"),
              styles.inlineLabel,
              {
                width: stacked ? "100%" : INLINE_LABEL,
                color: theme.pocket.pencil,
              },
            ]}
          >
            {label}
          </Text>
          {stacked ? <View style={styles.inlineValue}>{value}</View> : value}
          <FocusLine
            height={space.half}
            color={
              error ? theme.colors.error : focused ? theme.pocket.action : null
            }
          />
        </View>
        <Reveal open={Boolean(below)}>
          <MoneyInText
            accessibilityLiveRegion={errorText ? errorLiveRegion : "none"}
            style={[
              small,
              { color: error ? theme.colors.error : theme.pocket.pencil },
            ]}
          >
            {below ?? ""}
          </MoneyInText>
        </Reveal>
      </View>
    );
  }
  return (
    <View
      style={
        inRow ? { width: IN_ROW.width * Math.max(1, fontScale) } : styles.root
      }
    >
      {hideLabel || inRow ? null : (
        // The control says the label: no stop of its own. `no` alone left
        // the Text focusable, a TalkBack stop (MP-P3).
        <Animated.Text
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[labelStyle, styles.label, labelAnimated]}
        >
          {label}
          {optional ? (
            <Text style={{ color: theme.pocket.pencil }}>
              {` ${COPY.field.optional}`}
            </Text>
          ) : null}
        </Animated.Text>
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
        <Animated.View
          style={[
            styles.box,
            {
              minHeight,
              borderRadius: radius,
              backgroundColor: c.fill,
              alignItems: alignTop ? "flex-start" : "center",
            },
            boxAnimated,
            boxStyle,
          ]}
        >
          {leading}
          <View style={styles.content}>{children(c)}</View>
          {trailing}
          <Fade shown={error && !disabled && !inRow}>
            <Icon name="error" size={size.icon} color={theme.colors.error} />
          </Fade>
        </Animated.View>
      </View>
      <Reveal open={Boolean(below)}>
        <View
          accessibilityLiveRegion={errorText ? errorLiveRegion : "none"}
          // The supporting line is the control's hint already: no stop of
          // its own. An error stays reachable (MP-P3).
          importantForAccessibility={errorText ? "auto" : "no-hide-descendants"}
          style={styles.below}
        >
          {/* An error takes the helper's place, or another error's: one fades
              as the other comes. */}
          <CrossFade quiet value={below ?? ""}>
            <View style={styles.belowLine}>
              {errorText ? (
                <Icon
                  name="error"
                  size={size.iconInline}
                  color={theme.colors.error}
                />
              ) : null}
              <MoneyInText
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
                {below ?? ""}
              </MoneyInText>
            </View>
          </CrossFade>
        </View>
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: "stretch" },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.textField,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inlineStacked: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingVertical: space[2],
  },
  inlineLabel: { paddingEnd: space["1half"] },
  inlineValue: { flexDirection: "row", alignItems: "center" },
  label: { marginBottom: space[2] },
  halo: {
    position: "absolute",
    top: -size.focusHalo,
    left: -size.focusHalo,
    right: -size.focusHalo,
    bottom: -size.focusHalo,
    borderWidth: size.focusHalo,
  },
  box: { flexDirection: "row", gap: space[2] },
  // The value shrinks from no minimum width and wraps (a bare `flex: 1` kept
  // its one-line width at 200 % and pushed the trailing icon out of the box).
  content: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  below: { marginTop: space[1] },
  belowLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[1],
  },
  belowText: { flexShrink: 1 },
});
