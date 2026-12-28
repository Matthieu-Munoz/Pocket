// The first-run tour (onboarding design § The tour), as locked
// (docs/design/prototypes/decouverte): five gestures on an example month,
// then _À toi_. All of it lives here: nothing is written, sent, or kept when
// it is left halfway.
//
// - The sentence and the stage scroll on a short phone or with large text;
//   the bar and the button stay.
// - TalkBack: what a gesture did is said once. Where the thing pressed has
//   gone (the slip, a sheet, _Continuer_), the focus goes to the sentence,
//   which says it; where it stays (a line, the months), it is announced.
// - Add stands where the bottom's button does, over the page, for what
//   holding it offers (`navigation.add.second-action`).
import {
  TOUR_COPY as C,
  DISCOVER_COPY,
  TOUR_END,
  TOUR_LINES,
  TOUR_START,
  type TourLineKey,
  type TourState,
  tourLabel,
  tourMade,
  tourReducer,
  tourRest,
  tourRestWhile,
  tourText,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useFocusEffect } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  BackHandler,
  type HostInstance,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { EXIT, fadeFor, springFor } from "../motion";
import { focusAfterSheet, focusOn } from "../objects/focus";
import {
  objectPencilStyle,
  objectSize,
  objectTextStyle,
} from "../objects/object-type";
import { widenSeparators } from "../pocket/MoneyText";
import { AddButton } from "../system/AddButton";
import {
  type SecondAction,
  SecondActionLayers,
  type SecondActionState,
  useSecondAction,
} from "../system/AddButtonSecond";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { PocketShape } from "../system/PocketShape";
import { ScrollPress } from "../system/Pressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { tourLock } from "./lock";
import { NoteSheet } from "./NoteSheet";
import { PaySlip } from "./PaySlip";
import { PlanLines, type Stroke } from "./PlanLines";
import { Shade } from "./Shade";
import { SpendingLines } from "./SpendingLines";
import { TestSheet } from "./TestSheet";
import { TourFigure } from "./TourFigure";
import { TourGoal, TourMonths } from "./TourMonths";
import { tourFoot } from "./tour-logic";

const FADE = fadeFor(motion.standard.effectsDefault);
const SHUT = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
/** Longer than TalkBack takes to look at the screen under a sheet. */
const HUSHED_MS = 4000;
const GESTURES = [0, 1, 2, 3, 4] as const;
const NOTHING: readonly SecondAction[] = [];

export type TourScreenProps = {
  start?: TourState;
  /** Played again from _Découvrir Pocket_: it ends on one button. */
  replay: boolean;
  /** _Passer_, at any gesture. */
  onSkip: (tour: TourState) => void;
  /** _À toi_ was reached. */
  onEnd: () => void;
  onPrepare: () => void;
  onLater: () => void;
  /** A replay's _Terminer_, and back on its first gesture. */
  onLeave: () => void;
};

export function TourScreen({
  start = TOUR_START,
  replay,
  onSkip,
  onEnd,
  onPrepare,
  onLater,
  onLeave,
}: TourScreenProps) {
  const { colors, pocket } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tour, act] = useReducer(tourReducer, start);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  // The last colour is still going in: the sentence waits for it.
  const [settling, setSettling] = useState(false);
  // Two lines are going up: the next gesture waits for them.
  const [leaving, setLeaving] = useState(false);
  const [sheet, setSheet] = useState<"note" | "test" | null>(null);
  const [footHeight, setFootHeight] = useState<number>(
    tourLock.foot.room + insets.bottom,
  );

  const { gesture } = tour;
  const ended = gesture === TOUR_END;
  const made = tourMade(tour) && !settling;
  // Until the marker is there, the gesture still asks what it asked.
  const shown: TourState = settling
    ? { ...tour, planned: tour.planned.slice(0, -1) }
    : tour;
  const rest = tourRest(tour);
  const room = Math.min(width, tourLock.column) - 2 * space[4];

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(
      () => setSettling(false),
      reduced ? 0 : motion.budget.plan,
    );
    return () => clearTimeout(timer);
  }, [settling, reduced]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      setLeaving(false);
      act({ type: "next" });
    }, EXIT.duration);
    return () => clearTimeout(timer);
  }, [leaving]);

  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  }, [onEnd]);
  useEffect(() => {
    if (ended) end.current();
  }, [ended]);

  const { title, detail } = tourText(shown, { replay });
  const sentence = detail ? `${title} ${detail}` : title;
  const words = useRef<HostInstance>(null);
  const before = useRef(sentence);
  /** A sheet did it, and is going. */
  const bySheet = useRef(false);
  /** The bar is kept from TalkBack while a sheet goes: it lands on the words. */
  const [hushed, setHushed] = useState(0);
  useEffect(() => {
    if (!hushed) return;
    const timer = setTimeout(() => setHushed(0), HUSHED_MS);
    return () => clearTimeout(timer);
  }, [hushed]);
  useEffect(() => {
    if (before.current === sentence) return;
    before.current = sentence;
    const left = bySheet.current;
    bySheet.current = false;
    if (left) return focusAfterSheet(() => words.current);
    // What was pressed is still there: it keeps the focus.
    if (made && (gesture === 1 || gesture === 4))
      AccessibilityInfo.announceForAccessibility(sentence);
    else focusOn(() => words.current);
  }, [sentence, made, gesture]);

  const onNext = () => {
    // Pressed again while they leave: at once.
    if (gesture === 1 && !reduced && !leaving) return setLeaving(true);
    setLeaving(false);
    act({ type: "next" });
  };
  const onBack = () => {
    setLeaving(false);
    setStroke(null);
    setSettling(false);
    if (gesture === 0) return onLeave();
    act({ type: "back" });
  };
  const onRelease = (line: TourLineKey, full: boolean) => {
    setStroke(null);
    if (!full || gesture !== 1 || tour.planned.includes(line)) return;
    act({ type: "plan", line });
    haptic("segmentTick");
    if (tour.planned.length === TOUR_LINES.length - 1) return setSettling(true);
    const now = TOUR_LINES.find((l) => l.key === line);
    if (!now) return;
    const planned = tourReducer(tour, { type: "plan", line });
    AccessibilityInfo.announceForAccessibility(
      C.plannedSaid(now, tourRest(planned)),
    );
  };

  const holds = tourFoot(tour, settling);
  // Nothing to press yet: its room is the stage's, and nothing there moves.
  const empty = holds === "none";
  const second = useTest(holds === "test", () => setSheet("test"));
  useBack(() => {
    if (second?.up) second.hide();
    else if (gesture === 0 && !replay) BackHandler.exitApp();
    else onBack();
  });

  const say = useAnimatedFade(sentence, reduced);
  const canGoBack = gesture > 0 || replay;
  return (
    <GestureHandlerRootView
      style={[styles.page, { backgroundColor: colors.surface }]}
    >
      <View style={[styles.column, { paddingTop: insets.top }]}>
        <View
          testID="tour-bar"
          style={styles.bar}
          importantForAccessibility={hushed ? "no-hide-descendants" : "auto"}
        >
          {canGoBack ? (
            <IconButton
              icon="arrow_back"
              label={gesture === 0 ? DISCOVER_COPY.back : C.back}
              color={colors.onSurface}
              onPress={onBack}
            />
          ) : (
            <View style={styles.noBack} />
          )}
          {ended ? null : (
            <>
              <Segments gesture={gesture} />
              <Button
                object
                variant="text"
                label={C.skip}
                style={styles.skip}
                onPress={() => onSkip(tour)}
              />
            </>
          )}
        </View>
        <ScrollPress>
          <ScrollView
            testID="tour-scroll"
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              empty && { paddingBottom: insets.bottom },
            ]}
          >
            <Animated.View style={[styles.say, say]}>
              <View
                ref={words}
                accessible
                accessibilityRole="header"
                accessibilityLabel={sentence}
              >
                <Sentence
                  title={title}
                  detail={detail}
                  narrow={width <= tourLock.narrow}
                />
              </View>
            </Animated.View>
            <View testID="tour-stage" style={styles.stage}>
              <Mouth shut={gesture === 0 ? tour.paid : !ended}>
                {gesture === 0 && !tour.paid ? (
                  <PaySlip
                    onPaid={() => {
                      haptic("segmentTick");
                      act({ type: "pay" });
                    }}
                  />
                ) : null}
              </Mouth>
              <PocketShape
                tone="brand"
                topRadius={corner.pocket}
                depth={size.pocketArc}
                style={styles.front}
              >
                <View style={styles.label}>
                  <Text
                    style={[objectTextStyle("name"), { color: pocket.onBrand }]}
                  >
                    {tourLabel(shown)}
                  </Text>
                  {ended ? null : (
                    <Text style={[EXAMPLE, { color: pocket.brandPencil }]}>
                      {C.example}
                    </Text>
                  )}
                </View>
                {gesture === 4 ? (
                  <TourMonths
                    month={tour.month}
                    onMonth={(index) => act({ type: "month", index })}
                  />
                ) : (
                  <TourFigure
                    value={
                      ended
                        ? 0
                        : stroke
                          ? tourRestWhile(tour, stroke.line, stroke.ratio)
                          : rest
                    }
                    look={
                      ended || !tour.paid ? "dry" : rest < 0 ? "short" : "swipe"
                    }
                    held={stroke !== null}
                    scope={gesture}
                    drying={ended}
                    room={room}
                  />
                )}
              </PocketShape>
              <View style={styles.below}>
                {gesture === 1 ? (
                  <PlanLines
                    planned={tour.planned}
                    leaving={leaving}
                    onStroke={setStroke}
                    onRelease={onRelease}
                  />
                ) : null}
                {gesture === 2 || gesture === 3 ? (
                  <SpendingLines tour={tour} />
                ) : null}
                {gesture === 4 ? <TourGoal month={tour.month} /> : null}
              </View>
            </View>
          </ScrollView>
        </ScrollPress>
        <View
          testID="tour-foot"
          onLayout={(e) => {
            if (!empty) setFootHeight(e.nativeEvent.layout.height);
          }}
          style={[
            styles.foot,
            empty
              ? styles.emptyFoot
              : {
                  minHeight: tourLock.foot.room + insets.bottom,
                  paddingBottom: tourLock.foot.under + insets.bottom,
                },
          ]}
        >
          {holds === "continue" ? (
            <Button
              foot
              variant="primary"
              label={C.continue}
              onPress={onNext}
            />
          ) : null}
          {holds === "end" ? (
            <End
              replay={replay}
              onPrepare={onPrepare}
              onLater={onLater}
              onLeave={onLeave}
            />
          ) : null}
        </View>
        {holds === "add" || holds === "test" ? (
          <SecondActionLayers
            state={second}
            add={
              <AddButton
                label={C.addExpense}
                second={second}
                onPress={second ? second.offer : () => setSheet("note")}
              />
            }
            addBox={{
              // In the middle of the foot, as its button.
              bottom:
                insets.bottom +
                Math.max(
                  space[2],
                  (footHeight - insets.bottom - size.fab - size.pressDepth) / 2,
                ),
              right: space[4],
            }}
          />
        ) : null}
      </View>
      {sheet === "note" ? (
        <NoteSheet
          onClose={() => setSheet(null)}
          onNote={(line, amount) => {
            setSheet(null);
            bySheet.current = true;
            setHushed((sheets) => sheets + 1);
            act({ type: "spend", line, amount });
          }}
        />
      ) : null}
      {sheet === "test" ? (
        <TestSheet
          tour={tour}
          onClose={() => setSheet(null)}
          onTested={() => {
            setSheet(null);
            bySheet.current = true;
            setHushed((sheets) => sheets + 1);
            act({ type: "test" });
          }}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

/**
 * Android's back, the screen's own answer to it. Only while the tour is
 * focused: a screen a reminder opens over it pops itself.
 */
function useBack(onBack: () => void) {
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  });
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}

/**
 * Gesture 4's Add: holding it offers _Tester un achat_, as in the app, and a
 * tap shows the same (`offer`), since that is what the gesture teaches.
 * TalkBack goes to what the tap showed.
 */
function useTest(
  on: boolean,
  onTest: () => void,
): (SecondActionState & { offer: () => void }) | null {
  const run = useRef(onTest);
  useEffect(() => {
    run.current = onTest;
  }, [onTest]);
  const [tapped, setTapped] = useState(false);
  const shown = useRef<HostInstance | null>(null);
  useEffect(() => {
    if (tapped) focusOn(() => shown.current);
  }, [tapped]);
  const [offers] = useState<readonly SecondAction[]>(() => [
    {
      id: "test",
      label: C.test,
      icon: "shopping_bag",
      onPress: () => {
        setTapped(false);
        run.current();
      },
    },
  ]);
  const state = useSecondAction(on ? offers : NOTHING);
  // Held after a tap, what shows is the hold's: it puts it away.
  if (tapped && (!on || state?.up)) setTapped(false);
  if (!state) return null;
  return {
    ...state,
    up: state.up || tapped,
    hide: () => {
      setTapped(false);
      state.hide();
    },
    choose: (index) => {
      setTapped(false);
      state.choose(index);
    },
    offer: () => setTapped(true),
    pill: (index) => {
      const place = state.pill(index);
      return (view) => {
        shown.current = view;
        place(view);
      };
    },
  };
}

/** The sentence fades in; the pocket under it never moves. */
function useAnimatedFade(sentence: string, reduced: boolean) {
  const opacity = useSharedValue(1);
  const drawn = useRef(sentence);
  useLayoutEffect(() => {
    if (drawn.current === sentence) return;
    drawn.current = sentence;
    if (reduced) return;
    opacity.value = 0;
    opacity.value = withSpring(1, FADE);
  }, [sentence, reduced, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

function Sentence({
  title,
  detail,
  narrow,
}: {
  title: string;
  detail: string | null;
  narrow: boolean;
}) {
  const { colors, pocket } = useTheme();
  const big = narrow ? SMALLER : TITLE;
  return (
    <>
      <Text
        textBreakStrategy="balanced"
        style={[big, { color: colors.onSurface }]}
      >
        {widenSeparators(title, big)}
      </Text>
      {detail ? (
        <Text style={[DETAIL, styles.detail, { color: pocket.pencil }]}>
          {widenSeparators(detail, DETAIL)}
        </Text>
      ) : null}
    </>
  );
}

/** The five gestures: made in ink, the one shown in yellow. */
function Segments({ gesture }: { gesture: TourState["gesture"] }) {
  const { colors, pocket, group, dark } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={C.progress(gesture)}
      style={styles.segments}
    >
      {GESTURES.map((i) => (
        <View
          key={i}
          style={[styles.segment, { backgroundColor: colors.outlineVariant }]}
        >
          <Shade
            opacity={i < gesture ? 1 : 0}
            style={{ backgroundColor: colors.onSurface }}
          />
          <Shade
            opacity={i === gesture ? 1 : 0}
            style={[
              styles.now,
              { backgroundColor: pocket.heroSwipe },
              !dark && {
                borderWidth: size.hairline,
                borderColor: group("mimosa").edge,
              },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

/** Over the pocket: the slip's room, which closes once it is in. */
function Mouth({ shut, children }: { shut: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const to = shut ? tourLock.mouth.shut : tourLock.mouth.open;
  const height = useSharedValue<number>(to);
  const was = useRef<number>(to);
  useLayoutEffect(() => {
    if (was.current === to) return;
    was.current = to;
    height.value = reduced ? to : withSpring(to, SHUT);
  }, [to, reduced, height]);
  const opening = useAnimatedStyle(() => ({ height: height.value }));
  return (
    <Animated.View style={opening}>
      {/* The slip goes down behind the pocket, never out of its foot. */}
      <View pointerEvents="box-none" style={styles.behind}>
        {children}
      </View>
    </Animated.View>
  );
}

function End({
  replay,
  onPrepare,
  onLater,
  onLeave,
}: Pick<TourScreenProps, "replay" | "onPrepare" | "onLater" | "onLeave">) {
  if (replay)
    return <Button foot variant="primary" label={C.finish} onPress={onLeave} />;
  return (
    <>
      <Button foot variant="text" label={C.later} onPress={onLater} />
      <Button foot variant="primary" label={C.prepare} onPress={onPrepare} />
    </>
  );
}

const LARGE = textStyle("headlineLarge");
const MEDIUM = textStyle("headlineMedium");
/** 1 dp under the role, as locked; 2 on a narrow phone. */
const TITLE = {
  ...LARGE,
  fontSize: LARGE.fontSize - 1,
  lineHeight: tourLock.sentence.line,
};
const SMALLER = {
  ...MEDIUM,
  fontSize: MEDIUM.fontSize - 2,
  lineHeight: space[8],
};
const DETAIL = {
  ...textStyle("bodyLarge"),
  lineHeight: tourLock.sentence.detail,
};
const EXAMPLE = {
  ...objectPencilStyle("detail"),
  lineHeight: objectSize("name").lineHeight,
};

const styles = StyleSheet.create({
  page: { flex: 1 },
  column: {
    flex: 1,
    width: "100%",
    maxWidth: tourLock.column,
    alignSelf: "center",
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.topAppBarCompact,
    paddingLeft: space[1],
    paddingRight: space[2],
  },
  // On the segments' line: its room for a base is under it.
  skip: { top: size.pressDepth },
  noBack: { width: size.touchTarget, height: size.touchTarget },
  segments: {
    flex: 1,
    flexDirection: "row",
    gap: tourLock.segment.apart,
  },
  segment: {
    flex: 1,
    height: tourLock.segment.tall,
    borderRadius: tourLock.segment.round,
    overflow: "hidden",
  },
  now: { borderRadius: tourLock.segment.round },
  scroll: { flex: 1 },
  content: { flexGrow: 1 },
  say: {
    minHeight: tourLock.sentence.room,
    paddingTop: tourLock.sentence.over,
    paddingHorizontal: space[5],
  },
  detail: { marginTop: space["1half"] },
  stage: { paddingHorizontal: space[4] },
  behind: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: tourLock.mouth.open + space[12],
    overflow: "hidden",
  },
  front: {
    minHeight: tourLock.front.room,
    paddingBottom: tourLock.front.foot,
    // The stroke comes in from outside the pocket's edge.
    overflow: "hidden",
  },
  label: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: space[3],
    paddingTop: lock.space.cardTop,
    paddingHorizontal: space[5],
  },
  below: { marginTop: space[4] },
  emptyFoot: { paddingTop: 0 },
  foot: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: space[2],
    paddingTop: tourLock.foot.over,
    paddingHorizontal: space[4],
  },
});
