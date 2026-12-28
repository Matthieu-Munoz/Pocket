// A colour that comes over another in the same place: a segment made, a month
// reached. It fades there; at once with animations removed.
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import { FadeTo } from "../system/FadeTo";
import { useReducedMotion } from "../system/useReducedMotion";

export function Shade({
  opacity,
  style,
}: {
  opacity: number;
  style: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  if (reduced)
    return (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, style, { opacity }]}
      />
    );
  return <FadeTo layer opacity={opacity} style={style} />;
}
