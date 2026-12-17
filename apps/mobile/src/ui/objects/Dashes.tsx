// A dashed outline, drawn: a dashed border's dashes are Android's own, longer
// than the prototype's.
import { size } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Rect } from "react-native-svg";

/** A dash and the gap after it. */
export const DASHES = [3, 2.25];

export function Dashes({ color, radius }: { color: string; radius: number }) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const line = size.fieldBorder;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box.width || height !== box.height)
          setBox({ width, height });
      }}
    >
      {box.width > line ? (
        <Svg width={box.width} height={box.height}>
          <Rect
            x={line / 2}
            y={line / 2}
            width={box.width - line}
            height={box.height - line}
            rx={radius - line / 2}
            fill="none"
            stroke={color}
            strokeWidth={line}
            strokeDasharray={DASHES}
          />
        </Svg>
      ) : null}
    </View>
  );
}
