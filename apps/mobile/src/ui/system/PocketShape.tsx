// The pocket shape (rebrand spec § Shape): a flat top with rounded corners,
// straight sides and an arched bottom, drawn with react-native-svg behind its
// children at whatever size layout gives it. Tones: the brand pocket (Encre,
// the screen's one brand surface), the white object, or a group's fill.
import { pocketPath } from "@pocket/shared";
import { type ReactNode, useState } from "react";
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import {
  type PocketTone,
  pocketDepth,
  pocketTopRadius,
  toneColors,
} from "./pocket-shape";

export type PocketShapeProps = {
  tone: PocketTone;
  /** The top corners. Default: the brand pocket's on a square, `corner.large` (16dp) on a card. */
  topRadius?: number;
  /** The bottom arch's depth; by default a half circle on a square, a quarter of the height on a wide card. */
  depth?: number;
  /** Overrides the tone's fill (the press base under the Add button). */
  fill?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function PocketShape({
  tone,
  topRadius,
  depth,
  fill,
  style,
  children,
}: PocketShapeProps) {
  const theme = useTheme();
  const [box, setBox] = useState<{ width: number; height: number } | null>(
    null,
  );
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || box.width !== width || box.height !== height)
      setBox({ width, height });
  };
  const color = fill ?? toneColors(tone, theme).fill;
  return (
    <View onLayout={onLayout} style={style}>
      {box && box.width > 0 && box.height > 0 ? (
        <Svg
          width={box.width}
          height={box.height}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path
            d={pocketPath({
              width: box.width,
              height: box.height,
              topRadius: pocketTopRadius(box.width, box.height, topRadius),
              depth: pocketDepth(box.width, box.height, depth),
            })}
            fill={color}
          />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}
