// Gesture 3's own small sheet: an amount, then its line. Nothing is saved.
// Each opening is a new expense.
import {
  TOUR_COPY as C,
  type Cents,
  TOUR_LINES,
  TOUR_SPENDING,
  type TourLineKey,
} from "@pocket/shared";
import { corner, lock, size, space, type } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { amountLabel, type KeypadKey, keypadCents } from "../add/keypad-input";
import { heroFamily, textStyle } from "../fonts";
import { objectSize, objectTextStyle, textCut } from "../objects/object-type";
import { SheetKeypad } from "../objects/SheetKeypad";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { tourLock } from "./lock";
import { noteKey } from "./tour-logic";

const LINES = TOUR_LINES.filter((line) => TOUR_SPENDING.includes(line.key));
/** The 0 before an amount. */
const nothingYet = 0.4;
/** A tile's part of its line's colour, over the sheet. */
const tint = { light: 0.45, dark: 0.62 };

export function NoteSheet({
  onNote,
  onClose,
}: {
  onNote: (line: TourLineKey, amount: Cents) => void;
  onClose: () => void;
}) {
  const { colors, pocket, group, dark } = useTheme();
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  // What was noted, once the sheet has gone.
  const noted = useRef<{ line: TourLineKey; amount: Cents } | null>(null);
  const onKey = (key: KeypadKey) => {
    setMissing(false);
    const next = noteKey(text, key);
    if (next === text) haptic("reject");
    setText(next);
  };
  const tile = (line: TourLineKey, close: () => void) => {
    const amount = keypadCents(text) ?? 0;
    if (amount <= 0) return setMissing(true);
    if (noted.current) return;
    noted.current = { line, amount };
    close();
  };
  return (
    <FormSheet
      cross
      title={C.noteTitle}
      dirty={false}
      onClose={() =>
        noted.current
          ? onNote(noted.current.line, noted.current.amount)
          : onClose()
      }
      keypad={(inset) => <SheetKeypad onKey={onKey} bottomInset={inset} />}
      action={(close) => (
        <View style={styles.tiles}>
          {LINES.map(({ key, name, icon, color }) => (
            <RingPressable
              key={key}
              ring={{ radius: corner.small }}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => tile(key, close)}
              style={[
                styles.tile,
                {
                  backgroundColor: withOpacity(
                    group(color).fill,
                    dark ? tint.dark : tint.light,
                  ),
                },
              ]}
            >
              <Icon
                name={icon as SymbolName}
                size={lock.size.objectIcon}
                color={colors.onSurface}
              />
              <Text style={[styles.name, { color: colors.onSurface }]}>
                {name}
              </Text>
            </RingPressable>
          ))}
        </View>
      )}
    >
      <View>
        <View
          testID="note-amount"
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={amountLabel({ text, prefill: null })}
          style={styles.amount}
        >
          <Text
            style={[
              styles.figure,
              { color: colors.onSurface },
              text === "" && { opacity: nothingYet },
            ]}
          >
            {text || "0"}
          </Text>
          <Text style={[styles.figure, { color: colors.onSurface }]}>€</Text>
        </View>
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.hint, { color: pocket.pencil }]}
        >
          {missing ? C.noteMissing : C.noteHint}
        </Text>
      </View>
    </FormSheet>
  );
}

const ENTRY = type.amount.entrySheet;
const styles = StyleSheet.create({
  amount: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "baseline",
    gap: space[2],
  },
  figure: {
    fontFamily: heroFamily("real"),
    fontSize: ENTRY.fontSize,
    lineHeight: ENTRY.lineHeight,
    fontVariant: ["tabular-nums"],
  },
  hint: {
    ...objectTextStyle("detail"),
    lineHeight: space[5],
    textAlign: "center",
  },
  tiles: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    // With the sheet's own room, the lock's 14 above and below.
    marginTop: space[1],
    marginBottom: space.half,
  },
  tile: {
    flexGrow: 1,
    flexBasis: tourLock.sheet.tile,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2] + space.half,
    minHeight: size.touchTarget,
    paddingHorizontal: space[3],
    borderRadius: corner.small,
  },
  name: {
    ...textStyle("bodyLarge"),
    ...objectSize("name"),
    fontFamily: textCut(550),
    flexShrink: 1,
  },
});
