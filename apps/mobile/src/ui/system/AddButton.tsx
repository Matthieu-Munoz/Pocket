// The Add button (pocket-controls § Add button): the app icon as a button.
// The 56dp brand pocket (`pocketPath`) in the action color (`primary`, with
// `add` in `onPrimary`), the Surligneur bar above its top edge, on a
// pocket-shaped base it presses down into (`VIRTUAL_KEY` on press-in). Its
// name is always _Ajouter une dépense_. Never disabled on Android: offline it
// still opens Add. Held, it shows its name as
// a plain tooltip, or the second action where there is one
// (`AddButtonSecond.tsx`).

import { corner, motion, size } from "@pocket/tokens";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import type { SecondActionState } from "./AddButtonSecond";
import {
  ADD_BAR_RAISED,
  ADD_BAR_TILT,
  addButtonLook,
  addButtonShape,
} from "./add-button";
import { Icon } from "./Icon";
import { PressBase } from "./PressBase";
import { addContact } from "./press";
import { usePlainTooltip } from "./Tooltip";
import { useReducedMotion } from "./useReducedMotion";

export type AddButtonProps = {
  /** Content description and tooltip: _Ajouter une dépense_ (09-content § Navigation and titles). */
  label: string;
  onPress: () => void;
  testID?: string;
  /**
   * What holding it offers (`useSecondAction`), drawn by `SecondAction` over
   * the page. It takes the tooltip's place; a tap is unchanged.
   */
  second?: SecondActionState | null;
};

const SHAPE = addButtonShape(size.fab);
const RAISE = springFor(motion.expressive.spatialFast);
/** The keyboard focus ring around the pocket: small corners up, a half circle down. */
const POCKET_CORNERS = {
  borderTopLeftRadius: corner.medium,
  borderTopRightRadius: corner.medium,
  borderBottomLeftRadius: size.fab,
  borderBottomRightRadius: size.fab,
};

/** `raised`: the second action is offered, the bar up and more askew. */
function useContact(reduced: boolean, raised = false) {
  const travel = useSharedValue(0);
  const up = useSharedValue(0);
  useEffect(() => {
    const to = raised && !reduced ? 1 : 0;
    up.value = reduced ? to : withSpring(to, RAISE);
  }, [raised, reduced, up]);
  const lip = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          addContact(travel.value, reduced).lift - ADD_BAR_RAISED.up * up.value,
      },
      {
        rotate: `${ADD_BAR_TILT - ADD_BAR_RAISED.turn * up.value}deg` as const,
      },
    ],
  }));
  const turn = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${addContact(travel.value, reduced).turn}deg` as const },
    ],
  }));
  return { travel, lip, turn };
}

export function AddButton({ label, onPress, testID, second }: AddButtonProps) {
  const theme = useTheme();
  const look = addButtonLook(theme);
  const { show, tooltip } = usePlainTooltip(label);
  const contact = useContact(useReducedMotion(), second?.up);
  const button = (
    <PressBase
      variant="add"
      faceTravel={contact.travel}
      onPress={second ? () => second.press(onPress) : onPress}
      onLongPress={second ? undefined : show}
      accessibilityActions={second?.actions}
      onAccessibilityAction={second?.onAction}
      accessibilityLabel={label}
      radius={0}
      focusCorners={POCKET_CORNERS}
      testID={testID}
      style={styles.root}
      renderBase={(color) => <Pocket fill={color} />}
    >
      {second ? null : tooltip}
      <Animated.View
        pointerEvents="none"
        style={[styles.bar, { backgroundColor: look.bar }, contact.lip]}
      />
      <Pocket fill={look.body} />
      <Animated.View style={[styles.icon, contact.turn]} pointerEvents="none">
        <Icon name="add" color={look.content} />
      </Animated.View>
    </PressBase>
  );
  if (!second) return button;
  // The finger is followed past the button's own box, up to the pill.
  return (
    <View {...second.touch} style={styles.root}>
      {button}
    </View>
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
  },
  icon: {
    position: "absolute",
    top: SHAPE.icon.top,
    left: SHAPE.icon.left,
  },
});
