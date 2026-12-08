// The pocket mark in color (rebrand spec § Iconography): a body and the
// Surligneur bar across its top. On a brand surface the body is onBrand.
import Svg, { Path } from "react-native-svg";
import { MARK_BAR, MARK_BODY, MARK_VIEWBOX } from "./mark";

export function PocketMark({
  size,
  body,
  bar,
}: {
  size: number;
  body: string;
  bar: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={MARK_VIEWBOX}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={MARK_BODY} fill={body} />
      <Path d={MARK_BAR} fill={bar} />
    </Svg>
  );
}
