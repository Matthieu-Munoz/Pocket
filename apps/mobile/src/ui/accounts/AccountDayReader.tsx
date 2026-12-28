import {
  beginReading,
  type ComptesView,
  endReading,
  formatMoney,
  moveReading,
  pathScale,
  type ReadingGesture,
  readingAt,
  stepReading,
} from "@pocket/shared";
import {
  corner,
  objectType,
  size,
  space,
  type,
  type as typography,
} from "@pocket/tokens";
import { useFocusEffect } from "expo-router";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  type GestureResponderEvent,
  type HostInstance,
  type KeyDownEvent,
  type PointerEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { keepTried } from "../discover/tried";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textFamily, textStyle } from "../fonts";
import { stepPath } from "../objects/AccountPath";
import { figureParts } from "../objects/figure-fit";
import { ROW_CORNER, rowRipple } from "../objects/PaceRow";
import { clearTop, stepBand } from "../objects/path-label";
import { usePocketInk } from "../objects/tone";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { FocusRing, useKeyboardFocus } from "../system/FocusRing";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { useHoldMenu } from "./hold-menu";

type Timeline = NonNullable<ComptesView["line"]>;
type Lead = NonNullable<ComptesView["everyday"]["lead"]>;
type Step = Parameters<typeof stepReading>[2];
type Outside = (target: GestureResponderEvent["target"]) => void;
export type ReaderRef = RefObject<Outside | null>;

/** The screen sees outside touches, never becoming their responder. */
export function useReadingDismissal() {
  const readerRef = useRef<Outside | null>(null);
  return {
    readerRef,
    onStartShouldSetResponderCapture: (event: GestureResponderEvent) => {
      readerRef.current?.(event.target);
      return false;
    },
  };
}

const keys: Record<string, Step> = {
  ArrowUp: "next",
  ArrowRight: "next",
  ArrowDown: "previous",
  ArrowLeft: "previous",
  PageUp: "weekForward",
  PageDown: "weekBack",
  Home: "home",
  End: "end",
};

function useDay(
  line: Timeline,
  points: ReturnType<typeof pathScale>["points"],
  readerRef: ReaderRef,
) {
  const node = useRef<HostInstance | null>(null);
  const target = useRef<GestureResponderEvent["target"]>(undefined);
  const gesture = useRef<ReadingGesture | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const { focused, focusProps } = useKeyboardFocus();
  const clear = useCallback(() => {
    gesture.current = null;
    setPicked(null);
  }, []);
  useEffect(() => {
    readerRef.current = (other) => {
      if (other !== node.current && other !== target.current) clear();
    };
    return () => {
      readerRef.current = null;
    };
  }, [clear, readerRef]);
  useFocusEffect(useCallback(() => () => clear(), [clear]));
  const reading = picked !== null;
  useFocusEffect(
    useCallback(() => {
      if (!reading) return;
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        clear();
        return true;
      });
      return () => back.remove();
    }, [reading, clear]),
  );

  const move = (e: GestureResponderEvent) => {
    const start = gesture.current;
    if (!start) return false;
    const { locationX, locationY } = e.nativeEvent;
    const current = moveReading(start, points, locationX, locationY);
    gesture.current = current;
    if (current.direction !== "waiting") setPicked(current.index);
    return current.direction === "read";
  };
  const adjust = (by: Step) => {
    keepTried("day");
    setPicked((index) =>
      stepReading(line.points, index ?? line.todayIndex, by),
    );
  };
  const onKeyDown = (event: KeyDownEvent) => {
    const { key, altKey, ctrlKey, metaKey } = event.nativeEvent;
    if (altKey || ctrlKey || metaKey) return;
    const by = keys[key];
    if (key === "Escape") clear();
    else if (by) adjust(by);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const hover = (event: PointerEvent) => {
    const { buttons, offsetX, offsetY, pointerType } = event.nativeEvent;
    if (pointerType === "mouse" && !buttons && !gesture.current)
      setPicked(readingAt(points, offsetX, offsetY));
  };
  return {
    picked,
    focused,
    handlers: {
      ref: node,
      onKeyDown,
      onFocus: focusProps.onFocus,
      onBlur: () => {
        focusProps.onBlur();
        clear();
      },
      onAccessibilityEscape: clear,
      onAccessibilityAction: (event: {
        nativeEvent: { actionName: string };
      }) => {
        if (event.nativeEvent.actionName === "increment") adjust("next");
        if (event.nativeEvent.actionName === "decrement") adjust("previous");
      },
      onPointerEnter: hover,
      onPointerCancel: clear,
      onPointerMove: hover,
      onPointerLeave: (event: PointerEvent) => {
        if (event.nativeEvent.pointerType === "mouse" && !gesture.current)
          clear();
      },
      onTouchStart: (event: GestureResponderEvent) => {
        const { locationX, locationY, touches } = event.nativeEvent;
        if (touches.length > 1) return clear();
        target.current = event.target;
        gesture.current = beginReading(locationX, locationY, picked);
      },
      // The parent ScrollView keeps the gesture unless the first 6dp were sideways.
      onMoveShouldSetResponder: move,
      onResponderGrant: () => true,
      onResponderTerminationRequest: () =>
        gesture.current?.direction !== "read",
      onResponderTerminate: clear,
      onTouchMove: move,
      onTouchEnd: (event: GestureResponderEvent) => {
        if (!gesture.current) return;
        const { locationX, locationY } = event.nativeEvent;
        const day = endReading(gesture.current, points, locationX, locationY);
        // Kept once the finger has lifted: the line never moves under it.
        const { direction } = moveReading(
          gesture.current,
          points,
          locationX,
          locationY,
        );
        if (day !== null || direction === "read") keepTried("day");
        setPicked(day);
        gesture.current = null;
      },
      onTouchCancel: clear,
    },
  };
}

type Props = {
  line: Timeline | null;
  lead: Lead;
  readerRef: ReaderRef;
  figure?: RefObject<HostInstance | null>;
  onPress: () => void;
};

function Balance({
  lead,
  figure,
  onPress,
  reading,
}: Omit<Props, "line" | "readerRef"> & {
  reading?: Timeline["readings"][number];
}) {
  const ink = usePocketInk();
  const { fontScale } = useWindowDimensions();
  const { euros, cents } = figureParts(reading?.amount ?? lead.amount);
  const tall = stacksAt(fontScale);
  const title = textStyle("titleMedium");
  const amount = {
    ...styles.amount,
    color: reading?.planned ? ink.pencil : ink.content,
    fontFamily: reading?.planned ? "PocketHero-Pencil" : "PocketHero-SemiBold",
  };
  const { hold, menu } = useHoldMenu({ kind: "account", id: lead.id });
  return (
    <View>
      <RingPressable
        ref={figure}
        {...hold}
        ring={{ radius: ROW_CORNER, color: ink.content, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={lead.spoken}
        onPress={onPress}
        android_ripple={rowRipple(ink)}
        style={styles.button}
      >
        <View
          style={[
            styles.name,
            {
              minHeight: Math.ceil(
                title.lineHeight * fontScale * (tall ? 2 : 1),
              ),
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            numberOfLines={tall ? 2 : 1}
            style={[title, styles.title, { color: ink.content }]}
          >
            {reading?.title ?? lead.name}
          </Text>
          <Icon name="chevron_right" size={size.iconDense} color={ink.pencil} />
        </View>
        <View
          style={{ minHeight: Math.ceil(styles.amount.lineHeight * fontScale) }}
        >
          {/* A day read follows the finger at once: only today's amount fades. */}
          <CrossFade value={lead.amount} quiet>
            <Text style={amount} numberOfLines={1} adjustsFontSizeToFit>
              {widenSeparators(euros, amount)}
              <Text style={styles.cents}>{cents}</Text>
            </Text>
          </CrossFade>
        </View>
      </RingPressable>
      {menu}
    </View>
  );
}

export function AccountDayReader({
  line,
  lead,
  readerRef,
  figure,
  onPress,
}: Props) {
  const account = { lead, figure, onPress };
  if (!line) return <Balance {...account} />;
  // A new day, account or plan can give the same index another meaning.
  const key = [
    lead.id,
    line.points[0]?.day,
    line.todayIndex,
    line.points.length,
    line.end.day,
  ].join(":");
  return <Day key={key} line={line} readerRef={readerRef} {...account} />;
}

function Day({ line, readerRef, ...account }: Props & { line: Timeline }) {
  const { pocket, highContrast } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const short = line.todayIndex === 0;
  const height = short ? size.accountLineShort : size.accountLine;
  const large = stacksAt(fontScale);
  const r = size.lineDot / 2;
  const edge = r + space[1];
  // Reserve the halo on both sides. Input and markers use these same points.
  const singleDay = line.points[0]?.day === line.points.at(-1)?.day;
  const scaled = pathScale(line.points, {
    width: Math.max(0, width - edge * 2),
    height,
    includeZero: true,
    sameDay: "align",
    top: large ? edge : space[6] + space[1],
    bottom: edge,
  });
  const points = scaled.points.map(({ x, y }) => ({
    x: singleDay ? width / 2 : x + edge,
    y,
  }));
  const current = points[line.todayIndex];
  const end = points.at(-1);
  const { picked, handlers, focused } = useDay(line, points, readerRef);
  const at = picked ?? line.todayIndex;
  const reading = picked === null ? undefined : line.readings[at];
  const mark = reading ? points[at] : null;
  const atToday = mark && mark.x === current?.x && mark.y === current.y;
  // Extend only the strokes to the edges of the blue pocket.
  const history = points.slice(0, line.todayIndex + 1);
  if (history[0]) history[0] = { x: 0, y: history[0].y };
  const solid = stepPath(history);
  const planned =
    stepPath(points.slice(line.todayIndex)) +
    (line.axis.end ? `H${width}` : "");
  // The lock's end figure: pencil's italic, bold (FC-16).
  const label = amountTextStyle("body", "planned", true);
  const axis = line.axis;
  const [endBox, setEndBox] = useState({ width: 0, height: 0 });
  const [zeroBox, setZeroBox] = useState({ width: 0, height: 0 });
  const box =
    (set: (b: { width: number; height: number }) => void) =>
    (e: { nativeEvent: { layout: { width: number; height: number } } }) =>
      set({
        width: e.nativeEvent.layout.width,
        height: e.nativeEvent.layout.height,
      });
  const zero = scaled.zero;
  // Clear of every line under its own width, the zero line too (D16.12).
  const endPlace = (() => {
    if (!end) return null;
    const right = width - space[5];
    const band = stepBand(points, right - endBox.width, right, width);
    const lines =
      zero === null
        ? band
        : {
            top: Math.min(band?.top ?? zero, zero),
            bottom: Math.max(band?.bottom ?? zero, zero),
          };
    const tops = lines
      ? [lines.top - space[1] - endBox.height, lines.bottom + space[1]]
      : [end.y - space[1] - endBox.height];
    return clearTop(tops, endBox.height, lines, height);
  })();
  const zeroPlace =
    zero === null
      ? null
      : clearTop(
          [zero - space.half - zeroBox.height, zero + space.half],
          zeroBox.height,
          stepBand(points, space[5], space[5] + zeroBox.width, width),
          height,
        );
  const endText = (
    <Text
      onLayout={box(setEndBox)}
      style={[label, styles.end, { color: pocket.onBrand }]}
    >
      {widenSeparators(axis.planned, label)}
    </Text>
  );
  return (
    <>
      <Balance {...account} reading={reading} />
      <View
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel={line.label}
        accessibilityValue={{ text: line.readings[at]?.spoken }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}
        {...handlers}
      >
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          {width > 0 && current && end ? (
            <>
              <Svg width={width} height={height}>
                {!short && (
                  <>
                    <Defs>
                      <LinearGradient
                        id="history"
                        x1="0%"
                        y1="0%"
                        x2="0%"
                        y2="100%"
                      >
                        <Stop
                          offset="0"
                          stopColor={pocket.onBrand}
                          stopOpacity={0.3}
                        />
                        <Stop
                          offset="1"
                          stopColor={pocket.onBrand}
                          stopOpacity={0}
                        />
                      </LinearGradient>
                    </Defs>
                    <Path d={`${solid}V${height}H0Z`} fill="url(#history)" />
                  </>
                )}
                {zero !== null && (
                  // Soft and dotted, in the pocket's own light role (FC-03).
                  <Line
                    testID="day-zero"
                    x1={0}
                    x2={width}
                    y1={zero}
                    y2={zero}
                    stroke={pocket.brandPencil}
                    strokeWidth={size.hairline}
                    strokeDasharray={[space.half, space[1]]}
                    strokeLinecap="round"
                  />
                )}
                {!short && (
                  <Path
                    d={solid}
                    fill="none"
                    stroke={pocket.onBrand}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                  />
                )}
                <Path
                  d={planned}
                  fill="none"
                  stroke={pocket.brandPencil}
                  strokeWidth={2}
                  strokeDasharray={[1, 5]}
                  strokeLinecap="round"
                />
                <Circle
                  cx={current.x}
                  cy={current.y}
                  r={r + 2}
                  fill={pocket.heroSwipe}
                  stroke={pocket.brand}
                  strokeWidth={4}
                />
                {highContrast && (
                  <Circle
                    cx={current.x}
                    cy={current.y}
                    r={r}
                    fill="none"
                    stroke={pocket.onBrand}
                    strokeWidth={size.hairline}
                  />
                )}
                {mark && (
                  <>
                    <Circle
                      cx={mark.x}
                      cy={mark.y}
                      r={edge}
                      fill={pocket.onBrand}
                      opacity={0.3}
                    />
                    <Circle
                      cx={mark.x}
                      cy={mark.y}
                      r={r}
                      fill={pocket.onBrand}
                      stroke={atToday ? pocket.heroSwipe : undefined}
                      strokeWidth={atToday ? space[1] : undefined}
                    />
                    {highContrast && (
                      <Circle
                        cx={mark.x}
                        cy={mark.y}
                        r={atToday ? r - space[1] / 2 : r}
                        fill="none"
                        stroke={pocket.ink}
                        strokeWidth={2}
                      />
                    )}
                  </>
                )}
              </Svg>
              {zero !== null && zeroPlace && (
                <Text
                  testID="day-zero-label"
                  onLayout={box(setZeroBox)}
                  style={[
                    textStyle("labelLarge"),
                    styles.label,
                    styles.zero,
                    {
                      top: zeroPlace.top,
                      color: pocket.brandPencil,
                      backgroundColor: zeroPlace.backed
                        ? pocket.brand
                        : undefined,
                    },
                  ]}
                >
                  {widenSeparators(formatMoney(0), styles.label)}
                </Text>
              )}
              {!large && !reading && endPlace && (
                <View
                  style={[
                    styles.endAt,
                    {
                      top: endPlace.top,
                      backgroundColor: endPlace.backed
                        ? pocket.brand
                        : undefined,
                    },
                  ]}
                >
                  {endText}
                </View>
              )}
            </>
          ) : null}
          {focused && (
            <FocusRing inside color={pocket.onBrand} radius={corner.medium} />
          )}
        </View>
      </View>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={styles.caption}
      >
        {reading ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.detail,
              { color: pocket.onBrand },
            ]}
          >
            {reading.detail}
          </Text>
        ) : (
          <>
            {large && endText}
            <Axis axis={axis} todayX={current?.x ?? 0} width={width} />
          </>
        )}
      </View>
    </>
  );
}

function Axis({
  axis,
  todayX,
  width,
}: {
  axis: Timeline["axis"];
  todayX: number;
  width: number;
}) {
  const { pocket } = useTheme();
  // Each label's measured width: the axis stacks only when they would
  // overlap, at any text size (AM14).
  const [pill, setPill] = useState(0);
  const [startWidth, setStartWidth] = useState(0);
  const [endWidth, setEndWidth] = useState(0);
  const measure =
    (set: (width: number) => void) =>
    (e: { nativeEvent: { layout: { width: number } } }) =>
      set(e.nativeEvent.layout.width);
  const label = [
    textStyle("labelLarge"),
    styles.label,
    { color: pocket.brandPencil },
  ];
  const edge = space[5];
  // Near either end, move the tag just clear of the date.
  const left = edge + (axis.start ? startWidth + space[2] : 0);
  const right = width - edge - pill - (axis.end ? endWidth + space[2] : 0);
  const stack = width > 0 && pill > 0 && right < left;
  // Stacked, the tag sits above the dates, under today's point as far as
  // the edges allow; the dates stay at the edges.
  const x = stack
    ? Math.max(edge, Math.min(width - edge - pill, todayX - pill / 2))
    : Math.max(left, Math.min(right, todayX - pill / 2));
  const today = (
    <Text
      onLayout={measure(setPill)}
      style={[
        textStyle("labelLarge"),
        styles.label,
        styles.today,
        { backgroundColor: pocket.heroSwipe, color: pocket.onHeroSwipe },
        stack ? { alignSelf: "flex-start", marginLeft: x } : null,
        !stack && { position: "absolute", left: x },
      ]}
    >
      {axis.today}
    </Text>
  );
  return (
    <View testID="day-axis" style={[styles.axis, stack ? styles.stack : null]}>
      {stack ? today : null}
      <View testID="day-axis-ends" style={styles.ends}>
        {axis.start ? (
          <Text onLayout={measure(setStartWidth)} style={label}>
            {axis.start}
          </Text>
        ) : (
          <View />
        )}
        {stack ? null : today}
        {axis.end ? (
          <Text onLayout={measure(setEndWidth)} style={label}>
            {axis.end}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const { balance, balanceCents } = typography.amount;
const styles = StyleSheet.create({
  button: {
    paddingHorizontal: space[3],
    marginHorizontal: space[2],
    paddingTop: space[3],
    borderRadius: ROW_CORNER,
    overflow: "hidden",
  },
  name: { flexDirection: "row", alignItems: "center", gap: space[2] },
  title: { fontFamily: textFamily(500), flex: 1 },
  amount: {
    fontVariant: ["tabular-nums"],
    fontSize: balance.fontSize,
    lineHeight: balance.lineHeight,
    letterSpacing: balance.letterSpacing,
  },
  cents: {
    fontSize: balanceCents.fontSize,
    letterSpacing: balanceCents.letterSpacing,
  },
  end: { textAlign: "right" },
  // As wide as its words, for the line under them to be read (D16.12).
  endAt: { position: "absolute", right: space[5], alignItems: "flex-end" },
  zero: { position: "absolute", left: space[5] },
  caption: {
    minHeight: size.lineAxis,
    justifyContent: "center",
    paddingHorizontal: space[5],
    marginBottom: space[1],
  },
  detail: { textAlign: "center" },
  // The chart's full width: the tag's `left` counts from its edge.
  axis: { marginHorizontal: -space[5], flexDirection: "column" },
  stack: { gap: space[1] },
  ends: {
    paddingHorizontal: space[5],
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space[2],
    minHeight: size.lineAxis,
  },
  label: {
    fontSize: objectType.caption.fontSize,
    lineHeight: type.bodyMedium.lineHeight,
  },
  today: {
    borderRadius: corner.extraSmall,
    paddingHorizontal: space[2],
    fontFamily: textFamily(600),
  },
});
