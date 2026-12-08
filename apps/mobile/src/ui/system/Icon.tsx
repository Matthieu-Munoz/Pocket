// Material Symbols (07-iconography) for React Native views, and as image
// sources for Compose components that take one (Expo UI `Icon`).
import { size as sizes } from "@pocket/tokens";
import {
  SymbolView,
  type SymbolViewProps,
  unstable_getMaterialSymbolSourceAsync,
} from "expo-symbols";
import { useEffect, useState } from "react";
import {
  type ImageSourcePropType,
  useWindowDimensions,
  View,
} from "react-native";
import { glyphSize } from "./icon-size";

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
      <SymbolView
        name={{ android: name, web: name }}
        size={glyph}
        style={{ width: size, height: size }}
        tintColor={color}
      />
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
