import { View } from "react-native";
import { COPY } from "../copy";
import { Pocket } from "../objects/Pocket";
import { useTheme } from "../theme";

export function PlanSkeleton() {
  const { colors } = useTheme();
  const block = {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: 8,
  };
  return (
    <View
      accessible
      accessibilityLabel={COPY.loading}
      style={{ paddingHorizontal: 16, gap: 26 }}
    >
      <Pocket loading pages={[]} />
      {[1, 2].map((n) => (
        <View key={n} style={{ gap: 2 }}>
          <View
            style={[
              block,
              { width: n === 1 ? 98 : 194, height: 22, marginBottom: 8 },
            ]}
          />
          <View style={[block, { height: 48 }]} />
          <View style={[block, { height: 48 }]} />
        </View>
      ))}
    </View>
  );
}
