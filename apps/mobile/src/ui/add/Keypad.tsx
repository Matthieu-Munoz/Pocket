// The keypad panel (pocket-components § Keypad): four columns, digits 1 to 9
// in phone order, then comma, 0 and 00; backspace top right and the save key
// under it spanning rows 2 to 4. Keys are `PressBase` (`key`, `keySave`):
// they press down onto their 3dp base, `KEYBOARD_TAP` on press, input on
// release. Rows are 64dp, 72dp on a window at least 800dp tall. Each key
// fills its cell; the cell is its touch target.

import { corner, motion, size, space, type } from "@pocket/tokens";
import type { ComponentProps } from "react";
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { KEY_FAMILY } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { PressBase } from "../system/PressBase";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { ADD_COPY } from "./copy";
import type { KeypadKey } from "./keypad-input";
import { keypadRowHeight } from "./keypad-size";

const ROWS: readonly (readonly KeypadKey[])[] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [",", "0", "00"],
];

const SPOKEN: Partial<Record<KeypadKey, string>> = {
  ",": ADD_COPY.keys.comma,
  "00": ADD_COPY.keys.doubleZero,
};

export type KeypadProps = {
  onKey: (key: KeypadKey) => void;
  onSave: () => void;
  /**
   * The tall key's spoken label: _Suivant_ (screen 1 of quick add),
   * _Enregistrer_ when it saves from screen 1 (`?line=`, `?pot=`).
   */
  saveLabel: string;
  /** Its icon: `arrow_forward` for _Suivant_, `check` when it saves. */
  saveIcon?: SymbolName;
  /**
   * While saving the save key holds down on its base. Its check would fill
   * (FILL 1), but expo-symbols has no fill axis on Android and `check` has
   * no filled form, so the glyph stays.
   */
  saving?: boolean;
  bottomInset: number;
  /** The panel's height, for the snackbar above it. */
  onLayout?: (e: LayoutChangeEvent) => void;
};

// The glyph follows the accepted press. No parallel timer or mutation,
// and no reformatting the live amount while a key is being held.
export function KeyFace({
  digitStyle,
  forward = false,
  reduced,
  children,
  ...props
}: ComponentProps<typeof PressBase> & {
  digitStyle?: TextStyle;
  forward?: boolean;
  reduced: boolean;
}) {
  const direction = digitStyle ? 0 : forward ? 1 : -1;
  const travel = useSharedValue(0);
  const glyph = useAnimatedStyle(() => {
    const progress = reduced ? 0 : travel.value / size.pressDepth;
    return {
      transform: [
        { translateX: direction * motion.offset.change * progress },
        { scale: direction ? 1 : 1 - 0.1 * progress },
      ],
    };
  });
  return (
    <PressBase {...props} faceTravel={travel}>
      {digitStyle ? (
        <Animated.Text style={[digitStyle, glyph]} allowFontScaling={false}>
          {children}
        </Animated.Text>
      ) : props.variant === "keySave" && !forward ? (
        children
      ) : (
        <Animated.View pointerEvents="none" style={glyph}>
          {children}
        </Animated.View>
      )}
    </PressBase>
  );
}

/** One TalkBack node: _Effacer_, with the custom action _Tout effacer_. */
export function BackKey({
  reduced,
  onKey,
  radius,
  cell,
  face,
  ink = false,
}: {
  reduced: boolean;
  onKey: (key: KeypadKey) => void;
  radius: number;
  cell: StyleProp<ViewStyle>;
  face: StyleProp<ViewStyle>;
  /** In ink, as the digits. */
  ink?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={ADD_COPY.keys.back}
      accessibilityActions={[
        { name: "activate" },
        { name: "clear", label: ADD_COPY.keys.clear },
      ]}
      onAccessibilityAction={(e) =>
        onKey(e.nativeEvent.actionName === "clear" ? "clear" : "back")
      }
      style={cell}
    >
      {/* The pressable inside is no second, nameless node (the 7c walk). */}
      <View importantForAccessibility="no-hide-descendants">
        <KeyFace
          reduced={reduced}
          variant="key"
          radius={radius}
          stateLayer={colors.onSurfaceVariant}
          onPress={() => onKey("back")}
          onLongPress={() => onKey("clear")}
          style={cell}
          objectStyle={face}
          testID="key-back"
        >
          <Icon
            name="backspace"
            color={ink ? colors.onSurface : colors.onSurfaceVariant}
          />
        </KeyFace>
      </View>
    </View>
  );
}

export function Keypad({
  onKey,
  onSave,
  saveLabel,
  saveIcon = "check",
  saving = false,
  bottomInset,
  onLayout,
}: KeypadProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const rowHeight = keypadRowHeight(height);
  const keyText = {
    fontFamily: KEY_FAMILY,
    fontSize: type.amount.key.fontSize,
    lineHeight: type.amount.key.lineHeight,
    color: theme.colors.onSurface,
  };
  const cell = { height: rowHeight };
  const keyFace = [
    styles.face,
    {
      height: rowHeight - size.pressDepth,
      backgroundColor: theme.pocket.field,
    },
  ];

  return (
    <View
      onLayout={onLayout}
      testID="keypad-panel"
      style={[
        styles.panel,
        {
          backgroundColor: theme.colors.surfaceContainerLow,
          paddingBottom: space[4] + bottomInset,
        },
      ]}
    >
      <View style={styles.grid}>
        <View style={styles.digits}>
          {ROWS.map((row) => (
            <View key={row.join("")} style={styles.row}>
              {row.map((key) => (
                <KeyFace
                  reduced={reduced}
                  digitStyle={keyText}
                  key={key}
                  variant="key"
                  radius={corner.large}
                  stateLayer={theme.colors.onSurface}
                  accessibilityLabel={SPOKEN[key] ?? key}
                  onPress={() => onKey(key)}
                  style={[styles.cell, cell]}
                  objectStyle={keyFace}
                  testID={`key-${key}`}
                >
                  {key}
                </KeyFace>
              ))}
            </View>
          ))}
        </View>
        <View style={styles.side}>
          <BackKey
            reduced={reduced}
            onKey={onKey}
            radius={corner.large}
            cell={cell}
            face={keyFace}
          />
          <KeyFace
            reduced={reduced}
            forward={saveIcon === "arrow_forward"}
            variant="keySave"
            radius={corner.large}
            stateLayer={theme.colors.onPrimary}
            accessibilityLabel={saveLabel}
            accessibilityState={{ busy: saving }}
            held={saving}
            onPress={onSave}
            style={[styles.cell, { height: rowHeight * 3 + space[2] * 2 }]}
            objectStyle={[
              styles.face,
              {
                height: rowHeight * 3 + space[2] * 2 - size.pressDepth,
                backgroundColor: theme.colors.primary,
              },
            ]}
            testID="key-save"
          >
            <Icon name={saveIcon} color={theme.colors.onPrimary} />
          </KeyFace>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderTopLeftRadius: corner.extraLarge,
    borderTopRightRadius: corner.extraLarge,
    paddingTop: space[4],
    paddingHorizontal: space[4],
  },
  grid: { flexDirection: "row", gap: space[2] },
  digits: { flex: 3, gap: space[2] },
  row: { flexDirection: "row", gap: space[2] },
  side: { flex: 1, gap: space[2] },
  cell: { flex: 1 },
  face: { alignItems: "center", justifyContent: "center" },
});
