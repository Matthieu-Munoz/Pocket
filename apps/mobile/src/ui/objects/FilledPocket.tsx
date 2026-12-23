// A pot as a small pocket filled up to its goal (pocket-objects § Filled
// pocket). Three to a row, two from 160 % text. Pressed, its ripple
// (`home.objects.press`).
import type { FilledPocketView, Id } from "@pocket/shared";
import { pocketPath } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useId, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedProps,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor, timingFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { useLevel, useLevelGone } from "./level-motion";
import { objectTextStyle } from "./object-type";

const W = size.potPocketWidth;
const H = size.potPocketHeight;
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const LEVEL = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const TWO_A_ROW_AT = lock.ratio.twoARowAt;

export type FilledPocketsProps = {
  pots: readonly FilledPocketView[];
  /** _Toutes les poches (9)_, when there are more. */
  all?: string | null;
  onPot: (id: Id) => void;
  onAll?: () => void;
  /** A yellow lid on a pot that reached its goal. Off by default. */
  lids?: boolean;
};

export function FilledPockets({
  pots,
  all,
  onPot,
  onAll,
  lids = false,
}: FilledPocketsProps) {
  const { fontScale } = useWindowDimensions();
  const columns = Math.round(fontScale * 100) >= TWO_A_ROW_AT * 100 ? 2 : 3;
  return (
    <View style={styles.pots}>
      <View style={styles.grid}>
        <RowMotion scope="" cell={() => ({ width: `${100 / columns}%` })}>
          {pots.map((pot) => (
            <FilledPocket
              key={pot.id}
              view={pot}
              lid={lids}
              onPress={() => onPot(pot.id)}
            />
          ))}
        </RowMotion>
      </View>
      {all && onAll ? (
        <Button variant="text" flush="start" label={all} onPress={onAll} />
      ) : null}
    </View>
  );
}

export type FilledPocketProps = {
  view: FilledPocketView;
  onPress: () => void;
  lid?: boolean;
};

export function FilledPocket({
  view,
  onPress,
  lid = false,
}: FilledPocketProps) {
  const { colors, pocket } = useTheme();
  const amount = amountTextStyle("pot", "real");
  return (
    <RingPressable
      ring={{ radius: corner.slip, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      onPress={onPress}
      style={styles.pot}
    >
      <FilledPocketArt
        variant="home"
        view={view}
        lid={lid && view.level >= 1}
      />
      {/* The name takes what its row leaves: the amounts share one line. */}
      <View testID="pot-name" style={styles.nameRoom}>
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.name,
            { color: colors.onSurface },
          ]}
        >
          {view.name}
        </Text>
      </View>
      <CrossFade value={view.amount} align="center">
        <Text style={[amount, styles.amount, { color: colors.onSurface }]}>
          {widenSeparators(view.amount, amount)}
        </Text>
      </CrossFade>
      <CrossFade value={view.goal} align="center">
        <Text style={[GOAL, { color: pocket.pencil }]}>
          {widenSeparators(view.goal, GOAL)}
        </Text>
      </CrossFade>
    </RingPressable>
  );
}

type ArtProps = {
  view: FilledPocketView;
  variant: "home" | "list" | "detail";
  /** A full pot may have no goal. Comptes supplies its actual reached flag. */
  lid?: boolean;
  laterLevel?: number | null;
  /**
   * Both levels are what the person's choice makes of the pot (Clôture's
   * share, AS31): they move together, this long, when the change is `own`.
   */
  trial?: { ms: number; own: boolean };
};

const shapes = {
  home: { width: W, height: H, topRadius: 10, depth: 30, icon: size.icon },
  list: {
    width: lock.size.filledPocketWidth,
    height: lock.size.filledPocketHeight,
    topRadius: corner.medium,
    depth: 30,
    icon: 22,
  },
  detail: {
    width: lock.size.filledPocketWide,
    height: size.potPage,
    topRadius: corner.large,
    depth: 40,
    icon: 28,
  },
};

/** Decorative only. The caller owns the label, touch target and pressed state. */
export function FilledPocketArt({
  view,
  variant,
  lid = false,
  laterLevel,
  trial,
}: ArtProps) {
  const theme = useTheme();
  const { pocket, highContrast } = theme;
  const group = theme.group(view.color);
  const id = `pot${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const home = variant === "home";
  const shape = shapes[variant];
  const { height } = shape;
  const [width, setWidth] = useState<number>(shape.width);
  const body = pocketPath({ ...shape, width });
  const top = height * (1 - view.level);
  const icon = (
    <Icon
      name={view.icon as SymbolName}
      size={shape.icon}
      color={group.onContainer}
    />
  );
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      onLayout={home ? undefined : (e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.pocket,
        { width: home ? W : "100%", height },
        home && styles.home,
      ]}
    >
      <Svg
        width={home ? W : "100%"}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <ClipPath id={id}>
            <Path d={body} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${id})`}>
          <Rect width={width} height={height} fill={group.container} />
          {/* A new real balance starts a new baseline. A sync is never a trial. */}
          {variant === "detail" && (
            <Projection
              key={trial ? view.id : `${view.id}:${view.level}`}
              width={width}
              // Down to the pocket's foot when the solid level moves too:
              // it hides what it covers, all the way.
              actual={trial ? height : top}
              target={height * (1 - (laterLevel ?? view.level))}
              fill={group.fill}
              edge={highContrast ? pocket.ink : undefined}
              ms={trial?.ms}
              own={trial?.own}
            />
          )}
          <Level
            top={top}
            width={width}
            height={height}
            fill={group.fill}
            edge={home ? group.edge : undefined}
            trial={trial}
          />
          {home && view.laterLevel !== undefined ? (
            <Path
              d={`M0 ${height * (1 - view.laterLevel)}H${width}`}
              stroke={group.edge}
              strokeWidth={size.fieldBorder}
              strokeDasharray={[3, 3]}
            />
          ) : null}
        </G>
        {highContrast ? (
          <Path
            d={body}
            fill="none"
            stroke={pocket.pencilLine}
            strokeWidth={size.fieldBorder}
          />
        ) : null}
      </Svg>
      {lid && (
        <View
          style={[
            styles.lid,
            home ? styles.homeLid : styles.reached,
            { backgroundColor: pocket.heroSwipe },
          ]}
        />
      )}
      {home ? (
        icon
      ) : (
        <View
          style={{
            position: "absolute",
            // Clear air under the icon: the locks' 4 and 9 left it on the
            // curve (the owner's word over the lock, D16.32).
            bottom: variant === "list" ? space[3] : space[4],
          }}
        >
          {icon}
        </View>
      )}
    </View>
  );
}

/** What the pot holds: still on arrival, then up or down to its new level. */
function Level({
  top,
  width,
  height,
  fill,
  edge,
  trial,
}: {
  top: number;
  width: number;
  height: number;
  fill: string;
  edge?: string;
  trial?: ArtProps["trial"];
}) {
  const { painted, shown, old, onGone } = useLevel(top, {
    track: height,
    own: trial?.own,
    slide: (to) =>
      trial ? withTiming(to, timingFor(trial.ms)) : withSpring(to, LEVEL),
  });
  const area = useAnimatedProps(() => ({
    y: painted.value ?? top,
    opacity: shown.value,
  }));
  // Empty, it has no edge left at its foot.
  const rim = useAnimatedProps(() => ({
    y: (painted.value ?? top) - space.half,
    height: (painted.value ?? top) < height ? space.half : 0,
    opacity: shown.value,
  }));
  return (
    <>
      {old ? (
        <LeavingLevel key={old.id} onGone={onGone}>
          <Rect y={old.at} width={width} height={height} fill={fill} />
          {edge && old.at < height ? (
            <Rect
              y={old.at - space.half}
              width={width}
              height={space.half}
              fill={edge}
            />
          ) : null}
        </LeavingLevel>
      ) : null}
      <AnimatedRect
        testID="pot-level"
        width={width}
        height={height}
        fill={fill}
        animatedProps={area}
      />
      {edge ? (
        <AnimatedRect width={width} fill={edge} animatedProps={rim} />
      ) : null}
    </>
  );
}

function LeavingLevel({
  onGone,
  children,
}: {
  onGone: () => void;
  children: ReactNode;
}) {
  const opacity = useLevelGone(onGone);
  const fading = useAnimatedProps(() => ({ opacity: opacity.value }));
  return <AnimatedG animatedProps={fading}>{children}</AnimatedG>;
}

/** accounts.pot.change-the-monthly-amount. Retarget the same painted top even
 * when a new trial lands mid-flight. Only the area above the real fill shows. */
function Projection({
  width,
  actual,
  target,
  fill,
  edge,
  ms = motion.duration.potProjection,
  own = true,
}: {
  width: number;
  actual: number;
  target: number;
  fill: string;
  edge?: string;
  ms?: number;
  /** Not a trial but what a sync brought: it only fades. */
  own?: boolean;
}) {
  const { painted, shown, old, onGone } = useLevel(Math.min(actual, target), {
    track: actual,
    own,
    slide: (to) => withTiming(to, timingFor(ms)),
  });
  const area = useAnimatedProps(() => ({
    y: painted.value ?? actual,
    height: Math.max(0, actual - (painted.value ?? actual)),
    opacity: shown.value,
  }));
  const rule = useAnimatedProps(() => ({
    y: painted.value ?? actual,
    height: Math.min(
      size.fieldBorder,
      Math.max(0, actual - (painted.value ?? actual)),
    ),
    opacity: shown.value,
  }));
  return (
    <>
      {old ? (
        <LeavingLevel key={old.id} onGone={onGone}>
          <Rect
            y={old.at}
            width={width}
            height={Math.max(0, actual - old.at)}
            fill={fill}
            fillOpacity={0.45}
          />
        </LeavingLevel>
      ) : null}
      <AnimatedRect
        width={width}
        fill={fill}
        fillOpacity={0.45}
        animatedProps={area}
      />
      {edge && <AnimatedRect width={width} fill={edge} animatedProps={rule} />}
    </>
  );
}

const styles = StyleSheet.create({
  pots: { gap: space[2] },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space[3] },
  // As tall as its row's tallest (FH-07).
  pot: {
    flexGrow: 1,
    alignItems: "center",
    marginHorizontal: size.objectGap / 2,
    borderRadius: corner.slip,
    overflow: "hidden",
  },
  pocket: {
    alignItems: "center",
    justifyContent: "center",
  },
  home: { marginBottom: space[2] },
  lid: {
    position: "absolute",
    borderRadius: corner.extraSmall,
    transform: [{ rotate: "-2deg" }],
  },
  reached: {
    top: lock.size.potLidLift,
    left: "4%",
    right: "4%",
    height: size.potLid,
  },
  homeLid: {
    top: 0,
    left: space["1half"],
    right: space["1half"],
    height: space["1half"],
    borderRadius: corner.full,
  },
  nameRoom: { flexGrow: 1 },
  name: { lineHeight: lock.lineHeight.tight, textAlign: "center" },
  amount: { textAlign: "center" },
  goal: { ...objectTextStyle("captionLoose"), textAlign: "center" },
});

/** The locks' `.pot em`: what the pot is for, `captionLoose`. */
const GOAL = styles.goal;
