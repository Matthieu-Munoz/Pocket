// The overspend hatch (round 2, item 7, option a: plan § Approved designs ›
// Item 7): stripes at 135° (bottom-left to top-right) filling their box, as a
// `react-native-svg` pattern. The line bar's segment and the sentence's
// swatch draw `pocket.over` on `pocket.overTrack` (`OVER_HATCH`, 2dp every
// 5dp); the hero's negative swipe draws `pocket.onBrand` at 38 % on the blue
// (`OVER_HERO_HATCH`, 2.5dp every 7dp). Decorative. And the overspend
// sentence, ink weight 600 led by the swatch, and the overspend tag.
import {
  OVER_HATCH,
  OVER_SWATCH_CORNER,
  OVER_TAG_PADDING_Y,
} from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";
import { amountFamily, amountTextStyle, textFamily, textStyle } from "../fonts";
import { useTheme } from "../theme";
import { widenSeparators } from "./MoneyText";

export function Hatch({
  color,
  track,
  opacity = 1,
  geometry = OVER_HATCH,
}: {
  /** The stripes' colour. */
  color: string;
  /** The ground between them; none: transparent. */
  track?: string;
  /** The stripes' opacity. */
  opacity?: number;
  geometry?: { angle: number; line: number; period: number };
}) {
  const id = `hatch${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { angle, line, period } = geometry;
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        {/* A vertical stripe per tile, turned so the CSS angle's stripes match. */}
        <Pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width={period}
          height={period}
          patternTransform={`rotate(${angle - 90})`}
        >
          {track ? <Rect width={period} height={period} fill={track} /> : null}
          <Rect
            x={0}
            y={0}
            width={line}
            height={period}
            fill={color}
            fillOpacity={opacity}
          />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * The hatch swatch leading an overspend sentence (_20 € de plus que prévu_):
 * 12dp (`space.3`), a 3dp corner, the bar's hatch, so the words point at it.
 */
export function OverSwatch() {
  const { pocket } = useTheme();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={styles.swatch}
    >
      <Hatch color={pocket.over} track={pocket.overTrack} />
    </View>
  );
}

/**
 * _20 € de plus que prévu_, _8 € de plus cette semaine_: `bodyMedium`
 * weight 600 in `pocket.over`, led by the swatch (Line row; Activity
 * filtered by a line repeats it under its summary).
 */
export function OverSentence({ text }: { text: string }) {
  const { pocket } = useTheme();
  return (
    <View style={styles.sentence}>
      <OverSwatch />
      <Text
        style={[
          textStyle("bodyMedium"),
          styles.semiBold,
          styles.sentenceText,
          { color: pocket.over },
        ]}
      >
        {widenSeparators(text, textStyle("bodyMedium"))}
      </Text>
    </View>
  );
}

/**
 * The overspend tag: `amount.small` weight 600 in `pocket.over` on
 * `surfaceContainerHigh`, `corner.small`, 1dp × 6dp. Home's line row:
 * `+20 €` before _sur 60 €_. Add's line choice: led by the swatch,
 * _20 € de plus_ (`swatch`: 4dp before it, as drawn). Not spoken on its
 * own: the row's label says it.
 */
export function OverTag({
  text,
  swatch = false,
}: {
  text: string;
  swatch?: boolean;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View
      style={[
        styles.tag,
        swatch ? styles.tagSwatch : null,
        { backgroundColor: colors.surfaceContainerHigh },
      ]}
    >
      {swatch ? <OverSwatch /> : null}
      <Text
        numberOfLines={1}
        style={[
          amountTextStyle("small", "real"),
          styles.semiBoldAmount,
          { color: pocket.over },
        ]}
      >
        {widenSeparators(text, amountTextStyle("small", "real"))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: corner.small,
    paddingVertical: OVER_TAG_PADDING_Y,
    paddingHorizontal: space["1half"],
    flexShrink: 0,
  },
  tagSwatch: { paddingStart: space[1], paddingEnd: space["1half"] },
  // `amount.small` at weight 600: the static instance.
  semiBoldAmount: { fontFamily: amountFamily("real", true) },
  sentence: { flexDirection: "row", alignItems: "center", gap: space[2] },
  sentenceText: { flexShrink: 1 },
  // `bodyMedium` at weight 600: the static instance, no synthesized weight.
  semiBold: { fontFamily: textFamily(600) },
  swatch: {
    width: space[3],
    height: space[3],
    borderRadius: OVER_SWATCH_CORNER,
    overflow: "hidden",
  },
});
