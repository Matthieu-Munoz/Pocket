// Under a header with content below it (system-components § The quiet header,
// everywhere): an 18dp fade from the page's colour to clear, over the top of
// the content; a 1dp `outline` line in high contrast. `shown` goes 0 to 1.
// It takes no touch and says nothing.
import { StyleSheet } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { headerEdge } from "../system/top-app-bar";
import { useTheme } from "../theme";

export function HeaderEdge({ shown }: { shown: SharedValue<number> }) {
  const edge = headerEdge(useTheme());
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View
      testID="header-edge"
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.edge,
        { height: edge.height },
        edge.kind === "line" ? { backgroundColor: edge.color } : null,
        style,
      ]}
    >
      {edge.kind === "fade" ? (
        <Svg width="100%" height={edge.height}>
          <Defs>
            <LinearGradient id="headerFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={edge.color} stopOpacity={1} />
              <Stop offset="1" stopColor={edge.color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width="100%"
            height={edge.height}
            fill="url(#headerFade)"
          />
        </Svg>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: { position: "absolute", top: 0, left: 0, right: 0 },
});
