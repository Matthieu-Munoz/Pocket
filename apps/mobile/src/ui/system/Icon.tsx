// Material Symbols (07-iconography) for React Native views, and as image
// sources for Compose components that take one (Expo UI `Icon`).
//
// Drawn from the font by code point (`SYMBOL_POINTS`), not through
// `SymbolView`: on Android, `SymbolView` starts every mount unloaded and
// draws an empty box until its own font check resolves, a frame or more
// later. Plan remounts its rows on a month switch (the shared-axis slide), so
// every group icon, chevron and ⋮ blinked (Phase 4, Task PF4). `useFonts`
// answers loaded at once when the font already is. A name missing from the
// table (a new one before the script ran) still goes through `SymbolView`.
import { MaterialSymbols_400Regular } from "@expo-google-fonts/material-symbols";
import { size as sizes } from "@pocket/tokens";
import { useFonts } from "expo-font";
import {
  SymbolView,
  type SymbolViewProps,
  unstable_getMaterialSymbolSourceAsync,
} from "expo-symbols";
import { useEffect, useState } from "react";
import {
  type ImageSourcePropType,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { glyphSize } from "./icon-size";
import { SYMBOL_POINTS } from "./symbol-points";

/** The family `SymbolView` uses on Android (expo-symbols' regular weight). */
const FONT = "MaterialSymbols_400Regular";

/** A Material Symbol name (the expo-symbols Android catalog). */
export type SymbolName = NonNullable<
  Exclude<SymbolViewProps["name"], string>["android"]
>;

export type IconProps = {
  name: SymbolName;
  color: string;
  /** dp; 24 by default (`size.icon`). */
  size?: number;
};

/** A decorative icon in a React Native view: the text next to it carries the meaning. */
export function Icon({ name, color, size = sizes.icon }: IconProps) {
  const { fontScale } = useWindowDimensions();
  const glyph = glyphSize(size, fontScale);
  const [loaded] = useFonts({ [FONT]: MaterialSymbols_400Regular });
  const point = SYMBOL_POINTS[name];
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {point === undefined ? (
        <SymbolView
          name={{ android: name, web: name }}
          size={glyph}
          style={{ width: size, height: size }}
          tintColor={color}
        />
      ) : loaded ? (
        // Icons keep their size at any font scale (icon-size.ts).
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: FONT,
            fontSize: size,
            lineHeight: size,
            width: size,
            height: size,
            textAlign: "center",
            includeFontPadding: false,
            color,
          }}
        >
          {String.fromCharCode(point)}
        </Text>
      ) : null}
    </View>
  );
}

/** A symbol rendered to an image, for Expo UI's `Icon` (tinted there). */
export function useSymbolSource(
  name: SymbolName,
  size: number = sizes.icon,
): ImageSourcePropType | null {
  const [source, setSource] = useState<ImageSourcePropType | null>(null);
  useEffect(() => {
    let live = true;
    unstable_getMaterialSymbolSourceAsync(name, size, "white")
      .then((image) => {
        if (live) setSource(image);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [name, size]);
  return source;
}
