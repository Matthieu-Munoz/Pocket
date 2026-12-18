// The × that leaves a reading in a pocket (_Tout afficher_, _Revenir à la vue
// d’ensemble_), as web's `pocket-close`: the kit's icon button on the line of
// the pocket's label, its drawn edge on the content's end, where the bar or
// the chart under it ends (FX-07). The 48dp target runs past both and takes
// no height from the row, so the figure stays where it is without it.
import { size, space, type } from "@pocket/tokens";
import { useWindowDimensions, View } from "react-native";
import { IconButton } from "../system/IconButton";

/** The glyph's own room: `close` is drawn 14 wide in its 24dp box. */
const GLYPH_INSET = space[1] + size.hairline;
const END = (size.touchTarget - size.icon) / 2 + GLYPH_INSET;

export function PocketClose({
  label,
  color,
  onPress,
  testID,
}: {
  label: string;
  /** The pocket's own ink. */
  color: string;
  onPress: () => void;
  testID?: string;
}) {
  // Centred on the label's first line, at any text size.
  const line = type.titleMedium.lineHeight * useWindowDimensions().fontScale;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        marginTop: (line - size.touchTarget) / 2,
        marginBottom: (line - size.touchTarget) / 2,
        marginEnd: -END,
      }}
    >
      <IconButton
        icon="close"
        color={color}
        label={label}
        onPress={onPress}
        testID={testID}
      />
    </View>
  );
}
