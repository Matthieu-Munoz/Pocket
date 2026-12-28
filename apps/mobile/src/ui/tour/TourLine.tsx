// A line of the tour's example, as Home's bars: its colour, its icon, its
// name and what it ends on. What it says and does is its owner's.
import type { TourLine as Line } from "@pocket/shared";
import { corner, lock, size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { amountTextStyle, textStyle } from "../fonts";
import { objectPencilStyle, textCut } from "../objects/object-type";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import { tourLock } from "./lock";

const NAME = { ...textStyle("bodyLarge"), fontFamily: textCut(550) };
const END = amountTextStyle("body", "real", true);
/** Planned, so in pencil. */
const PENCIL = {
  ...objectPencilStyle("name"),
  lineHeight: NAME.lineHeight,
};
const PENCIL_END = amountTextStyle("body", "planned", true);

export function TourLineRow({
  line,
  end,
  pencil = false,
  outline = false,
  children,
}: {
  line: Line;
  end: string | null;
  /** To colour in: not in the plan yet. */
  pencil?: boolean;
  /** Spent over: nothing left to draw, so its edge is. */
  outline?: boolean;
  /** Behind the words: its colour, its hatch, its dashes. */
  children: ReactNode;
}) {
  const { colors, pocket, group, highContrast } = useTheme();
  const words = { color: pencil ? pocket.pencil : colors.onSurface };
  const bare = pencil || outline;
  return (
    <View
      style={[
        styles.line,
        !bare && { backgroundColor: group(line.color).track },
        (outline || (highContrast && !pencil)) && {
          borderWidth: size.strokeObject,
          borderColor: pocket.pencilLine,
        },
      ]}
    >
      {children}
      <Icon
        name={line.icon as SymbolName}
        size={lock.size.objectIcon}
        color={colors.onSurface}
      />
      <Text style={[pencil ? PENCIL : NAME, styles.name, words]}>
        {line.name}
      </Text>
      {end === null ? null : (
        <Text style={[pencil ? PENCIL_END : END, words]}>
          {widenSeparators(end, pencil ? PENCIL_END : END)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.rowGap,
    minHeight: size.spendingBar,
    paddingLeft: tourLock.line.to,
    paddingRight: tourLock.line.from,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  name: { flex: 1 },
});
