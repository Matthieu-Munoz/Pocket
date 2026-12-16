// The Add button (pocket-controls § Add button): the app icon as a button.
// The 56dp brand pocket (`pocketPath`) in the action color (`primary`, with
// `add` in `onPrimary`), the Surligneur bar above its top edge, on a
// pocket-shaped base it presses down into (`VIRTUAL_KEY` on press-in). Its
// name is always _Ajouter une dépense_. Never disabled on Android: offline it
// still opens Add.
//
// `extended` (Home and Activity): the wide pocket with `add` and _Dépense_.
// It folds to the 56dp brand pocket when `collapsed` (after a scroll down,
// `useScrollFold`) and extends again: the width on `spring.spatial.default`,
// the label fading on `spring.effects.fast` and clipped at the pocket's right
// edge (`addButtonLabelClip`), the pocket redrawn from `pocketPath` at each
// width (`addButtonPocket`). Reduced motion: the new form at once. Collapsed,
// a long-press shows the name as a plain tooltip, or the second action where
// there is one (`AddButtonSecond.tsx`).

import { corner, motion, size } from "@pocket/tokens";
import { useCallback, useEffect, useRef, useState } from "react";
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
import type { SecondActionState } from "./AddButtonSecond";
import {
  ADD_BAR_RAISED,
  ADD_BAR_TILT,
  ADD_BUTTON_EXTENDED_LABEL,
  addButtonBar,
  addButtonExtendedWidth,
  addButtonLabelClip,
  addButtonLabelFrame,
  addButtonLook,
  addButtonPocket,
  addButtonShape,
  type ScrollFold,
  scrollFold,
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
  /** The wide pocket with `add` and _Dépense_ (Home). */
  extended?: boolean;
  /** Folded to the 56dp brand pocket (an extended button after a scroll down). */
  collapsed?: boolean;
  testID?: string;
  /**
   * What holding it offers (`useSecondAction`), drawn by `SecondAction` over
   * the page. It takes the tooltip's place; a tap is unchanged.
   */
  second?: SecondActionState | null;
};

const SHAPE = addButtonShape(size.fab);
const LABEL = addButtonLabelFrame();
const WIDTH = springFor(motion.expressive.spatialDefault);
const FADE = springFor(motion.expressive.effectsFast);
const RAISE = springFor(motion.expressive.spatialFast);
/** Room the label is measured in: wider than _Dépense_ at any font scale. */
const LABEL_ROOM = size.fab * 4;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function AddButton(props: AddButtonProps) {
  return props.extended ? <ExtendedAddButton {...props} /> : <Fab {...props} />;
}

const UNFOLDED: ScrollFold = { collapsed: false, lastY: 0, anchorY: 0 };

/**
 * The extended button's fold for one list: pass `onScrollY` to its
 * `ScreenScrollView` and `collapsed` to the button. `reset` extends it again
 * for a list that starts over at the top.
 */
export function useScrollFold(): {
  collapsed: boolean;
  onScrollY: (y: number) => void;
  reset: () => void;
} {
  const fold = useRef<ScrollFold>(UNFOLDED);
  const [collapsed, setCollapsed] = useState(false);
  const onScrollY = useCallback((y: number) => {
    fold.current = scrollFold(fold.current, y);
    setCollapsed(fold.current.collapsed);
  }, []);
  const reset = useCallback(() => {
    fold.current = UNFOLDED;
    setCollapsed(false);
  }, []);
  return { collapsed, onScrollY, reset };
}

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

function Fab({ label, onPress, testID, second }: AddButtonProps) {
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

function ExtendedAddButton({
  label,
  onPress,
  collapsed = false,
  testID,
}: AddButtonProps) {
  const theme = useTheme();
  const look = addButtonLook(theme);
  const reduced = useReducedMotion();
  const contact = useContact(reduced);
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
  const clip = useAnimatedStyle(() => ({
    width: addButtonLabelClip(
      size.fab + (fullWidth.value - size.fab) * progress.value,
    ),
  }));
  // The drawing is as wide as the extended pocket plus the spring's overshoot.
  const drawn = full + size.fab / 4;

  return (
    <Animated.View style={[styles.extended, box]}>
      <PressBase
        variant="add"
        faceTravel={contact.travel}
        onPress={onPress}
        onLongPress={wide ? undefined : show}
        accessibilityLabel={label}
        radius={0}
        focusCorners={POCKET_CORNERS}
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
          style={[
            styles.wideBar,
            { backgroundColor: look.bar },
            bar,
            contact.lip,
          ]}
        />
        <FoldingPocket
          fill={look.body}
          drawn={drawn}
          progress={progress}
          fullWidth={fullWidth}
        />
        <Animated.View style={[styles.icon, contact.turn]} pointerEvents="none">
          <Icon name="add" color={look.content} />
        </Animated.View>
        <Animated.View
          style={[styles.labelClip, clip]}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        >
          <View style={styles.labelRoom}>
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
        </Animated.View>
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
  },
  wideBar: {
    position: "absolute",
    top: SHAPE.bar.top,
    height: SHAPE.bar.height,
    borderRadius: SHAPE.bar.height / 2,
  },
  icon: {
    position: "absolute",
    top: SHAPE.icon.top,
    left: SHAPE.icon.left,
  },
  // The label cut at the pocket's right edge (its width follows the fold),
  // never at the top or bottom: the box is the button's full height...
  labelClip: {
    position: "absolute",
    top: LABEL.clip.top,
    height: LABEL.clip.height,
    left: LABEL.clip.left,
    overflow: "hidden",
  },
  // ...and the label centered on add's line inside it, in a room as tall as
  // the pocket's body (a 200% font scale fits) and wide, so it measures at
  // its own width.
  labelRoom: {
    position: "absolute",
    top: LABEL.room.top,
    left: 0,
    height: LABEL.room.height,
    width: LABEL_ROOM,
    flexDirection: "row",
    alignItems: "center",
  },
});
