// A Material Symbol drawn from the font in its outlined (FILL 0) or filled
// (FILL 1) style, weight 500 (07-iconography). `SymbolView` (Icon.tsx) has
// no fill axis on Android, and the dock's selected tab and the closed
// month's `task_alt` need the filled glyph. The fill crosses over on
// `spring.effects.default`. Decorative: the control carries the name.
import {
  MaterialSymbols_500Medium,
  MaterialSymbols_500Medium_Filled,
} from "@expo-google-fonts/material-symbols";
import { motion, size as sizes } from "@pocket/tokens";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";

/** The code points of the glyphs drawn this way (the font's own). */
export const GLYPHS = {
  home: 0xe88a,
  receipt_long: 0xef6e,
  edit_note: 0xe745,
  account_balance_wallet: 0xe850,
  task_alt: 0xe2e6,
} as const;
export type GlyphName = keyof typeof GLYPHS;

const OUTLINED = "MaterialSymbols_500Medium";
const FILLED = "MaterialSymbols_500Medium_Filled";
/** Colour, not movement: it plays under reduced motion too. */
const FILL = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

export function Glyph({
  name,
  color,
  filledColor = color,
  filled,
  size = sizes.icon,
}: {
  name: GlyphName;
  color: string;
  /** The filled glyph's own colour, which crosses over with it. */
  filledColor?: string;
  filled: boolean;
  size?: number;
}) {
  const [loaded] = useFonts({
    [OUTLINED]: MaterialSymbols_500Medium,
    [FILLED]: MaterialSymbols_500Medium_Filled,
  });
  const fill = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(filled ? 1 : 0, FILL);
  }, [filled, fill]);
  const filledStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const outlinedStyle = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const char = String.fromCharCode(GLYPHS[name]);
  const text = {
    fontSize: size,
    lineHeight: size,
    width: size,
    height: size,
    color,
    textAlign: "center" as const,
  };
  return (
    <View
      style={{ width: size, height: size }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {loaded ? (
        <>
          <Animated.Text
            allowFontScaling={false}
            style={[
              styles.layer,
              text,
              { fontFamily: OUTLINED },
              outlinedStyle,
            ]}
          >
            {char}
          </Animated.Text>
          <Animated.Text
            allowFontScaling={false}
            style={[
              styles.layer,
              text,
              { fontFamily: FILLED, color: filledColor },
              filledStyle,
            ]}
          >
            {char}
          </Animated.Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", top: 0, left: 0, includeFontPadding: false },
});
