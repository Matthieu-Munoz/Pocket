// No money left to draw: ink stripes that come in from the end (an overspent
// line, an account below zero). Decorative: a word and an amount say it.
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Pattern,
  Rect,
  Stop,
} from "react-native-svg";
import { useTheme } from "../theme";

const PERIOD = 8;

export function FadedHatch({
  ground,
  whole = false,
}: {
  /** What it fades into. */
  ground: string;
  /** Striped from edge to edge. */
  whole?: boolean;
}) {
  const { pocket, highContrast } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern
            id={`stripes${id}`}
            patternUnits="userSpaceOnUse"
            width={PERIOD}
            height={PERIOD}
            patternTransform="rotate(38)"
          >
            <Rect
              width={1.5}
              height={PERIOD}
              fill={pocket.over}
              fillOpacity={highContrast ? 0.6 : 0.2}
            />
          </Pattern>
          <LinearGradient id={`fade${id}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.42" stopColor={ground} stopOpacity={1} />
            <Stop offset="0.8" stopColor={ground} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#stripes${id})`} />
        {whole ? null : (
          <Rect width="100%" height="100%" fill={`url(#fade${id})`} />
        )}
      </Svg>
    </View>
  );
}
