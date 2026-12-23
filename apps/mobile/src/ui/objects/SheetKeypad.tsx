// The keys of a sheet that asks for an amount (pocket-objects § Amount entry):
// Add's, with no tall key, since the sheet has its own button. They sit on
// the sheet's bottom edge, their ground under the navigation bar.
import { lock, size, space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ADD_COPY } from "../add/copy";
import { BackKey, KeyFace } from "../add/Keypad";
import {
  type KeypadKey,
  keypadCents,
  MAX_HELPER_MS,
  pressKey,
} from "../add/keypad-input";
import { textStyle } from "../fonts";
import { amountInputText } from "../system/amount";
import { haptic } from "../system/haptics";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { textCut } from "./object-type";

const ROWS: readonly (readonly KeypadKey[])[] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [",", "0", "back"],
];
const KEY = lock.size.sheetKey;
const CORNER = lock.corner.key;

/**
 * What the keys type, as on Add. An amount filled in is replaced by the first
 * key, and erased whole by _Effacer_.
 */
export function useKeypadAmount(filled: number | null) {
  const [text, setText] = useState(() => amountInputText(filled));
  const [helper, setHelper] = useState<string | null>(null);
  // Read by the next key: two can land before a render.
  const typed = useRef({ text, fresh: text !== "" });
  const [filledIn, setFilledIn] = useState(text !== "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = (key: KeypadKey) => {
    const { text: before, fresh } = typed.current;
    const result =
      fresh && key === "back"
        ? pressKey(before, "clear")
        : pressKey(fresh ? "" : before, key);
    if (result.outcome === "ok") {
      if (key === "clear") haptic("longPress");
      typed.current = { text: result.text, fresh: false };
      setText(result.text);
      setFilledIn(false);
      setHelper(null);
      return;
    }
    haptic("reject");
    if (result.outcome !== "max") return;
    setHelper(ADD_COPY.maxHelper);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHelper(null), MAX_HELPER_MS);
  };
  return {
    text,
    cents: keypadCents(text),
    helper,
    press,
    /** No key yet: `text` is the amount filled in (`AmountEntry`). */
    filled: filledIn,
  };
}

export function SheetKeypad({
  onKey,
  bottomInset,
}: {
  onKey: (key: KeypadKey) => void;
  bottomInset: number;
}) {
  const { colors, pocket } = useTheme();
  const reduced = useReducedMotion();
  const glyph = { ...styles.glyph, color: colors.onSurface };
  const face = [styles.face, { backgroundColor: pocket.slip }];
  return (
    <View
      testID="sheet-keypad"
      style={[
        styles.panel,
        {
          backgroundColor: colors.surfaceContainerLow,
          paddingBottom: space[5] + bottomInset,
        },
      ]}
    >
      {ROWS.map((row) => (
        <View key={row.join("")} style={styles.row}>
          {row.map((key) =>
            key === "back" ? (
              <View key={key} style={styles.cell}>
                <BackKey
                  ink
                  reduced={reduced}
                  onKey={onKey}
                  radius={CORNER}
                  cell={styles.back}
                  face={face}
                />
              </View>
            ) : (
              <KeyFace
                key={key}
                reduced={reduced}
                digitStyle={glyph}
                variant="key"
                radius={CORNER}
                stateLayer={colors.onSurface}
                accessibilityLabel={key === "," ? ADD_COPY.keys.comma : key}
                onPress={() => onKey(key)}
                style={styles.cell}
                objectStyle={face}
                testID={`key-${key}`}
              >
                {key}
              </KeyFace>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: space["1half"],
    paddingTop: space[3],
    paddingHorizontal: lock.space.card,
  },
  row: { flexDirection: "row", gap: lock.space.gap },
  cell: { flex: 1, height: KEY + size.pressDepth },
  back: { height: KEY + size.pressDepth },
  face: { height: KEY, alignItems: "center", justifyContent: "center" },
  // `titleLarge`'s 22 / 28 at 500, the keys' own.
  glyph: {
    ...textStyle("titleLarge"),
    fontFamily: textCut(500),
    fontVariant: ["proportional-nums"],
  },
});
