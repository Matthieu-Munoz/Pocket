// A line of words led by its colour's swatch (FA-20, FO-15): a square the
// words' x-height, its corners 2, centred on the first line, as web draws it.
import { space, type TypeRole, type } from "@pocket/tokens";
import type { ReactNode } from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { textStyle } from "../fonts";

/** Pocket Text's x-height, a share of its size. */
const xHeight = 0.55;

export function swatchSide(fontSize: number, fontScale = 1) {
  return Math.round(fontSize * xHeight * fontScale);
}

/** The words' style keys that place the whole line, not the words (FV-07). */
const placing = [
  "margin",
  "marginVertical",
  "marginHorizontal",
  "marginTop",
  "marginBottom",
  "marginStart",
  "marginEnd",
  "marginLeft",
  "marginRight",
  "minHeight",
] as const;

/** Splits a caller's style: its margins and minimum height go to the row, so
 * the swatch's room and the first line always start on the same y. */
function splitPlacing(style: StyleProp<TextStyle>) {
  const words: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const row: Record<string, unknown> = {};
  for (const key of placing) {
    if (key in words) {
      row[key] = words[key];
      delete words[key];
    }
  }
  return { row: row as ViewStyle, words: words as TextStyle };
}

export function LegendLine({
  swatch,
  role = "bodyMedium",
  style,
  children,
}: {
  /** The swatch's colour; none, the words alone. */
  swatch: string | null;
  role?: TypeRole;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  const t = type[role];
  const side = swatchSide(t.fontSize, fontScale);
  const split = splitPlacing(style);
  return (
    <View style={[styles.row, split.row]}>
      {swatch ? (
        <View
          testID="legend-swatch"
          style={[styles.room, { height: t.lineHeight * fontScale }]}
        >
          <View
            style={[
              styles.swatch,
              { width: side, height: side, backgroundColor: swatch },
            ]}
          />
        </View>
      ) : null}
      <Text style={[textStyle(role), styles.text, split.words]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  room: { justifyContent: "center", marginEnd: space[2] },
  swatch: { borderRadius: space.half },
  text: { flexShrink: 1 },
});
