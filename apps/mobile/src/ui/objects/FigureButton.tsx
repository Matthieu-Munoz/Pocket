// The figure (pocket-objects § Figure button): the one number the screen is
// for, on a highlighter stroke that came in from the margin. The stroke is
// the button; the label over it is text. Short of money the stroke is
// hatched, at zero it is gone, and another month's figure has none.
//
// - After a write made on the phone the digits roll, a sync cross-fades the
//   figure (`home.balance.local`, `sync.remote.edit`), and the new value is
//   said once. A change that leaves the figure as it was moves nothing.
// - The stroke follows the number's width; short of money it fades out as the
//   hatch settles in, and at zero it only fades.
// - Pressed, the stroke goes 5 back towards the edge it came from
//   (`home.objects.press`); a scroll that begins on it lets go.
// - The size is found while the figure is laid out, unseen, then drawn.
import type { FigureView } from "@pocket/shared";
import { hatch, lock, motion, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type Ref,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Defs, G, Path, Pattern, Rect } from "react-native-svg";
import { textStyle } from "../fonts";
import { boxNow } from "../layout-now";
import { springFor, springLayout } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { NNBSP } from "../pocket/separator";
import type { ViewInstance } from "../splash/target";
import { CrossFade } from "../system/CrossFade";
import { Fade } from "../system/Fade";
import { useKeyboardFocus } from "../system/FocusRing";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { figureParts, figureType, fitFigure } from "./figure-fit";
import { figureGlyphs } from "./figure-glyphs";
import { type FigureStyle, Odometer, ROLL_MS } from "./Odometer";
import { figureFont, objectTextStyle } from "./object-type";
import { type HeroState, heroChange } from "./roll";
import { usePocketInk } from "./tone";

const FADE_IN = springLayout(
  FadeIn,
  motion.expressive.effectsDefault,
).reduceMotion(ReduceMotion.Never);
const PRESS = springFor(motion.expressive.spatialFast);
/** The stroke follows its number: money never overshoots. */
const FOLLOW = {
  ...springFor(motion.standard.spatialFast),
  overshootClamping: true,
};
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How far the pressed stroke goes back, and how far it comes from. */
const TRAVEL = lock.size.figureTravel;
const MARGIN = lock.size.figureMargin;
/** Above and below the digits; between the digits, the chevron and the end. */
const PAD = lock.size.figurePad;
const GAP = space["1half"];
const CHEVRON = size.icon - GAP;
const OVERDRAW = space[3];

export type FigureButtonProps = {
  view: FigureView;
  /** The month shown: another one cross-fades. */
  month: string;
  /** Changes with each write made on the phone (it rolls the figure). */
  writeKey: string;
  /** Opens what `view.opens` says. */
  onPress: () => void;
  /** The button itself, for the focus once no slip is left. */
  ref?: Ref<HostInstance>;
};

type Roll = { kind: "roll" | "fade" | "none"; from: string; to: string };

/** How the figure goes to its new value, and the value said once. */
function useFigureMotion(view: FigureView, month: string, writeKey: string) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const state: HeroState = { month, amount: view.amount, key: writeKey };
  const shown = useRef<{ state: HeroState; text: string } | null>(null);
  const waiting = useRef<Roll["kind"] | null>(null);
  const [move, setMove] = useState<Roll & { id: number }>({
    kind: "none",
    from: view.text,
    to: view.text,
    id: 0,
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the figure's state
  useLayoutEffect(() => {
    const before = shown.current;
    const change = heroChange(before?.state ?? null, state);
    shown.current = { state, text: view.text };
    if (change === "none") return;
    if (before?.state.amount !== view.amount)
      AccessibilityInfo.announceForAccessibility(view.announced);
    const kind = change === "roll" && !reduced ? "roll" : "fade";
    // Under another screen (Add), it waits for this one to show again.
    waiting.current = focused ? null : kind;
    setMove((m) => ({
      kind: focused ? kind : "none",
      from: before?.text ?? view.text,
      to: view.text,
      id: focused ? m.id + 1 : m.id,
    }));
  }, [view.text, view.amount, month, writeKey]);
  useEffect(() => {
    const kind = waiting.current;
    if (!focused || kind === null) return;
    waiting.current = null;
    setMove((m) => ({ ...m, kind, id: m.id + 1 }));
  }, [focused]);
  // Once rolled, the still figure again; at once when nothing shows it.
  const { id, kind } = move;
  useEffect(() => {
    if (kind !== "roll") return;
    const still = () =>
      setMove((m) => (m.id === id ? { ...m, kind: "none" } : m));
    if (reduced || !focused) {
      still();
      return;
    }
    const timer = setTimeout(still, ROLL_MS);
    return () => clearTimeout(timer);
  }, [id, kind, reduced, focused]);
  return move;
}

type Fit = { key: string; size: number; wrap: boolean };

/** The size the figure fits its pocket at, measured before it shows. */
function useFigureFit(view: FigureView) {
  const window = useWindowDimensions();
  const base = figureType(view.amount, window.width);
  const full = base.euros.fontSize;
  const [pocket, setPocket] = useState(0);
  const opens = view.opens !== null;
  const room = pocket - space[5] - PAD - (opens ? GAP + CHEVRON : 0);
  const key = `${view.text}|${view.look}|${pocket}|${window.fontScale}|${opens}`;
  const probe = useRef<ViewInstance | null>(null);
  const [tried, setTried] = useState({ key: "", size: full });
  const trying = tried.key === key ? tried.size : full;
  const [fit, setFit] = useState<Fit>({ key: "", size: full, wrap: false });
  const measured = (width: number) => {
    if (pocket <= 0 || width <= 0) return;
    const next = fitFigure(trying, width, room);
    if (next !== trying) {
      setTried({ key, size: next });
      return;
    }
    const wrap = width > room;
    if (fit.key !== key || fit.size !== next || fit.wrap !== wrap)
      setFit({ key, size: next, wrap });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: one read for each size tried
  useLayoutEffect(() => {
    measured(boxNow(probe.current).width);
  }, [key, trying]);
  return { base, fit, trying, probe, probeKey: key, measured, setPocket };
}

/** The rolling cents' line, of their size: their digits with some room. */
const CENTS_LINE = lock.ratio.centsLine;
/** A short figure's frame: `hatch.objectOnBrand` (08-data-viz § Hatches). */
const ON_BRAND = hatch.objectOnBrand;

export function FigureButton({
  view,
  month,
  writeKey,
  onPress,
  ref,
}: FigureButtonProps) {
  const { pocket } = useTheme();
  const ink = usePocketInk();
  const reduced = useReducedMotion();
  const move = useFigureMotion(view, month, writeKey);
  const { base, fit, trying, probe, probeKey, measured, setPocket } =
    useFigureFit(view);
  const { look, opens } = view;
  const color =
    look === "swipe"
      ? pocket.onHeroSwipe
      : look === "pencil"
        ? ink.pencil
        : ink.content;
  const pencil = look === "pencil";
  const typeAt = (at: number) => {
    const ratio = at / base.euros.fontSize;
    const euros = {
      fontFamily: figureFont(pencil ? "planned" : "real", "whole"),
      fontSize: at,
      lineHeight: base.euros.lineHeight * ratio,
      letterSpacing: base.euros.letterSpacing * ratio,
      color,
      fontVariant: ["proportional-nums" as const],
    };
    const cents = {
      ...euros,
      fontFamily: figureFont(pencil ? "planned" : "real", "cents"),
      fontSize: base.cents.fontSize * ratio,
      letterSpacing: 0,
    };
    return { euros, cents };
  };
  const at = typeAt(fit.size);
  // A digit and a comma are taller than their line, and Android cuts a text at
  // its line: both figures get room around it, which the stroke doesn't count.
  const roomy = { lineHeight: at.euros.lineHeight + 2 * OVERDRAW };
  const still = {
    euros: { ...at.euros, ...roomy },
    cents: { ...at.cents, ...roomy },
  };
  // A slanted € leans out of its width, where it is cut too.
  const slanted = pencil ? <Text style={still.cents}>{NNBSP}</Text> : null;
  const measure = typeAt(trying);
  const parts = figureParts(view.text);

  // ---- the press ----
  const travel = useSharedValue(0);
  const back = (to: number) => {
    travel.value = reduced ? 0 : withSpring(to, PRESS);
  };
  const stroke = useAnimatedStyle(() => ({
    transform: [{ translateX: travel.value }],
  }));
  const { focused, focusProps } = useKeyboardFocus();

  const figure =
    move.kind === "roll" && !fit.wrap ? (
      <View style={styles.roomy}>
        <Odometer
          from={move.from}
          to={move.to}
          euroStyle={{ ...at.euros, ...roomy }}
          // On the euros' baseline, and no taller than their line.
          centsStyle={{
            ...at.cents,
            lineHeight: at.cents.fontSize * CENTS_LINE,
          }}
        />
      </View>
    ) : (
      <Animated.View
        key={`${month}-${move.id}`}
        entering={move.kind === "fade" ? FADE_IN : undefined}
      >
        <Text
          {...(fit.wrap ? {} : { numberOfLines: 1, ellipsizeMode: "clip" })}
          style={[at.euros, roomy, styles.roomy]}
        >
          <Digits text={fit.wrap ? parts.euros : view.text} {...still} />
          {slanted}
        </Text>
        {fit.wrap ? (
          <Text style={[at.cents, roomy, styles.roomy]}>
            <Digits text={parts.cents} {...still} />
            {slanted}
          </Text>
        ) : null}
      </Animated.View>
    );

  const inside = (
    <>
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, stroke]}
      >
        <Fade slow shown={look === "swipe"} style={StyleSheet.absoluteFill}>
          <Stroke short={false} focused={focused} />
        </Fade>
        <Fade slow shown={look === "short"} style={StyleSheet.absoluteFill}>
          <Stroke short focused={focused} />
        </Fade>
      </Animated.View>
      {figure}
      {opens ? (
        <View style={styles.chevron}>
          <Icon name="chevron_right" color={color} />
        </View>
      ) : null}
    </>
  );
  return (
    <View onLayout={(e) => setPocket(e.nativeEvent.layout.width)}>
      <Text
        // TalkBack moves from heading to heading: this one is the figure's.
        accessibilityRole="header"
        style={[objectTextStyle("name"), styles.label, { color: ink.content }]}
      >
        {view.label}
      </Text>
      {/* Unseen, on one line in a box wider than any figure: its width is
          the figure's at the size tried. */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}
      >
        <Text
          key={`${probeKey}|${trying}`}
          ref={probe}
          style={measure.euros}
          onTextLayout={(e: TextLayoutEvent) =>
            measured(
              e.nativeEvent.lines.reduce((w, l) => Math.max(w, l.width), 0),
            )
          }
        >
          <Digits text={view.text} {...measure} />
        </Text>
      </View>
      {opens ? (
        <Pressable
          ref={ref}
          {...focusProps}
          accessibilityRole="button"
          accessibilityLabel={view.spoken}
          onPress={onPress}
          onPressIn={() => back(-TRAVEL)}
          onPressOut={() => back(0)}
          style={styles.figure}
        >
          {inside}
          {focused && look !== "swipe" && look !== "short" ? (
            <View
              pointerEvents="none"
              style={[styles.ring, { borderColor: ink.content }]}
            />
          ) : null}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={view.spoken} style={styles.figure}>
          {inside}
        </View>
      )}
      {view.under.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a line is its place
        <CrossFade key={i} quiet value={line}>
          <Text
            // A past month's name has its outcome; no other has this line.
            importantForAccessibility={look === "past" ? "no" : "auto"}
            style={[
              textStyle("bodyLarge"),
              styles.under,
              i === 0 && styles.firstUnder,
              {
                color:
                  ink.month === "past" ? withOpacity(color, 0.77) : ink.pencil,
              },
            ]}
          >
            {widenSeparators(line, textStyle("bodyLarge"))}
          </Text>
        </CrossFade>
      ))}
    </View>
  );
}

/**
 * The figure's characters, each in a span of its own: Android kerns inside a
 * span only, and the rolling digits, one by one, can't be.
 */
function Digits({
  text,
  euros,
  cents,
}: {
  text: string;
  euros: FigureStyle;
  cents: FigureStyle;
}) {
  return figureGlyphs(text, euros, cents).map((glyph, i) => (
    <Text
      // biome-ignore lint/suspicious/noArrayIndexKey: characters are positions
      key={i}
      style={[glyph.cents ? cents : null, { letterSpacing: glyph.after }]}
    >
      {glyph.char}
    </Text>
  ));
}

/** Its end uneven: a highlighter lifted. */
function strokePath(w: number, height: number): string {
  "worklet";
  return `M0 0H${w - 14}A14 17 0 0 1 ${w} 17V${height - 13}A12 13 0 0 1 ${w - 12} ${height}H0Z`;
}

/**
 * The stroke, from outside the pocket's edge to just after the chevron: its
 * end uneven, the whole of it slightly askew. The focus ring is drawn inside.
 */
function Stroke({ short, focused }: { short: boolean; focused: boolean }) {
  const { pocket } = useTheme();
  const id = `stroke${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width, height } = box;
  // The drawing's room around the stroke, so the slant isn't cut.
  const room = space[2];
  const w = width + MARGIN - space.half;
  const reduced = useReducedMotion();
  // Null until it is laid out, where it is then drawn, still.
  const painted = useSharedValue<number | null>(null);
  // The drawing's own room: never narrower than what is still painted in it.
  const [canvas, setCanvas] = useState(0);
  if (w > canvas) setCanvas(w);
  const shown = width > 0;
  useLayoutEffect(() => {
    if (!shown) return;
    painted.value =
      reduced || painted.get() === null ? w : withSpring(w, FOLLOW);
  }, [shown, w, reduced, painted]);
  const outline = useAnimatedProps(() => ({
    d: strokePath(painted.value ?? w, height),
  }));
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const next = e.nativeEvent.layout;
        if (next.width !== width || next.height !== height)
          setBox({ width: next.width, height: next.height });
      }}
    >
      {width > 0 ? (
        <Svg
          width={canvas + 2 * room}
          height={height + 2 * room}
          viewBox={`${-room} ${-room} ${canvas + 2 * room} ${height + 2 * room}`}
          style={{ position: "absolute", left: -MARGIN - room, top: -room }}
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
            <AnimatedPath
              testID="figure-stroke"
              animatedProps={outline}
              fill={short ? `url(#${id})` : pocket.heroSwipe}
              stroke={short ? withOpacity(pocket.onBrand, 0.5) : undefined}
              strokeWidth={short ? size.fieldBorder : 0}
            />
            {focused ? (
              <Rect
                x={MARGIN + 6}
                y={5}
                width={w - MARGIN - 13}
                height={height - 10}
                rx={lock.corner.figure}
                fill="none"
                stroke={short ? pocket.onBrand : pocket.onHeroSwipe}
                strokeWidth={size.fieldBorderFocus}
              />
            ) : null}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    paddingTop: lock.space.cardTop,
    paddingHorizontal: space[5],
  },
  measure: {
    position: "absolute",
    opacity: 0,
    left: -9999,
    width: 4000,
    flexDirection: "row",
  },
  figure: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: GAP,
    marginTop: space[2],
    minHeight: size.touchTarget,
    paddingVertical: PAD,
    // The digits' own left side bearing is taken back.
    paddingLeft: space[5] - space[1],
    paddingRight: space[5],
  },
  roomy: { marginVertical: -OVERDRAW },
  chevron: { marginRight: -GAP, opacity: lock.opacity.figureChevron },
  ring: {
    ...StyleSheet.absoluteFill,
    margin: space["1half"],
    borderWidth: size.fieldBorderFocus,
    borderRadius: space[3],
  },
  firstUnder: { marginTop: lock.space.inner },
  under: {
    fontSize: lock.fontSize.figureUnder,
    lineHeight: lock.lineHeight.figureUnder,
    paddingHorizontal: space[5],
  },
});
