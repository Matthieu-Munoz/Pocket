// The pace (pocket-objects § Pace row): the figure as a day's and a week's
// worth, under its stroke. One button for the row, that opens _Ton rythme_;
// in a month to come, pencil words and no button.
import { PACE_COPY, type PaceView } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { withOpacity } from "../theme-map";
import { objectTextStyle } from "./object-type";
import { type PocketInk, usePocketInk } from "./tone";

export function PaceRow({
  pace,
  onPress,
}: {
  pace: PaceView;
  /** Opens _Ton rythme_. */
  onPress: () => void;
}) {
  const ink = usePocketInk();
  const { fontScale } = useWindowDimensions();
  const inside = (
    <View style={[styles.columns, stacksAt(fontScale) && styles.stacked]}>
      <Worth amount={pace.day} label={PACE_COPY.day} ink={ink} />
      {pace.week ? (
        <Worth amount={pace.week} label={PACE_COPY.week} ink={ink} wide />
      ) : null}
    </View>
  );
  if (ink.month !== "current")
    return (
      <View accessible accessibilityLabel={pace.spokenPlain} style={styles.row}>
        {inside}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: ROW_CORNER, color: ink.content, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={pace.spoken}
      android_ripple={rowRipple(ink)}
      onPress={onPress}
      style={styles.row}
    >
      {inside}
      <View style={styles.chevron}>
        <Icon name="chevron_right" size={size.iconDense} color={ink.content} />
      </View>
    </RingPressable>
  );
}

/** The pocket's rows share their corners and their pressed fill. */
export const ROW_CORNER = corner.slip;
export const rowRipple = (ink: PocketInk) => ({
  color: withOpacity(ink.content, motion.stateLayer.pressed + 0.05),
});

function Worth({
  amount,
  label,
  ink,
  wide = false,
}: {
  amount: string;
  label: string;
  ink: PocketInk;
  wide?: boolean;
}) {
  const planned = ink.month === "future";
  const style = amountTextStyle("pace", planned ? "planned" : "real");
  return (
    <View style={wide ? styles.wide : styles.column}>
      <CrossFade quiet value={amount}>
        <Text style={[style, { color: planned ? ink.pencil : ink.content }]}>
          {widenSeparators(amount, style)}
        </Text>
      </CrossFade>
      <Text style={[objectTextStyle("detail"), { color: ink.pencil }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: lock.size.objectRow,
    marginTop: space[2],
    marginHorizontal: space[2],
    paddingVertical: space[2],
    paddingLeft: space[3],
    paddingRight: space[2],
    borderRadius: ROW_CORNER,
    overflow: "hidden",
  },
  columns: { flex: 1, flexDirection: "row" },
  stacked: { flexDirection: "column", gap: space[1] },
  column: { flexGrow: 1, flexBasis: 0 },
  wide: { flexGrow: 1.2, flexBasis: 0 },
  chevron: { opacity: lock.opacity.chevron },
});
