// Instalment progress, full (pocket-components § Instalment progress): the
// title, one segment per payment up to 12 (a continuous bar above), paid in
// the group's accent and to come on `surfaceContainerHigh`, the next one
// outlined in dashed `pencilLine` when it is due this month; _Déjà payé_ in
// ink, _Reste à payer_ in pencil, the last month under them. One stop for
// TalkBack, the view's sentence; then each payment, which opens its month.
import {
  type Cents,
  capitalize,
  type InstalmentView,
  type MonthKey,
  monthWords,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";

const BAR = size.progressBar;
const GAP = space.half;

export function InstalmentProgress({
  view,
  accent,
  current,
  onPayment,
}: {
  view: InstalmentView;
  /** The line's group accent (paid segments). */
  accent: string;
  /** The current month: a payment's month is said without its year. */
  current: MonthKey;
  /** A payment of the bar pressed. */
  onPayment: (month: MonthKey) => void;
}) {
  const { colors, pocket } = useTheme();
  const track = colors.surfaceContainerHigh;
  return (
    <View style={styles.box}>
      <View accessible accessibilityLabel={view.spoken}>
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {view.title}
        </Text>
      </View>
      {view.bar?.kind === "segments" ? (
        <View style={[styles.bar, styles.payments]}>
          {view.bar.segments.map((s) => (
            <RingPressable
              key={s.month}
              accessibilityRole="button"
              accessibilityLabel={`${capitalize(monthWords(s.month, current))}, ${spokenMoney(
                s.amount as Cents,
                { planned: s.state === "toPay" },
              )}`}
              ring={{ radius: corner.small }}
              onPress={() => onPayment(s.month)}
              style={styles.payment}
            >
              <View
                style={[
                  styles.segment,
                  { backgroundColor: s.state === "paid" ? accent : track },
                  s.due
                    ? {
                        borderWidth: size.strokeObject,
                        borderStyle: "dashed",
                        borderColor: pocket.pencilLine,
                      }
                    : null,
                ]}
              />
            </RingPressable>
          ))}
        </View>
      ) : view.bar?.kind === "continuous" ? (
        <View style={[styles.bar, styles.segment, { backgroundColor: track }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${(view.bar.made / Math.max(1, view.bar.count)) * 100}%`,
                backgroundColor: accent,
              },
            ]}
          />
        </View>
      ) : null}
      {/* Said with the title. */}
      <View
        importantForAccessibility="no-hide-descendants"
        style={styles.figures}
      >
        <Text style={[textStyle("bodyMedium"), { color: pocket.ink }]}>
          {view.paid}
        </Text>
        {view.toPay ? (
          <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
            {view.toPay}
          </Text>
        ) : null}
      </View>
      <Text
        importantForAccessibility="no"
        style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
      >
        {view.last}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space[2] },
  bar: { flexDirection: "row", gap: GAP, height: BAR },
  // A finger's height around the bar, which keeps its place.
  payments: {
    height: size.touchTarget,
    marginVertical: (BAR - size.touchTarget) / 2,
  },
  payment: { flex: 1, flexDirection: "row", alignItems: "center" },
  segment: { flex: 1, height: BAR, borderRadius: corner.full },
  fill: { height: BAR, borderRadius: corner.full },
  figures: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space[4],
  },
});
