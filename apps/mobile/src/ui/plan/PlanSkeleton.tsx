import { corner, size, space } from "@pocket/tokens";
import { View } from "react-native";
import { COPY } from "../copy";
import { Pocket } from "../objects/Pocket";
import { useTheme } from "../theme";

export function PlanSkeleton() {
  const { colors } = useTheme();
  const block = {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: corner.small,
  };
  return (
    <View
      accessible
      accessibilityLabel={COPY.loading}
      style={{ paddingHorizontal: space[4], gap: space[6] + space.half }}
    >
      <Pocket loading pages={[]} />
      {[1, 2].map((n) => (
        <View key={n} style={{ gap: space.half }}>
          <View
            style={[
              block,
              {
                width:
                  n === 1
                    ? size.yearGridColumn + space.half
                    : size.tooltipPlainMaxWidth - space["1half"],
                height: space[5] + space.half,
                marginBottom: space[2],
              },
            ]}
          />
          <View style={[block, { height: size.touchTarget }]} />
          <View style={[block, { height: size.touchTarget }]} />
        </View>
      ))}
    </View>
  );
}
