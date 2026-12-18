// No money left to draw: ink stripes that come in from the end (an overspent
// line, an account below zero). Decorative: a word and an amount say it.

import { hatch, lock } from "@pocket/tokens";
import { useId, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Pattern,
  Rect,
  Stop,
} from "react-native-svg";
import { useTheme } from "../theme";

export function FadedHatch({
  ground,
  whole = false,
  strong = false,
}: {
  /** What it fades into. */
  ground: string;
  /** Striped from edge to edge. */
  whole?: boolean;
  /** In the pencil line's own colour, closer: money that would be missing. */
  strong?: boolean;
}) {
  const { pocket, highContrast } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [box, setBox] = useState({ width: 0, height: 0 });
  // 08-data-viz § Hatches: `object`, ink at 18 %; strong, `objectPencil`.
  const look = strong ? hatch.objectPencil : hatch.object;
  const period = look.period;
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box.width || height !== box.height)
          setBox({ width, height });
      }}
    >
      {/* Its box's own size: a drawing in % kept its old height when the text
          size changed with Home open. */}
      <Svg width={box.width || "100%"} height={box.height || "100%"}>
        <Defs>
          <Pattern
            id={`stripes${id}`}
            patternUnits="userSpaceOnUse"
            width={period}
            height={period}
            // The token's angle is CSS's, a gradient's: its stripes run a
            // quarter turn from it, as this upright line turned.
            patternTransform={`rotate(${look.angle + 90})`}
          >
            <Rect
              width={look.line}
              height={period}
              fill={pocket[look.color]}
              fillOpacity={
                strong || !highContrast
                  ? look.opacity
                  : lock.opacity.hatchHighContrast
              }
            />
          </Pattern>
          <LinearGradient id={`edge${id}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.42" stopColor={ground} stopOpacity={1} />
            <Stop offset="0.8" stopColor={ground} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#stripes${id})`} />
        {whole ? null : (
          <Rect width="100%" height="100%" fill={`url(#edge${id})`} />
        )}
      </Svg>
    </View>
  );
}
