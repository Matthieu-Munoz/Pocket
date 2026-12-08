// Plan while it loads (plan.md § States, Loading): the summary figures as
// blocks and two skeleton groups. Rows are Line row's skeleton: a 40dp circle
// and two `surfaceContainerHigh` bars, `corner.small`, static.
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, View } from "react-native";
import { COPY } from "../copy";
import { useTheme } from "../theme";

export function PlanSkeleton() {
  return (
    <View accessible accessibilityLabel={COPY.loading} style={styles.root}>
      <View style={styles.summary}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.figure}>
            <Bar width={128} height={20} />
            <Bar width={88} height={24} />
          </View>
        ))}
      </View>
      {[0, 1].map((g) => (
        <View key={g} style={styles.group}>
          <View style={styles.header}>
            <Circle size={size.avatarChip} />
            <Bar width={112} height={16} />
          </View>
          {[0, 1].map((r) => (
            <View key={r} style={styles.row}>
              <Circle size={size.avatar} />
              <View style={styles.bars}>
                <Bar width={140} height={16} />
                <Bar width={200} height={14} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Bar({ width, height }: { width: number; height: number }) {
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

function Circle({ size: box }: { size: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: corner.full,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
}

const styles = StyleSheet.create({
  root: { paddingTop: space[2] },
  summary: { paddingHorizontal: space[4], gap: space[2] },
  figure: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: space[1],
  },
  group: { marginTop: space[8] },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.touchTarget,
    paddingHorizontal: space[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
  },
  bars: { gap: space[2] },
});
