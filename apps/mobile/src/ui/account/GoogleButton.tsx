// _Continuer avec Google_: Google's own button (screens/sign-in.md § Web
// layout, § Android layout), after Google's sign-in branding rules: the
// light button in both themes (white, a neutral outline, dark text) and the
// standard "G". The G's four colours are Google's mark, not Pocket's palette:
// they can't be themed, so they live here, the only raw colours of the app
// (the lane's report asks for them as tokens). The button's own colours are
// Pocket's light neutrals, which match Google's light button.
import { corner, motion, size, space } from "@pocket/tokens";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { textStyle } from "../fonts";
import { themeFor, withOpacity } from "../theme-map";
import { ACCOUNT_COPY as C } from "./copy";

/** Google's G (Sign in with Google branding guidelines), 48 × 48. */
const G_PATHS = [
  {
    fill: "#EA4335",
    d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z",
  },
  {
    fill: "#4285F4",
    d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z",
  },
  {
    fill: "#FBBC05",
    d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z",
  },
  {
    fill: "#34A853",
    d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z",
  },
];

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
    <Pressable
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
        {busy ? (
          <ActivityIndicator size="small" color={LIGHT.onSurfaceVariant} />
        ) : (
          <Svg
            width={20}
            height={20}
            viewBox="0 0 48 48"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            {G_PATHS.map((p) => (
              <Path key={p.fill} d={p.d} fill={p.fill} />
            ))}
          </Svg>
        )}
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    minHeight: size.touchTarget,
    borderWidth: 1,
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
