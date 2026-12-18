// Instalment progress, full (pocket-components § Instalment progress): the
// title, one segment per payment up to 12 (a continuous bar above), paid in
// the group's accent and to come on `surfaceContainerHigh`, the next one
// outlined in dashed `pencilLine` when it is due this month; _Déjà payé_ in
// ink, _Reste à payer_ in pencil, the last month under them. One stop for
// TalkBack: the view's sentence.
import type { InstalmentView } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";

const BAR = size.progressBar;
const GAP = space.half;

export function InstalmentProgress({
  view,
  accent,
}: {
  view: InstalmentView;
  /** The line's group accent (paid segments). */
  accent: string;
}) {
  const { colors, pocket } = useTheme();
  const track = colors.surfaceContainerHigh;
  return (
    <View accessible accessibilityLabel={view.spoken} style={styles.box}>
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {view.title}
      </Text>
      {view.bar?.kind === "segments" ? (
        <View style={styles.bar}>
          {view.bar.segments.map((s) => (
            <View
              key={s.month}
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
      <View style={styles.figures}>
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
  segment: { flex: 1, height: BAR, borderRadius: corner.full },
  fill: { height: BAR, borderRadius: corner.full },
  figures: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space[4],
  },
});
