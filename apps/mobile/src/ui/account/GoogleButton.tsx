// _Continuer avec Google_: Google's own button (screens/sign-in.md § Web
// layout, § Android layout), after Google's sign-in branding rules: the
// light button in both themes (white, a neutral outline, dark text) and the
// standard "G" (google-mark.ts), in the `google` token group: Google's
// mark, not Pocket's palette, so never themed. The button's own colours are
// Pocket's light neutrals, which match Google's light button.
import { corner, motion, size, space } from "@pocket/tokens";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { textStyle } from "../fonts";
import { CrossFade } from "../system/CrossFade";
import { RingPressable } from "../system/RingPressable";
import { themeFor, withOpacity } from "../theme-map";
import { ACCOUNT_COPY as C } from "./copy";
import { G_PATHS } from "./google-mark";

/** Google's button stays light in the dark theme (sign-in.md § Android layout). */
const LIGHT = themeFor("light").colors;

export function GoogleButton({
  onPress,
  busy = false,
  testID,
}: {
  onPress: () => void;
  /** On return from Google's sheet: disabled until the session is set. */
  busy?: boolean;
  testID?: string;
}) {
  return (
    <RingPressable
      ring={{ radius: corner.full, color: LIGHT.primary, inside: true }}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={C.google}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(LIGHT.onSurface, motion.stateLayer.pressed),
        foreground: true,
      }}
      style={[
        styles.button,
        {
          backgroundColor: LIGHT.surfaceContainerLowest,
          borderColor: LIGHT.outline,
        },
      ]}
    >
      <View style={styles.content}>
        <CrossFade quiet value={busy ? "busy" : "mark"}>
          {busy ? (
            <ActivityIndicator size="small" color={LIGHT.onSurfaceVariant} />
          ) : (
            <Svg
              width={size.iconDense}
              height={size.iconDense}
              viewBox="0 0 48 48"
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              {G_PATHS.map((p) => (
                <Path key={p.fill} d={p.d} fill={p.fill} />
              ))}
            </Svg>
          )}
        </CrossFade>
        <Text
          style={[
            textStyle("labelLarge"),
            styles.label,
            { color: LIGHT.onSurface },
          ]}
        >
          {C.google}
        </Text>
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    minHeight: size.touchTarget,
    borderWidth: size.hairline,
    borderRadius: corner.full,
    overflow: "hidden",
    justifyContent: "center",
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
  },
  label: { flexShrink: 1, textAlign: "center" },
});
