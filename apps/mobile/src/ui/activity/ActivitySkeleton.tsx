// Activity while the first bootstrap loads (activity.md § States, Loading):
// two day headers and five rows of static blocks (patterns § Skeleton rules:
// a 40dp circle, two text bars at 60 % and 35 %, a right-aligned amount bar,
// `surfaceContainerHigh`, `corner.small`, never animated). With a cache the
// cache shows instead.
import { corner, size, space } from "@pocket/tokens";
import { type DimensionValue, StyleSheet, View } from "react-native";
import { COPY } from "../copy";
import { useTheme } from "../theme";

/** Two days: three rows, then two (five in all). */
const DAYS = [
  { id: "first", rows: ["a", "b", "c"] },
  { id: "second", rows: ["d", "e"] },
];

export function ActivitySkeleton() {
  return (
    <View accessible accessibilityLabel={COPY.loading}>
      <View style={{ marginHorizontal: space[4] }}>
        <Bar width="100%" height={space[20] * 2} />
      </View>
      {DAYS.map((day) => (
        <View key={day.id}>
          <View style={styles.header}>
            <Bar width={120} height={16} />
          </View>
          {day.rows.map((r) => (
            <View key={r} style={styles.row}>
              <Circle />
              <View style={styles.bars}>
                <Bar width="60%" height={16} />
                <Bar width="35%" height={14} />
              </View>
              <Bar width={56} height={16} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Bar({ width, height }: { width: DimensionValue; height: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: corner.small,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
}

function Circle() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size.avatar,
        height: size.avatar,
        borderRadius: corner.small,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: size.dayHeader,
    justifyContent: "flex-end",
    paddingHorizontal: space[4],
    paddingTop: space[6],
    paddingBottom: space[1],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
  },
  bars: { flex: 1, gap: space[2] },
});
