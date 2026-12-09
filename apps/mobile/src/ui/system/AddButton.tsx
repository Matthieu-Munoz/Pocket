// The Add button (pocket-controls § Add button): the app icon as a button.
// The 56dp brand pocket (`pocketPath`) in the action color (`primary`, with
// `add` in `onPrimary`), the Surligneur bar above its top edge, on a
// pocket-shaped base it presses down into (`VIRTUAL_KEY` on press-in). Its
// name is always _Ajouter une dépense_. Never disabled on Android: offline it
// still opens Add.
//
// `extended` (Home): the wide pocket with `add` and _Dépense_. It folds to
// the 56dp brand pocket when `collapsed` (after a scroll down, `scrollFold`)
// and extends again: the width on `spring.spatial.default`, the label fading
// on `spring.effects.fast`, the pocket redrawn from `pocketPath` at each width
// (`addButtonPocket`). Reduced motion: the new form at once. Collapsed, a
// long-press shows the name as a plain tooltip.
import { motion, size } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import {
  ADD_BAR_TILT,
  ADD_BUTTON_EXTENDED_LABEL,
  addButtonBar,
  addButtonExtendedWidth,
  addButtonLabelLeft,
  addButtonLook,
  addButtonPocket,
  addButtonShape,
} from "./add-button";
import { Icon } from "./Icon";
import { PressBase } from "./PressBase";
import { usePlainTooltip } from "./Tooltip";
import { useReducedMotion } from "./useReducedMotion";

export type AddButtonProps = {
  /** Content description and tooltip: _Ajouter une dépense_ (09-content § Navigation and titles). */
  label: string;
  onPress: () => void;
  /** The wide pocket with `add` and _Dépense_ (Home). */
  extended?: boolean;
  /** Folded to the 56dp brand pocket (an extended button after a scroll down). */
  collapsed?: boolean;
  testID?: string;
};

const SHAPE = addButtonShape(size.fab);
const WIDTH = springFor(motion.expressive.spatialDefault);
const FADE = springFor(motion.expressive.effectsFast);
/** Room the label is measured in: wider than _Dépense_ at any font scale. */
const LABEL_ROOM = size.fab * 4;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function AddButton(props: AddButtonProps) {
  return props.extended ? <ExtendedAddButton {...props} /> : <Fab {...props} />;
}

function Fab({ label, onPress, testID }: AddButtonProps) {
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

function ExtendedAddButton({
  label,
  onPress,
  collapsed = false,
  testID,
}: AddButtonProps) {
  const theme = useTheme();
  const look = addButtonLook(theme);
  const reduced = useReducedMotion();
  const { show, tooltip } = usePlainTooltip(label);
  // The label's own width, measured once laid out (it follows the font scale).
  const [labelWidth, setLabelWidth] = useState<number | null>(null);
  const full = addButtonExtendedWidth(labelWidth ?? 0);
  const wide = !collapsed;

  const progress = useSharedValue(wide ? 1 : 0);
  const fade = useSharedValue(wide ? 1 : 0);
  const fullWidth = useSharedValue(full);
  useEffect(() => {
    fullWidth.value = full;
  }, [full, fullWidth]);
  useEffect(() => {
    const to = wide ? 1 : 0;
    progress.value = reduced ? to : withSpring(to, WIDTH);
    fade.value = reduced ? to : withSpring(to, FADE);
  }, [wide, reduced, progress, fade]);

  const box = useAnimatedStyle(() => ({
    width: size.fab + (fullWidth.value - size.fab) * progress.value,
  }));
  const bar = useAnimatedStyle(() => {
    const width = size.fab + (fullWidth.value - size.fab) * progress.value;
    return addButtonBar(width);
  });
  const text = useAnimatedStyle(() => ({ opacity: fade.value }));
  // The drawing is as wide as the extended pocket plus the spring's overshoot.
  const drawn = full + size.fab / 4;

  return (
    <Animated.View style={[styles.extended, box]}>
      <PressBase
        variant="add"
        onPress={onPress}
        onLongPress={wide ? undefined : show}
        accessibilityLabel={label}
        radius={0}
        testID={testID}
        style={styles.fill}
        renderBase={(color) => (
          <FoldingPocket
            fill={color}
            drawn={drawn}
            progress={progress}
            fullWidth={fullWidth}
          />
        )}
      >
        {wide ? null : tooltip}
        <Animated.View
          pointerEvents="none"
          style={[styles.wideBar, { backgroundColor: look.bar }, bar]}
        />
        <FoldingPocket
          fill={look.body}
          drawn={drawn}
          progress={progress}
          fullWidth={fullWidth}
        />
        <View style={styles.icon} pointerEvents="none">
          <Icon name="add" color={look.content} />
        </View>
        <View
          style={styles.labelRoom}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.View style={text}>
            <Text
              numberOfLines={1}
              onLayout={(e) => {
                const w = Math.ceil(e.nativeEvent.layout.width);
                if (w !== labelWidth) setLabelWidth(w);
              }}
              style={[textStyle("labelLarge"), { color: look.content }]}
            >
              {ADD_BUTTON_EXTENDED_LABEL}
            </Text>
          </Animated.View>
        </View>
      </PressBase>
    </Animated.View>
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

/** The pocket at the button's current width, redrawn on the UI thread. */
function FoldingPocket({
  fill,
  drawn,
  progress,
  fullWidth,
}: {
  fill: string;
  drawn: number;
  progress: SharedValue<number>;
  fullWidth: SharedValue<number>;
}) {
  const shape = useAnimatedProps(() => {
    const p = progress.value;
    const width = size.fab + (fullWidth.value - size.fab) * p;
    return { d: addButtonPocket(width, Math.min(1, Math.max(0, p))) };
  });
  return (
    <Svg
      width={drawn}
      height={size.fab + SHAPE.barRoom}
      viewBox={`0 ${-SHAPE.barRoom} ${drawn} ${size.fab + SHAPE.barRoom}`}
    >
      <AnimatedPath animatedProps={shape} fill={fill} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { width: size.fab, alignSelf: "flex-start" },
  extended: { alignSelf: "flex-end" },
  fill: { alignSelf: "stretch" },
  bar: {
    position: "absolute",
    top: SHAPE.bar.top,
    left: SHAPE.bar.left,
    width: SHAPE.bar.width,
    height: SHAPE.bar.height,
    borderRadius: SHAPE.bar.height / 2,
    transform: [{ rotate: ADD_BAR_TILT }],
  },
  wideBar: {
    position: "absolute",
    top: SHAPE.bar.top,
    height: SHAPE.bar.height,
    borderRadius: SHAPE.bar.height / 2,
    transform: [{ rotate: ADD_BAR_TILT }],
  },
  icon: {
    position: "absolute",
    top: SHAPE.icon.top,
    left: SHAPE.icon.left,
  },
  // The label centered on add's line, above the arc; laid out in a wide room
  // so it measures at its own width.
  labelRoom: {
    position: "absolute",
    top: SHAPE.icon.top,
    height: size.icon,
    left: addButtonLabelLeft(),
    width: LABEL_ROOM,
    flexDirection: "row",
    alignItems: "center",
  },
});
