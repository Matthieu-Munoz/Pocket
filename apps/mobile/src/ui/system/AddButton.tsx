// The Add button (rebrand spec § Buttons, Add): the app icon as a button. An
// Encre pocket with the Surligneur bar across its top and a white `add`
// symbol, `size.fab` square, on a pocket-shaped base it presses down into.
import { size } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { MARK_BAR, MARK_BODY, MARK_VIEWBOX } from "../pocket/mark";
import { useTheme } from "../theme";
import { Icon } from "./Icon";
import { PressBase } from "./PressBase";

export type AddButtonProps = {
  /** Content description: _Ajouter une dépense_ (09-content § Navigation and titles). */
  label: string;
  onPress: () => void;
  testID?: string;
};

/** Where `add` sits: centered in the pocket's body, under the bar. */
const ICON_TOP = Math.round(size.fab * 0.41);

export function AddButton({ label, onPress, testID }: AddButtonProps) {
  const { pocket } = useTheme();
  return (
    <PressBase
      variant="add"
      onPress={onPress}
      accessibilityLabel={label}
      radius={0}
      testID={testID}
      style={styles.root}
      renderBase={(color) => <Mark body={color} bar={color} />}
    >
      <Mark body={pocket.brand} bar={pocket.heroSwipe} />
      <View style={styles.icon} pointerEvents="none">
        <Icon name="add" color={pocket.onBrand} />
      </View>
    </PressBase>
  );
}

function Mark({ body, bar }: { body: string; bar: string }) {
  return (
    <Svg width={size.fab} height={size.fab} viewBox={MARK_VIEWBOX}>
      <Path d={MARK_BODY} fill={body} />
      <Path d={MARK_BAR} fill={bar} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { width: size.fab, alignSelf: "flex-start" },
  icon: {
    position: "absolute",
    top: ICON_TOP,
    left: (size.fab - size.icon) / 2,
  },
});
