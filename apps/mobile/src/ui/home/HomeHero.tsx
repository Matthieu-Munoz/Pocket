// Home's hero (pocket-components § Hero amount, § Summary figures; home.md
// § States): the Encre pocket card, the screen's one brand surface, with the
// label, the figure and, for the current month, per day and this week. The
// words and states come from the home-shared `heroView`.
//
// - The figure: ink digits on the Surligneur swipe (positive current month),
//   `pocket.onBrand` on the card (zero, negative, past months), slanted
//   pencil (`brandPencil`) for a future month's margin. Shrink-to-fit: the
//   size steps down 2sp at a time, to 22sp (`amount.title`) at the least, so
//   the cents and the _€_ stay on the line (G-9); wider still, the cents go
//   under the euros. The size is read while the figure is laid out, before
//   it shows; where it can't be, the figure keeps the last one's size, on
//   one line, until its own is known, in another month too (G-33).
// - The number settles (06-motion-haptics § The signature moment): after a
//   write made on the phone each digit column rolls like an odometer,
//   rightmost first, `stagger-digit` apart (expressive spatial spring); a
//   sync or a month change cross-fades it. Reduced motion: a cross-fade.
//   A polite announcement gives the new value once.
// - The swipe draws in once on arrival (a clip from its start edge) and
//   follows the figure's width; it fades when the hero turns zero or
//   negative. Negative (and a past month not closed, negative): a hatched
//   swipe of the same shape fades in, `pocket.onBrand` stripes at 38 % with
//   a 55 % outline, and the sentence turns `pocket.onBrand` 600 (round 2,
//   item 7).
// - The label and figure are one button (_Voir le détail_) for the
//   breakdown; per day and this week a second one, read after it. The
//   accounts are below both, inside the same splash target.
// - The card registers itself as the splash's exit target.
import {
  type HeroView,
  HOME_COPY,
  type HomeForecast,
  type Id,
  type MonthKey,
  OVER_HERO_HATCH,
} from "@pocket/shared";
import { corner, motion, size, space, type } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { boxNow } from "../layout-now";
import { springFor, springLayout } from "../motion";
import { type HeroState, heroChange, rollColumns } from "../objects/roll";
import { swipeReveal } from "../pocket/highlight";
import { widenSeparators } from "../pocket/MoneyText";
import { Hatch } from "../pocket/Overspend";
import { NNBSP, separatorSpacing } from "../pocket/separator";
import { useSplashTarget, type ViewInstance } from "../splash/target";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { fitSize, heroPartsOf } from "./hero-parts";

const HERO = type.amount.hero;
const CENTS = type.amount.heroCents;
const ROLL = springFor(motion.expressive.spatialDefault);
/** Cross-fades are opacity only: they play under reduced motion too. */
const FADE_IN = springLayout(
  FadeIn,
  motion.expressive.effectsDefault,
).reduceMotion(ReduceMotion.Never);
const SLOW = {
  ...springFor(motion.expressive.effectsSlow),
  reduceMotion: ReduceMotion.Never,
};
/** The roll's time budget (06 § The signature moment: 700 ms). */
const ROLL_MS = motion.budget.balance;
/**
 * The smallest the figure goes, when large text leaves no room for it on
 * one line: 22sp, `amount.title`, as the figures under it. Wider still, the
 * cents go under the euros (03-typography § Money).
 */
const LAST_SIZE = type.amount.title.fontSize;
const STEP = 2;

type Fit = {
  /** The figure, room and text size it was measured for. */
  key: string;
  size: number;
  /** Too wide at the last size too: the cents go under the euros. */
  over: boolean;
};
/**
 * The last figure's fit, kept while the app runs: Home mounts a hero for
 * each month, and a new one starts from it.
 */
let lastFit: Fit = { key: "", size: HERO.fontSize, over: false };

/**
 * The size to draw after the figure measured `width` at `size`, in `room`:
 * `size` when it fits, else 2sp steps down to 44sp (`fitSize`), then on to
 * `LAST_SIZE`. Android scales small sizes more than large ones, so the
 * answer is an estimate, measured again at its own size.
 */
export function nextHeroSize(
  size: number,
  width: number,
  room: number,
): number {
  if (width <= 0 || room <= 0) return size;
  let next = Math.min(size, fitSize((width * HERO.fontSize) / size, room));
  while (next > LAST_SIZE && width * (next / size) > room) next -= STEP;
  return Math.max(next, LAST_SIZE);
}

export function HomeHero({
  hero,
  month,
  writeKey,
  onDetails,
  onMove,
  action = null,
  onAction,
  onContributor,
  splashTarget,
  forecast,
  accounts,
}: {
  accounts?: ReactElement | null;
  hero: HeroView;
  month: MonthKey;
  /** Changes with each write made on the phone (it rolls the figure). */
  writeKey: string;
  onDetails: (part: "figure" | "division") => void;
  onMove: () => void;
  /**
   * The card's text button on another month (Phase 5): _Clôturer novembre_,
   * _Voir la clôture_, _Voir les mois à venir_ (`heroAction`).
   */
  action?: string | null;
  onAction?: () => void;
  /**
   * The negative hero's named part (M1): Activity filtered on that line,
   * or on hors plan, for the month.
   */
  onContributor?: (target: Id | "unplanned") => void;
  /** Register the card as the splash's exit target; null: another page's card is. */
  splashTarget: boolean | null;
  forecast?: Pick<
    HomeForecast,
    "calculation" | "paceLabel" | "dayLabel" | "weekLabel"
  > | null;
}) {
  const theme = useTheme();
  const { pocket } = theme;
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const card = useRef<ViewInstance | null>(null);
  useSplashTarget(
    card,
    splashTarget === null ? null : splashTarget ? pocket.brand : "transparent",
  );

  // ---- what changed ----
  const state: HeroState = { month, amount: hero.amount, key: writeKey };
  const shown = useRef<{
    state: HeroState;
    text: string;
    calculation?: string;
  } | null>(null);
  const calculation = forecast?.calculation;
  const [paceId, setPaceId] = useState(0);
  const pendingPace = useRef(false);
  const [motionState, setMotion] = useState<{
    kind: "roll" | "fade" | "none";
    from: string;
    to: string;
    id: number;
  }>({ kind: "none", from: hero.text, to: hero.text, id: 0 });
  const pending = useRef<"roll" | "fade" | null>(null);

  // Runs when the figure, the month or the phone's writes change; focus and
  // reduced motion are read as they are then.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the hero's state
  useLayoutEffect(() => {
    const before = shown.current;
    const change = heroChange(before?.state ?? null, state);
    const from = before?.text ?? hero.text;
    shown.current = { state, text: hero.text, calculation };
    // A planned purchase reduces both available and remaining amounts.
    // Play their fade on return from Add, even if the forecast stayed flat.
    if (change === "none") {
      if (
        !focused &&
        before &&
        calculation !== undefined &&
        before.calculation !== calculation
      )
        pendingPace.current = true;
      return;
    }
    pendingPace.current = false;
    if (before && before.state.amount !== hero.amount)
      AccessibilityInfo.announceForAccessibility(hero.spoken);
    const kind = change === "roll" && !reduced ? "roll" : "fade";
    if (!focused) {
      // Played when Home shows again (Add collapsing back).
      pending.current = kind;
      setMotion((m) => ({ kind: "none", from, to: hero.text, id: m.id }));
      return;
    }
    setMotion((m) => ({ kind, from, to: hero.text, id: m.id + 1 }));
  }, [hero.text, hero.amount, month, writeKey, calculation]);

  useEffect(() => {
    if (focused && pendingPace.current) {
      pendingPace.current = false;
      const spoken = hero.summary?.spoken ?? forecast?.paceLabel;
      if (spoken) AccessibilityInfo.announceForAccessibility(spoken);
      setPaceId((id) => id + 1);
    }
    if (!focused || pending.current === null) return;
    const kind = pending.current;
    pending.current = null;
    setMotion((m) => ({ ...m, kind, id: m.id + 1 }));
  }, [focused, hero.summary, forecast?.paceLabel]);

  useEffect(() => {
    if (motionState.kind !== "roll") return;
    const finish = () =>
      setMotion((m) => (m.id === motionState.id ? { ...m, kind: "none" } : m));
    if (reduced || !focused) {
      finish();
      return;
    }
    const timer = setTimeout(finish, ROLL_MS);
    return () => clearTimeout(timer);
  }, [motionState, reduced, focused]);

  // ---- shrink to fit ----
  const { fontScale } = useWindowDimensions();
  const [content, setContent] = useState(0);
  const room = content - 2 * space[3];
  // The measure starts over at full size when the figure, the room or the
  // text size changes, and goes on in layout effects, so it has settled
  // before the figure shows. Until it has, the figure keeps the size it had
  // and stays on one line: the page under it never moves twice (G-33).
  const fitKey = `${hero.text}|${hero.look}|${content}|${fontScale}`;
  const probeRef = useRef<ViewInstance | null>(null);
  const [probe, setProbe] = useState<{ key: string; size: number }>({
    key: "",
    size: HERO.fontSize,
  });
  const probeSize = probe.key === fitKey ? probe.size : HERO.fontSize;
  const [fit, setFit] = useState(() => lastFit);
  const settled = fit.key === fitKey;
  /** The figure is `width` wide at `probeSize`: that size, or one to try. */
  const fitTo = (width: number) => {
    // Before the card is laid out there is nothing to fit in.
    if (room <= 0 || width <= 0) return;
    const size = nextHeroSize(probeSize, width, room);
    if (size !== probeSize) {
      setProbe({ key: fitKey, size });
      return;
    }
    const over = width > room;
    if (settled && size === fit.size && over === fit.over) return;
    lastFit = { key: fitKey, size, over };
    setFit(lastFit);
  };
  useLayoutEffect(() => {
    const { width } = boxNow(card.current);
    if (width > 0) setContent(width - 2 * space[4]);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one read for each size tried
  useLayoutEffect(() => {
    fitTo(boxNow(probeRef.current).width);
  }, [fitKey, probeSize]);
  const wrap = fit.over;
  // Its own size known, a figure is never cut.
  const oneLine = settled
    ? {}
    : { numberOfLines: 1, ellipsizeMode: "clip" as const };
  const scale = fit.size / HERO.fontSize;

  // ---- the swipe ----
  const swiped = hero.look === "swipe";
  const swipeOpacity = useSharedValue(swiped ? 1 : 0);
  const reveal = useSharedValue(reduced ? 1 : 0);
  const [figureWidth, setFigureWidth] = useState(0);
  useEffect(() => {
    swipeOpacity.value = withSpring(swiped ? 1 : 0, SLOW);
    if (swiped && !reduced) {
      reveal.value = 0;
      reveal.value = withSpring(1, SLOW);
    } else reveal.value = 1;
  }, [swiped, reduced, swipeOpacity, reveal]);
  const swipeStyle = useAnimatedStyle(() => ({
    opacity: swipeOpacity.value,
    width: swipeReveal(reveal.value, figureWidth),
  }));
  // The hatched swipe: fades in as the yellow one fades out (an opacity
  // cross-fade, so it plays under reduced motion too).
  const hatched = hero.look === "over";
  const hatchOpacity = useSharedValue(hatched ? 1 : 0);
  useEffect(() => {
    hatchOpacity.value = withSpring(hatched ? 1 : 0, SLOW);
  }, [hatched, hatchOpacity]);
  const hatchStyle = useAnimatedStyle(() => ({ opacity: hatchOpacity.value }));

  const figureColor =
    hero.look === "swipe"
      ? pocket.onHeroSwipe
      : hero.look === "pencil"
        ? pocket.brandPencil
        : pocket.onBrand;
  const euroFont =
    hero.look === "pencil" ? "PocketNum-PencilLarge" : "PocketHero-SemiBold";
  const centsFont =
    hero.look === "pencil" ? "PocketNum-PencilLarge" : "PocketHero-Medium";
  const parts = heroPartsOf(hero.text);
  const contributor = hero.contributor ?? null;
  const euroStyleAt = (at: number) => ({
    fontFamily: euroFont,
    fontSize: HERO.fontSize * at,
    lineHeight: HERO.lineHeight * at,
    letterSpacing: HERO.letterSpacing,
    color: figureColor,
    fontVariant: ["tabular-nums" as const],
  });
  const centsStyleAt = (at: number) => ({
    fontFamily: centsFont,
    fontSize: CENTS.fontSize * at,
    letterSpacing: 0,
  });
  const euroStyle = euroStyleAt(scale);
  const centsStyle = centsStyleAt(scale);
  const probeEuros = euroStyleAt(probeSize / HERO.fontSize);
  const probeCents = centsStyleAt(probeSize / HERO.fontSize);

  const figure =
    motionState.kind === "roll" ? (
      <Odometer
        from={motionState.from}
        // Keep both endpoints together until the next layout effect. An
        // immediate Undo must retain each moving column by decimal place.
        to={motionState.to}
        euroStyle={euroStyle}
        centsStyle={{ ...centsStyle, lineHeight: euroStyle.lineHeight }}
        euroLength={parts.euros.length}
      />
    ) : (
      <Animated.View
        key={`${month}-${motionState.id}`}
        entering={motionState.kind === "fade" ? FADE_IN : undefined}
      >
        <Text {...oneLine} style={euroStyle}>
          {widenSeparators(parts.euros, euroStyle)}
          {wrap ? "" : <Text style={centsStyle}>{parts.rest}</Text>}
        </Text>
        {wrap ? (
          <Text style={[euroStyle, centsStyle, styles.wrapped]}>
            {parts.rest}
          </Text>
        ) : null}
      </Animated.View>
    );

  const brandText = (role: "bodyLarge" | "bodyMedium") => [
    textStyle(role),
    styles.centered,
    { color: pocket.brandPencil },
  ];
  /** The size the state sentence's widened separators are spaced for. */
  const sentenceStyle = textStyle("bodyLarge");

  return (
    <PocketShape
      tone="brand"
      topRadius={corner.large}
      depth={forecast || accounts ? space[8] : undefined}
      style={styles.card}
    >
      <View
        ref={card}
        collapsable={false}
        style={[
          styles.content,
          (forecast || accounts) && styles.forecastContent,
        ]}
        onLayout={(e) => setContent(e.nativeEvent.layout.width - 2 * space[4])}
      >
        {/* Measures the figure at its size, unseen, for shrink-to-fit: on
            one line, in a box wider than any figure (in the card's width it
            wrapped, and its widest line passed for the whole figure). A new
            Text per size, so an answer is always about that size. */}
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={styles.measure}
        >
          <Text
            key={`${fitKey}|${probeSize}`}
            ref={probeRef}
            style={probeEuros}
            onTextLayout={(e: TextLayoutEvent) => {
              fitTo(
                e.nativeEvent.lines.reduce((w, l) => Math.max(w, l.width), 0),
              );
            }}
          >
            {widenSeparators(parts.euros, probeEuros)}
            <Text style={probeCents}>{parts.rest}</Text>
          </Text>
        </View>
        <RingPressable
          ring={{ radius: corner.medium, color: pocket.onBrand }}
          accessibilityRole="button"
          accessibilityLabel={hero.spoken}
          accessibilityHint={hero.hint}
          accessibilityLiveRegion="polite"
          onPress={() => onDetails("figure")}
          style={styles.figureButton}
        >
          {hero.title ? (
            // An account's page: its name, then what the figure is.
            <Text
              accessibilityRole="header"
              style={[
                textStyle("titleMedium"),
                styles.centered,
                { color: pocket.onBrand },
              ]}
            >
              {hero.title}
            </Text>
          ) : null}
          <Text
            accessibilityRole={hero.title ? undefined : "header"}
            style={[
              textStyle("labelLarge"),
              styles.centered,
              { color: hero.title ? pocket.brandPencil : pocket.onBrand },
            ]}
          >
            {hero.label}
          </Text>
          <Animated.View
            layout={
              reduced
                ? undefined
                : springLayout(LinearTransition, motion.standard.spatialFast)
            }
            onLayout={(e) => setFigureWidth(e.nativeEvent.layout.width)}
            style={[styles.figure, forecast && styles.forecastFigure]}
          >
            <Animated.View
              style={[
                styles.swipe,
                { backgroundColor: pocket.heroSwipe },
                swipeStyle,
              ]}
            />
            {hatched ? (
              <Animated.View
                style={[
                  styles.swipe,
                  styles.overSwipe,
                  {
                    borderColor: withOpacity(
                      pocket.onBrand,
                      OVER_HERO_HATCH.outlineAlpha,
                    ),
                  },
                  hatchStyle,
                ]}
              >
                <Hatch
                  color={pocket.onBrand}
                  opacity={OVER_HERO_HATCH.alpha}
                  geometry={OVER_HERO_HATCH}
                />
              </Animated.View>
            ) : null}
            {figure}
          </Animated.View>
          {forecast ? (
            <>
              {forecast.calculation ? (
                <Animated.Text
                  key={forecast.calculation}
                  entering={FADE_IN}
                  style={brandText("bodyMedium")}
                >
                  {widenSeparators(
                    forecast.calculation,
                    textStyle("bodyMedium"),
                  )}
                </Animated.Text>
              ) : null}
              <View style={styles.detail}>
                <Text
                  style={[
                    textStyle("labelLarge"),
                    styles.centered,
                    { color: pocket.onBrand, flexShrink: 1 },
                  ]}
                >
                  {HOME_COPY.details}
                </Text>
                <Icon
                  name="chevron_right"
                  size={size.iconInline}
                  color={pocket.onBrand}
                />
              </View>
            </>
          ) : null}
        </RingPressable>
        {hero.sentence ? (
          <Text
            // The figure's label says the plain sentence (MT-A1); one with
            // a contributor stays reachable for its link.
            importantForAccessibility={contributor ? "auto" : "no"}
            style={[
              brandText("bodyLarge"),
              // Overspent: `pocket.onBrand` weight 600 (round 2, item 7).
              hatched && [styles.semiBold, { color: pocket.onBrand }],
            ]}
          >
            {/* Amounts in the words widen their separator (03 § Money). */}
            {contributor
              ? [
                  widenSeparators(contributor.lead, sentenceStyle),
                  // M1: the named part, a link of its own (TalkBack reaches
                  // a nested link as its own node) to Activity on it.
                  <Text
                    key="contributor"
                    accessibilityRole="link"
                    accessibilityLabel={contributor.spoken}
                    onPress={() => onContributor?.(contributor.target)}
                    style={[styles.link, { color: pocket.onBrand }]}
                  >
                    {widenSeparators(contributor.text, sentenceStyle)}
                  </Text>,
                  ".",
                ]
              : widenSeparators(hero.sentence, sentenceStyle)}
          </Text>
        ) : null}
        {/* Both in the figure's label already: no stops of their own. */}
        {hero.status ? (
          <Text importantForAccessibility="no" style={brandText("bodyLarge")}>
            {widenSeparators(hero.status, sentenceStyle)}
          </Text>
        ) : null}
        {hero.lateChange ? (
          <Text importantForAccessibility="no" style={brandText("bodyMedium")}>
            {hero.lateChange}
          </Text>
        ) : null}
        {hero.summary || forecast ? (
          <RingPressable
            ring={{ radius: corner.medium, color: pocket.onBrand }}
            accessibilityRole="button"
            accessibilityLabel={hero.summary?.spoken ?? forecast?.paceLabel}
            accessibilityLiveRegion={forecast && focused ? "polite" : "none"}
            accessibilityHint={hero.hint}
            onPress={() => onDetails("division")}
            style={forecast ? styles.pace : undefined}
          >
            {forecast ? (
              <Animated.Text
                key={`${forecast.paceLabel}-${paceId}`}
                entering={FADE_IN}
                style={brandText("bodyMedium")}
              >
                {widenSeparators(forecast.paceLabel, textStyle("bodyMedium"))}
              </Animated.Text>
            ) : null}
            {hero.summary ? (
              <View style={styles.summary}>
                <SummaryFigure
                  figure={hero.summary.perDay}
                  label={forecast?.dayLabel ?? HOME_COPY.perDay}
                  id={motionState.id + paceId}
                />
                {hero.summary.week ? (
                  <SummaryFigure
                    figure={hero.summary.week}
                    label={forecast?.weekLabel ?? HOME_COPY.thisWeek}
                    id={motionState.id + paceId}
                  />
                ) : null}
              </View>
            ) : null}
          </RingPressable>
        ) : null}
        {hero.button === "move" ? (
          <View style={styles.button}>
            <Button
              variant="text"
              tone="onBrand"
              label={HOME_COPY.move}
              onPress={onMove}
              style={styles.buttonSelf}
            />
          </View>
        ) : null}
        {action ? (
          <View style={styles.button}>
            <Button
              variant="text"
              tone="onBrand"
              label={action}
              onPress={() => onAction?.()}
              style={styles.buttonSelf}
            />
          </View>
        ) : null}
        {accounts}
      </View>
    </PocketShape>
  );
}

/** _30,21 €_ over _par jour_: cross-fades to a new value, never rolls. */
function SummaryFigure({
  figure,
  label,
  id,
}: {
  figure: string;
  label: string;
  id: number;
}) {
  const { pocket } = useTheme();
  const amount = type.amount.title;
  const figureStyle = {
    fontFamily: "PocketNum-SemiBold",
    fontSize: amount.fontSize,
    lineHeight: amount.lineHeight,
    letterSpacing: amount.letterSpacing,
    fontVariant: ["tabular-nums" as const],
  };
  return (
    <View style={styles.summaryColumn}>
      <Animated.Text
        key={`${figure}-${id}`}
        entering={FADE_IN}
        style={[figureStyle, styles.centered, { color: pocket.onBrand }]}
      >
        {widenSeparators(figure, figureStyle)}
      </Animated.Text>
      <Text
        style={[
          textStyle("bodyMedium"),
          styles.centered,
          { color: pocket.brandPencil },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

type FigureStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  color: string;
  fontVariant: "tabular-nums"[];
};

/**
 * The odometer: one column per digit, still characters between them; the
 * thousands separator widened as in the still figure (03-typography § Money).
 */
export function Odometer({
  from,
  to,
  euroStyle,
  centsStyle,
  euroLength,
}: {
  from: string;
  to: string;
  euroStyle: FigureStyle;
  centsStyle: { fontFamily: string; fontSize: number; lineHeight: number };
  euroLength: number;
}) {
  const cols = rollColumns(from, to);
  return (
    <View
      style={styles.odometer}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {cols.map((col, i) => {
        const style =
          i < euroLength ? euroStyle : { ...euroStyle, ...centsStyle };
        if (col.to === null || col.from === null || col.from === col.to)
          return (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: columns are positions
              key={i}
              style={
                col.char === NNBSP
                  ? {
                      ...style,
                      letterSpacing: separatorSpacing(
                        style.fontSize,
                        style.letterSpacing,
                      ),
                    }
                  : style
              }
            >
              {col.char}
            </Text>
          );
        return (
          <DigitColumn
            key={`place-${col.order}`}
            from={col.from}
            to={col.to}
            order={col.order}
            style={style}
          />
        );
      })}
    </View>
  );
}

function DigitColumn({
  from,
  to,
  order,
  style,
}: {
  from: number;
  to: number;
  order: number;
  style: FigureStyle;
}) {
  const h = style.lineHeight;
  const y = useSharedValue(-from * h);
  useEffect(() => {
    y.value = withDelay(
      Math.min(
        order * motion.stagger.digit,
        ROLL_MS - motion.web.spatialDefault.duration,
      ),
      withSpring(-to * h, ROLL),
    );
  }, [to, h, order, y]);
  const strip = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  return (
    <View style={{ height: h, overflow: "hidden" }}>
      {/* The column's width is its widest digit (tabular figures). */}
      <Text style={[style, styles.hidden]}>0</Text>
      <Animated.View style={[styles.strip, strip]}>
        {DIGITS.map((d) => (
          <Text key={d} style={style}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

const styles = StyleSheet.create({
  card: { alignSelf: "stretch", marginHorizontal: space[4] },
  content: {
    alignItems: "center",
    paddingTop: space[6],
    paddingBottom: space[12],
    paddingHorizontal: space[4],
  },
  forecastContent: { paddingTop: space[4], paddingBottom: space[8] },
  forecastFigure: { marginBottom: space[2] },
  pace: {
    marginTop: space[3],
    justifyContent: "center",
    gap: space[1],
    alignSelf: "stretch",
    minHeight: 48,
  },
  detail: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  figureButton: { alignItems: "center", minHeight: 48 },
  figure: {
    alignSelf: "center",
    marginTop: space[2],
    marginBottom: space[5],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  swipe: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    transform: [{ rotate: "-2deg" }],
    borderTopLeftRadius: corner.small,
    borderBottomLeftRadius: corner.small,
    borderTopRightRadius: corner.medium,
    borderBottomRightRadius: corner.medium,
  },
  // The hatched swipe: the swipe's shape across the whole figure, outlined.
  overSwipe: {
    right: 0,
    borderWidth: OVER_HERO_HATCH.outline,
    overflow: "hidden",
  },
  semiBold: { fontFamily: "PocketText-SemiBold" },
  link: { textDecorationLine: "underline" },
  wrapped: { alignSelf: "flex-end" },
  // A row, so its Text takes the figure's width, not the box's.
  measure: {
    position: "absolute",
    opacity: 0,
    left: -9999,
    width: 4000,
    flexDirection: "row",
  },
  centered: { textAlign: "center" },
  // Side by side, centered; at large font sizes on a narrow screen
  // _cette semaine_ wraps under _par jour_ (each line centered) rather than
  // the centered pair overflowing both edges of the card and clipping a
  // figure (10-accessibility § Text size and zoom).
  summary: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space[6],
    rowGap: space[3],
    minHeight: 48,
  },
  summaryColumn: { alignItems: "center", gap: space[1], maxWidth: "100%" },
  // The card's one button, centered like the sentence above it (pocket-
  // components § Hero amount); at 200 % its label wraps, each line centered
  // (Button), the button never wider than the card.
  button: { marginTop: space[2], alignSelf: "stretch", alignItems: "center" },
  buttonSelf: { alignSelf: "center", maxWidth: "100%" },
  odometer: { flexDirection: "row", alignItems: "flex-end" },
  strip: { position: "absolute", top: 0, left: 0, right: 0 },
  hidden: { opacity: 0 },
});
