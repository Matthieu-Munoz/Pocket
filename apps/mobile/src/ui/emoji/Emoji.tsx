// An emoji as Pocket draws it (quick add § Emoji): the Fluent 3D image
// bundled under its `emojiFile` (96 × 96 WebP, `assets/emoji/`), in a
// `size` × `size` box. An emoji the pack has no image for (a row from before,
// a cache older than the set) falls back to the system font in the same box,
// so it still shows. The stored value never changes: this only draws it.
// Decorative: the row or button around it says what it is.
import { emojiFile } from "@pocket/shared";
import { Image } from "expo-image";
import { Text } from "react-native";
import { FLUENT } from "./fluent";

export function Emoji({ emoji, size }: { emoji: string; size: number }) {
  const source = FLUENT[emojiFile(emoji)];
  if (source === undefined) {
    // The glyph a little under its box, as the icon font draws its symbols;
    // the box doesn't grow with the font scale.
    return (
      <Text
        accessible={false}
        importantForAccessibility="no"
        allowFontScaling={false}
        style={{
          width: size,
          fontSize: size - 4,
          lineHeight: size,
          textAlign: "center",
          includeFontPadding: false,
        }}
      >
        {emoji}
      </Text>
    );
  }
  return (
    <Image
      source={source}
      accessible={false}
      importantForAccessibility="no"
      contentFit="contain"
      style={{ width: size, height: size }}
    />
  );
}
