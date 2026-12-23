// Pocket's chip (pocket-controls § Chips): 32dp in a 48dp target,
// `corner.small`, white with a 1.5dp outlineVariant border; selected on
// primaryContainer with a check in place of the leading icon (a line chip's
// group avatar stays: its own icon becomes the check). The label is one
// line, cut after 24 characters, except in a drawer (`wrap`): there every word
// shows, and the chip grows with its lines. No base. A removable chip ends with its own
// `close` button, _Retirer « … »_ unless told otherwise.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So each pressable is 48dp tall and draws its part of the
// chip 8dp in; pressed is a 10% layer (`StateLayer`) on that visible face, no ripple, which
// would fill the whole target (R20, `target-layout.ts`).
//
// Selecting fills the chip and cross-fades its leading icon to the check on
// `effects.fast` (06-motion § Chip select); colour and opacity only, so
// Remove animations keeps it. A chip with no icon opens the check's room on
// `spatial.fast`, at once with Remove animations. Haptic `SEGMENT_TICK`.
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { fadeFor, springFor } from "../motion";
import { useTheme } from "../theme";
import { FocusRing, useKeyboardFocus } from "./FocusRing";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { Pressable } from "./Pressable";
import { StateLayer } from "./StateLayer";
import {
  chipLabel,
  chipLeading,
  chipLook,
  chipRemoveLabel,
} from "./selection-look";
import {
  CHIP_CLOSE_PADDING,
  CHIP_CLOSE_TARGET,
  CHIP_CLOSE_WIDTH,
  CHIP_INSET,
  CHIP_MIN_WIDTH,
} from "./target-layout";
import { useReducedMotion } from "./useReducedMotion";

const SELECT_FADE = fadeFor(motion.expressive.effectsFast);
const ROOM = {
  ...springFor(motion.standard.spatialFast),
  overshootClamping: true,
};

export type ChipProps = {
  label: string;
  /** A filter chip: selected or not. Omit for an action or input chip. */
  selected?: boolean;
  /** An 18dp icon before the label (the check replaces it when selected). */
  leading?: ReactNode;
  /**
   * The `leading` icon alone, in a 32dp square face; `label` is still what
   * TalkBack says. For an option that's unset (pocket-components § Entry
   * options: _Note_, _Étiquettes_).
   */
  iconOnly?: boolean;
  /**
   * A line chip's 24dp group avatar, drawn for the selected state: it stays
   * when selected, its icon becoming `check`.
   */
  avatar?: (selected: boolean) => ReactNode;
  onPress?: () => void;
  /** An input chip: its trailing `close` removes it. */
  onRemove?: () => void;
  /** The `close` button's label; _Retirer « label »_ by default (09-content § Controls). */
  removeLabel?: string;
  /**
   * In a sheet or a dialog, which cuts no text (system-components § No drawer
   * cuts its text): the whole label, on as many lines as it takes.
   */
  wrap?: boolean;
  disabled?: boolean;
  testID?: string;
};

export function Chip({
  label,
  selected,
  leading,
  iconOnly = false,
  avatar,
  onPress,
  onRemove,
  removeLabel,
  wrap = false,
  disabled = false,
  testID,
}: ChipProps) {
  const theme = useTheme();
  const on = selected === true;
  const look = chipLook(on, disabled, theme);
  const rest = chipLook(false, disabled, theme);
  const chosen = chipLook(true, disabled, theme);
  const kind = avatar ? "avatar" : leading ? "icon" : "none";
  const bare = iconOnly && kind === "icon" && onRemove === undefined;
  const start = chipLeading(kind, on);
  const removable = onRemove !== undefined;

  const progress = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(on ? 1 : 0, SELECT_FADE);
  }, [on, progress]);
  // With no icon of its own, the check needs room: it opens beside the label.
  const opens = kind === "none" && selected !== undefined;
  const reduced = useReducedMotion();
  const room = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const to = on ? 1 : 0;
    room.value = reduced ? to : withSpring(to, ROOM);
  }, [on, reduced, room]);
  const roomPadding = useAnimatedStyle(() => ({
    paddingLeft: space[4] - (space[4] - space[2]) * room.value,
  }));
  const checkRoom = useAnimatedStyle(() => ({
    opacity: progress.value,
    width: size.iconInline * room.value,
    marginRight: -space[1] * (1 - room.value),
  }));
  // Selected chips have no border: it takes the fill's colour, so the face
  // keeps its size.
  const restBorder = rest.border ?? rest.fill ?? theme.pocket.field;
  const chosenBorder = chosen.border ?? chosen.fill ?? theme.pocket.field;
  const faceColors = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [rest.fill ?? "transparent", chosen.fill ?? "transparent"],
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [restBorder, chosenBorder],
    ),
  }));
  const labelColor = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1],
      [rest.content, chosen.content],
    ),
  }));
  const fadeOut = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const fadeIn = useAnimatedStyle(() => ({ opacity: progress.value }));

  const check = (
    <Icon name="check" size={size.iconInline} color={chosen.content} />
  );
  const startContent =
    kind === "avatar" ? (
      avatar?.(on)
    ) : kind === "icon" ? (
      <View style={styles.slot}>
        <Animated.View style={[StyleSheet.absoluteFill, fadeOut]}>
          {leading}
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, fadeIn]}>
          {check}
        </Animated.View>
      </View>
    ) : opens ? (
      <Animated.View
        testID="chip-check"
        style={[
          styles.slot,
          styles.checkRoom,
          on ? null : styles.noCheck,
          checkRoom,
        ]}
      >
        {check}
      </Animated.View>
    ) : null;

  const main = useKeyboardFocus();
  const close = useKeyboardFocus();
  const pressedLayer = (pressed: boolean) => (
    <StateLayer color={look.content} pressed={pressed && !disabled} />
  );
  return (
    <View style={styles.chip}>
      <Pressable
        {...main.focusProps}
        onPress={() => {
          if (selected !== undefined) haptic("segmentTick");
          onPress?.();
        }}
        disabled={disabled || !onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{
          disabled,
          ...(selected !== undefined ? { selected } : null),
        }}
        testID={testID}
        style={[styles.target, styles.mainTarget]}
      >
        {({ pressed }) => (
          <View style={styles.ringed}>
            <Animated.View
              style={[
                styles.face,
                {
                  borderWidth: size.fieldBorder,
                  paddingLeft: start === "none" ? space[4] : space[2],
                  paddingRight: removable ? 0 : bare ? space[2] : space[4],
                },
                bare ? styles.faceSquare : null,
                wrap ? styles.faceWrap : null,
                faceColors,
                opens ? roomPadding : null,
                removable ? styles.faceStart : null,
              ]}
            >
              {startContent}
              {bare ? null : (
                <Animated.Text
                  numberOfLines={wrap ? undefined : 1}
                  ellipsizeMode={wrap ? undefined : "tail"}
                  style={[textStyle("labelLarge"), styles.label, labelColor]}
                >
                  {wrap ? label : chipLabel(label)}
                </Animated.Text>
              )}
              {pressedLayer(pressed)}
            </Animated.View>
            {main.focused ? <FocusRing radius={corner.small} /> : null}
          </View>
        )}
      </Pressable>
      {removable ? (
        <Pressable
          {...close.focusProps}
          onPress={onRemove}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={removeLabel ?? chipRemoveLabel(label)}
          style={[styles.target, styles.closeTarget]}
        >
          {({ pressed }) => (
            <View style={styles.closeRinged}>
              <View
                style={[
                  styles.face,
                  styles.faceEnd,
                  {
                    backgroundColor: look.fill ?? undefined,
                    borderColor: look.border ?? undefined,
                    borderWidth: look.border ? size.fieldBorder : 0,
                  },
                ]}
              >
                <Icon
                  name="close"
                  size={size.iconInline}
                  color={look.content}
                />
                {pressedLayer(pressed)}
              </View>
              {close.focused ? <FocusRing radius={corner.small} /> : null}
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // A row that doesn't clip: its two pressables stretch to the same height.
  chip: { flexDirection: "row", alignSelf: "flex-start", maxWidth: "100%" },
  target: { paddingVertical: CHIP_INSET },
  mainTarget: { minWidth: CHIP_MIN_WIDTH, flexShrink: 1 },
  // 48dp wide; the face keeps its own width and the rest is invisible target.
  // Rows, so its face stretches to the label's lines: growing it (flexGrow)
  // in a column made the whole chip 580dp tall in a sheet's scroll view.
  closeTarget: { width: CHIP_CLOSE_TARGET, flexDirection: "row" },
  closeRinged: { flexDirection: "row" },
  // The face and its keyboard focus ring, which the face would clip.
  ringed: { flexGrow: 1 },
  face: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.chip,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  slot: { width: size.iconInline, height: size.iconInline },
  checkRoom: { overflow: "hidden" },
  noCheck: { width: 0, marginRight: -space[1], opacity: 0 },
  label: { flexShrink: 1 },
  // Icon only: a square as tall as the chip, the icon centred.
  faceSquare: { minWidth: size.chip, justifyContent: "center", flexGrow: 0 },
  // Room above and below several lines; one line still fits the 32dp.
  faceWrap: { paddingVertical: space[1] },
  // The label's part of an input chip: square, open end towards the close.
  faceStart: {
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    borderRightWidth: 0,
  },
  faceEnd: {
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderLeftWidth: 0,
    flexGrow: 0,
    width: CHIP_CLOSE_WIDTH,
    paddingLeft: CHIP_CLOSE_PADDING.left,
    paddingRight: CHIP_CLOSE_PADDING.right,
  },
});
