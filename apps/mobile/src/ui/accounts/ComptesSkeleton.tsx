import { pocketPath } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { COPY } from "../copy";
import {
  ONE_COLUMN_AT_FONT_SCALE,
  scaleAtLeast,
  stacksAt,
} from "../font-scale";
import { Pocket } from "../objects/Pocket";
import { useTheme } from "../theme";

const pot = pocketPath({
  width: 113,
  height: 84,
  topRadius: corner.medium,
  depth: 29,
});

/** Only while there is no local snapshot. All of the artwork is still. */
export function ComptesSkeleton() {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const columns = scaleAtLeast(fontScale, ONE_COLUMN_AT_FONT_SCALE)
    ? 1
    : stacksAt(fontScale)
      ? 2
      : 3;
  const inset = (width < 350 ? space[2] : space[3]) / 2;
  const fill = colors.surfaceContainerHigh;
  const track = [styles.track, { backgroundColor: fill }];
  return (
    <View accessible accessibilityLabel={COPY.loading}>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={styles.list}
      >
        <Pocket loading pages={[]} />
        <View style={[styles.grid, { marginHorizontal: -inset }]}>
          {[1, 2, 3].map((place) => (
            <View
              key={place}
              style={{
                width: `${100 / columns}%`,
                height: 84,
                paddingHorizontal: inset,
              }}
            >
              <Svg
                width="100%"
                height={84}
                viewBox="0 0 113 84"
                preserveAspectRatio="none"
              >
                <Path d={pot} fill={fill} />
              </Svg>
            </View>
          ))}
        </View>
        <View style={styles.tracks}>
          <View style={track} />
          <View style={track} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4], gap: size.sectionGap },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space[4] },
  tracks: { gap: size.spendingBarGap },
  track: { height: size.spendingBar, borderRadius: corner.small },
});
