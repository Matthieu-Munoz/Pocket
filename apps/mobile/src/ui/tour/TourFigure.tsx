// The pocket's figure, as Home draws it (`FigureButton`), with the count the
// tour's gestures move: the pay goes in, a colour takes its part, the example
// empties (`setup.tour.*`). No button here, and nothing to measure: it counts,
// so its size comes from the glyphs' widths. TalkBack finds the figure it is
// going to; the sentence says what happened.
import { type Cents, formatMoney, spokenMoney } from "@pocket/shared";
import { hatch, lock, motion, size, space } from "@pocket/tokens";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Defs, G, Path, Pattern, Rect } from "react-native-svg";
import { springFor } from "../motion";
import { figureType, fitFigure, wholeParts } from "../objects/figure-fit";
import { figureGlyphs } from "../objects/figure-glyphs";
import { figureFont } from "../objects/object-type";
import { Fade } from "../system/Fade";
import { useCount } from "../system/useCount";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { tourLock } from "./lock";

/** The stroke is drawn from the left, and dries from the right. */
const DRAWN = {
  ...springFor(motion.standard.spatialSlow),
  overshootClamping: true,
};
const PAD = lock.size.figurePad;
const MARGIN = lock.size.figureMargin;
/** Android cuts a text at its line, and a digit is taller than this one. */
const OVERDRAW = space[3];
const ON_BRAND = hatch.objectOnBrand;
/** The 0 of an empty pocket, in the pocket's own white. */
const dryInk = 0.55;

/** Near enough the widths of the figure's glyphs, in em, to fit its size. */
const widthOf = (text: string) =>
  [...text].reduce(
    (sum, c) => sum + (/\d/.test(c) ? 0.66 : c === "€" ? 0.7 : 0.2),
    0,
  );

/** `dry`: nothing in the pocket; `short`: it doesn't reach the month's end. */
export type FigureLook = "swipe" | "short" | "dry";

export function TourFigure({
  value,
  look,
  held,
  scope,
  drying,
  room,
}: {
  value: Cents;
  look: FigureLook;
  /** A finger is colouring a line: the figure goes down with it. */
  held: boolean;
  /** The gesture: another one shows its figure at once. */
  scope: number;
  /** The end: the figure falls to 0 and the stroke dries. */
  drying: boolean;
  /** The pocket's width. */
  room: number;
}) {
  const { pocket } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const drawnIn = useRef(scope);
  const count = useCount(
    value,
    held ? "held" : `${scope} ${value}`,
    !held && (drying || drawnIn.current === scope),
  );
  useLayoutEffect(() => {
    drawnIn.current = scope;
  }, [scope]);
  // To the euro on the way, exact once there.
  const shown = count === value ? value : Math.round(count / 100) * 100;
  const text = formatMoney(Math.abs(shown));
  const base = figureType(shown, width);
  const parts = wholeParts(text);
  const wide =
    (widthOf(parts.euros) * base.euros.fontSize +
      widthOf(parts.cents) * base.cents.fontSize) *
    fontScale;
  const at = fitFigure(base.euros.fontSize, wide, room - 2 * space[5]);
  const ratio = at / base.euros.fontSize;
  const color = look === "swipe" ? pocket.onHeroSwipe : pocket.onBrand;
  const euros = {
    fontFamily: figureFont("real", "whole"),
    fontSize: at,
    lineHeight: base.euros.lineHeight * ratio + 2 * OVERDRAW,
    letterSpacing: base.euros.letterSpacing * ratio,
    color,
    fontVariant: ["proportional-nums" as const],
  };
  const cents = {
    ...euros,
    fontFamily: figureFont("real", "cents"),
    fontSize: base.cents.fontSize * ratio,
    letterSpacing: 0,
  };
  return (
    <View
      testID="tour-figure"
      accessible
      accessibilityLabel={spokenMoney(Math.abs(value))}
      style={styles.figure}
    >
      <Strokes look={look} />
      <Text
        importantForAccessibility="no"
        numberOfLines={1}
        ellipsizeMode="clip"
        style={[euros, styles.roomy, look === "dry" && { opacity: dryInk }]}
      >
        {figureGlyphs(text, euros, cents, "hero", parts).map((glyph, i) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: characters are positions
            key={i}
            style={[glyph.cents && cents, { letterSpacing: glyph.after }]}
          >
            {glyph.char}
          </Text>
        ))}
      </Text>
    </View>
  );
}

/** The highlighter behind the figure, or its hatch; none in a dry pocket. */
function Strokes({ look }: { look: FigureLook }) {
  const reduced = useReducedMotion();
  const to = look === "dry" ? 0 : 1;
  const drawn = useSharedValue(to);
  const was = useRef(to);
  useLayoutEffect(() => {
    if (was.current === to) return;
    was.current = to;
    drawn.value = reduced ? to : withSpring(to, DRAWN);
  }, [to, reduced, drawn]);
  const across = useAnimatedStyle(() => ({
    transform: [{ scaleX: drawn.value }],
  }));
  // While it dries, it is still what it was; drawn, it only grows.
  const [last, setLast] = useState<FigureLook>(look === "dry" ? "swipe" : look);
  if (look !== "dry" && look !== last) setLast(look);
  const layer = (short: boolean) =>
    reduced ? (
      (last === "short") === short ? (
        <Stroke short={short} />
      ) : null
    ) : (
      <Fade
        slow
        shown={(last === "short") === short}
        style={StyleSheet.absoluteFill}
      >
        <Stroke short={short} />
      </Fade>
    );
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.stroke, across]}
    >
      {layer(false)}
      {layer(true)}
    </Animated.View>
  );
}

/** From outside the pocket's edge, its end uneven, the whole slightly askew. */
function Stroke({ short }: { short: boolean }) {
  const { pocket } = useTheme();
  const id = `tour${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { height } = box;
  const w = box.width + MARGIN - space.half;
  // Around the drawing, so its slant isn't cut.
  const room = space[2];
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const next = e.nativeEvent.layout;
        if (next.width !== box.width || next.height !== height)
          setBox({ width: next.width, height: next.height });
      }}
    >
      {box.width > 0 ? (
        <Svg
          width={w + 2 * room}
          height={height + 2 * room}
          viewBox={`${-room} ${-room} ${w + 2 * room} ${height + 2 * room}`}
          style={[styles.drawing, { left: -MARGIN - room, top: -room }]}
        >
          {short ? (
            <Defs>
              <Pattern
                id={id}
                patternUnits="userSpaceOnUse"
                width={ON_BRAND.period}
                height={ON_BRAND.period}
                patternTransform={`rotate(${ON_BRAND.angle + 90})`}
              >
                <Rect
                  width={ON_BRAND.line}
                  height={ON_BRAND.period}
                  fill={pocket[ON_BRAND.color]}
                  fillOpacity={ON_BRAND.opacity}
                />
              </Pattern>
            </Defs>
          ) : null}
          <G
            transform={`translate(${w / 2} ${height / 2}) skewX(-4) rotate(-0.45) translate(${-w / 2} ${-height / 2})`}
          >
            <Path
              d={`M0 0H${w - 14}A14 17 0 0 1 ${w} 17V${height - 13}A12 13 0 0 1 ${w - 12} ${height}H0Z`}
              fill={short ? `url(#${id})` : pocket.heroSwipe}
              stroke={short ? withOpacity(pocket.onBrand, 0.5) : undefined}
              strokeWidth={short ? size.fieldBorder : 0}
            />
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  figure: {
    alignSelf: "flex-start",
    justifyContent: "center",
    marginTop: space[2],
    // 2 000 € is drawn smaller than 600 €: the pocket keeps its height.
    minHeight: tourLock.front.stroke,
    paddingVertical: PAD,
    // The digits' own left side bearing is taken back.
    paddingLeft: space[5] - space[1],
    paddingRight: space[5],
  },
  roomy: { marginVertical: -OVERDRAW },
  stroke: { transformOrigin: "0% 50%" },
  drawing: { position: "absolute" },
});
