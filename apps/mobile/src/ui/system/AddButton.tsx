// The Add button (pocket-controls § Add button): the app icon as a button.
// The 56dp brand pocket (`pocketPath`) in the action color (`primary`, with
// `add` in `onPrimary`), the Surligneur bar above its top edge, on a
// pocket-shaped base it presses down into (`VIRTUAL_KEY` on press-in). Its
// name is always _Ajouter une dépense_; long-press shows it as a plain
// tooltip. Never disabled on Android: offline it still opens Add.
import { size } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import { ADD_BAR_TILT, addButtonLook, addButtonShape } from "./add-button";
import { Icon } from "./Icon";
import { PressBase } from "./PressBase";
import { usePlainTooltip } from "./Tooltip";

export type AddButtonProps = {
  /** Content description and tooltip: _Ajouter une dépense_ (09-content § Navigation and titles). */
  label: string;
  onPress: () => void;
  testID?: string;
};

const SHAPE = addButtonShape(size.fab);

export function AddButton({ label, onPress, testID }: AddButtonProps) {
  const theme = useTheme();
  const look = addButtonLook(theme);
  const { show, tooltip } = usePlainTooltip(label);
  return (
    <PressBase
      variant="add"
      onPress={onPress}
      onLongPress={show}
      accessibilityLabel={label}
      radius={0}
      testID={testID}
      style={styles.root}
      renderBase={(color) => <Pocket fill={color} />}
    >
      {tooltip}
      <View
        pointerEvents="none"
        style={[styles.bar, { backgroundColor: look.bar }]}
      />
      <Pocket fill={look.body} />
      <View style={styles.icon} pointerEvents="none">
        <Icon name="add" color={look.content} />
      </View>
    </PressBase>
  );
}

/** The pocket under the bar's room (the base draws the same, 3dp lower). */
function Pocket({ fill }: { fill: string }) {
  return (
    <Svg
      width={size.fab}
      height={size.fab + SHAPE.barRoom}
      viewBox={`0 ${-SHAPE.barRoom} ${size.fab} ${size.fab + SHAPE.barRoom}`}
    >
      <Path d={SHAPE.body} fill={fill} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { width: size.fab, alignSelf: "flex-start" },
  bar: {
    position: "absolute",
    top: SHAPE.bar.top,
    left: SHAPE.bar.left,
    width: SHAPE.bar.width,
    height: SHAPE.bar.height,
    borderRadius: SHAPE.bar.height / 2,
    transform: [{ rotate: ADD_BAR_TILT }],
  },
  icon: {
    position: "absolute",
    top: SHAPE.icon.top,
    left: SHAPE.icon.left,
  },
});
