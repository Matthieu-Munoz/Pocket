// What waits in the pocket's mouth (pocket-objects § Slip): one slip per
// thing, the front one whole, up to two behind by their title, then a count
// that opens the whole list. Put it in `Pocket`'s `slips`.
//
// - `home.slips.put-away`: the front slip goes down behind the pocket once
//   `onAct` has resolved, never before; a save that fails leaves it where it
//   is, with its error, and a second tap while saving does nothing. The next
//   one is then in front, its button focused; after the last, the figure. The
//   next one is the list's as it is by then: the save may have added a slip.
//   _Ignorer_ from TalkBack's menu ends the same way, with nothing moving.
// - `gesture`: the front slip's thing was just done on the screen itself (a
//   discovery slip's gesture). It goes away the same way, the focus staying
//   where the finger is.
// - `home.slips.bring-forward`: a slip behind rises to the front. Nothing is
//   done or lost: the order is the data's again at the next visit.
// - A slip put away is hidden until the list gives a new reading of it: a new
//   object for the same id. Give the same objects while nothing changed
//   (memoize them on the data): `short` or `unsent` name a lasting condition,
//   and a month still short after a save shows its slip again.
// - Undo brings a slip back still, in its place: only what was pressed here
//   moves. The stack never reads what a slip is about (`key`).
import {
  moreSlips,
  type SlipChoice,
  type SlipStack as Slips,
  type SlipView,
  stackSlips,
  toDoLabel,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { EXIT, springFor } from "../motion";
import { writeErrorMessage } from "../plan/useOnline";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { focusOn } from "./focus";
import { HiddenHeading } from "./HiddenHeading";
import { Mouth } from "./Mouth";
import { objectSize, objectTextStyle } from "./object-type";
import { useStillPress } from "./still-press";

const RISE = springFor(motion.standard.spatialFast);
const SHIFT = { ...RISE, overshootClamping: true };
const CLOSE_MS = motion.webStandard.spatialDefault.duration;
/** The part of a slip the pocket hides. */
const HIDDEN = lock.size.slipHidden;
/** Where the next slip, and a chosen one, come from. */
const NEXT_FROM = -space["1half"];
const CHOSEN_FROM = lock.size.slipChosenFrom;

export type SlipStackProps = {
  slips: Slips<SlipView>;
  /**
   * The front slip's button. Resolved once the thing is saved: the slip goes
   * away. Resolved `false` (its sheet was closed): it stays. Rejected: it
   * stays, with the error.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: what an async handler returns
  onAct: (slip: SlipView) => Promise<boolean | void> | boolean | void;
  /** _Ignorer_ from TalkBack's menu, as in the slip's detail; resolved as `onAct`. */
  onChoice: (
    slip: SlipView,
    choice: SlipChoice,
    // biome-ignore lint/suspicious/noConfusingVoidType: what an async handler returns
  ) => Promise<boolean | void> | boolean | void;
  /** Its action opens a sheet first: no progress on the button meanwhile. */
  asks?: (slip: SlipView) => boolean;
  /** Its detail is a sentence, on two lines: a tip's height. */
  tall?: (slip: SlipView) => boolean;
  /** Whether the slip the list just let go of was done on the screen, now. */
  gesture?: (slip: SlipView) => boolean;
  /** A reviewing sheet may report its action after its native exit. */
  // biome-ignore lint/suspicious/noConfusingVoidType: Home opens a sheet without awaiting its result
  onMore: (slip: SlipView) => void | Promise<"done" | "ignore" | false>;
  /** The list can open any slip through the same review path. */
  onAll: (open: (slip: SlipView) => void) => void;
  /** A new request takes precedence over a previously chosen slip. */
  request?: { id: string | null };
  /** A failed action belongs only to its own front slip. */
  failure?: {
    id: string;
    message: string;
    label: string;
    ignore: boolean;
    retry?: () => Promise<boolean>;
  };
  /** Takes the focus once no slip is left (`FigureButton`'s ref). */
  figure?: RefObject<HostInstance | null>;
  errorText?: (error: unknown) => string;
};

type Held = {
  /** The slips as they were when the button was pressed. */
  all: SlipView[];
  step: "saving" | "ignoring" | "reviewing" | "leaving" | "closing";
  /** Done on the screen, not from the slip: the focus isn't its own to move. */
  gesture?: true;
};
type Arrival = {
  /** Null: whichever is in front once the list is drawn without the one done. */
  id: string | null;
  from: number;
  focus: "button" | "text" | null;
} | null;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function SlipStack({
  slips,
  onAct,
  onChoice,
  asks,
  tall,
  gesture,
  onMore,
  onAll,
  figure,
  request,
  failure,
  errorText = writeErrorMessage,
}: SlipStackProps) {
  const reduced = useReducedMotion();
  const busy = useRef<symbol | null>(null);
  const activeFront = useRef<SlipView | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // While one is being done the stack is what it was: the save may take the
  // slip out of the data before it has left the screen.
  const [held, setHeld] = useState<Held | null>(null);
  const [first, setFirst] = useState<string | null>(null);
  // Another screen is shown: at the next visit the order is the data's again.
  const visited = useIsFocused();

  // Put away, until the data follows. The slip itself, not its id: one that
  // comes back (Undo) is another.
  const [gone, setGone] = useState<SlipView | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [arrival, setArrival] = useState<Arrival>(null);
  // The one the slips behind have already moved for: it stays as long as its
  // slip is in front, and a later sync isn't it (M4).
  const [settled, setSettled] = useState<Arrival>(null);

  const waiting = slips.all.filter((s) => s !== gone);
  const chosen = waiting.find((s) => s.id === first);
  const order = chosen
    ? [chosen, ...waiting.filter((s) => s !== chosen)]
    : waiting;
  const shown = held?.all ?? order;
  const { front, behind, rest } = stackSlips(shown);

  // The front slip as last drawn: let go of by its own gesture, it is held
  // from this very drawing until it is behind the pocket.
  const [drawn, setDrawn] = useState(front);
  if (!held && drawn !== front) {
    setDrawn(front);
    if (
      drawn &&
      drawn !== gone &&
      visited &&
      !reduced &&
      !slips.all.some((s) => s.id === drawn.id) &&
      gesture?.(drawn)
    )
      setHeld({ all: [drawn, ...order], step: "leaving", gesture: true });
  }

  // The list as last given, for what is still running.
  const latest = useRef(slips.all);
  const openDetail = useRef(onMore);
  const reduce = useRef(reduced);
  useLayoutEffect(() => {
    latest.current = slips.all;
    openDetail.current = onMore;
    reduce.current = reduced;
  }, [slips.all, onMore, reduced]);
  const landing = arrival !== null && arrival.id === null && held === null;
  if (landing && front) setArrival({ ...arrival, id: front.id });
  const toFigure = landing && !front;
  const focusFigure = toFigure && arrival.focus !== null;
  useEffect(() => {
    if (!toFigure) return;
    setArrival(null);
    if (figure && focusFigure)
      focusOn(() =>
        alive.current && !activeFront.current ? figure.current : null,
      );
  }, [toFigure, focusFigure, figure]);

  useLayoutEffect(() => {
    activeFront.current = front;
    if (!held) {
      if (first && !chosen) setFirst(null);
      if (arrival?.id && arrival.id !== front?.id) setArrival(null);
      return;
    }
    // A native review can be open during sync. Follow the wording still
    // under review until the accepted slip disappears from the ledger.
    if (held.step === "reviewing") {
      const current = slips.all.find((s) => s.id === front?.id);
      if (current && current !== front)
        setHeld({
          ...held,
          all: [current, ...slips.all.filter((s) => s !== current)],
        });
      return;
    }
    if (held.step !== "leaving" && held.step !== "closing") return;
    // A restored slip, or new work arriving as the mouth closes,
    // supersedes the pending departure and its deferred focus.
    const restored = slips.all.some((s) => s.id === front?.id && s !== front);
    if (
      restored ||
      (held.step === "closing" && slips.all.some((s) => s !== front))
    ) {
      busy.current = null;
      setHeld(null);
      setArrival(null);
    } else if (reduced) {
      busy.current = null;
      setGone(front);
      setHeld(null);
      setArrival({ id: null, from: 0, focus: held.gesture ? null : "button" });
    }
  }, [slips.all, front, held, first, chosen, arrival, reduced]);
  useLayoutEffect(() => {
    if (visited) return;
    setFirst(null);
    setArrival(null);
    setHeld(null);
    busy.current = null;
  }, [visited]);
  useLayoutEffect(() => {
    if (!request) return;
    const match = latest.current.find((s) => s.id === request.id);
    busy.current = null;
    setHeld(null);
    setFirst(match?.id ?? null);
    setArrival(match ? { id: match.id, from: 0, focus: "text" } : null);
  }, [request]);

  /** Down behind the pocket; after the last one, the mouth closes. */
  const goBehind = useCallback(
    async (slip: SlipView, active: () => boolean) => {
      await wait(EXIT.duration);
      if (active() && latest.current.every((s) => s === slip)) {
        setHeld((current) => current && { ...current, step: "closing" });
        await wait(CLOSE_MS);
      }
    },
    [],
  );
  const act = async (
    slip: SlipView,
    perform: () =>
      | ReturnType<SlipStackProps["onAct"]>
      | Promise<"done" | "ignore" | false>,
    step: "saving" | "ignoring" | "reviewing",
  ) => {
    if (busy.current || !alive.current) return;
    if (
      step !== "reviewing" &&
      activeFront.current &&
      activeFront.current !== slip
    )
      return;
    const token = Symbol();
    busy.current = token;
    const active = () => alive.current && busy.current === token;
    const selected =
      step === "reviewing"
        ? [slip, ...latest.current.filter((s) => s.id !== slip.id)]
        : shown;
    setError(null);
    setArrival(null);
    setHeld({ all: selected, step });
    const stay = (text?: string) => {
      if (!active()) return;
      busy.current = null;
      setHeld(null);
      if (text) setError({ id: slip.id, text });
    };
    let still = reduced || step === "ignoring";
    try {
      const done = await perform();
      if (done === false) return stay();
      if (done === "ignore" || reduce.current) still = true;
    } catch (e) {
      return stay(errorText(e));
    }
    if (!active()) return;
    if (!still) {
      setHeld((current) => current && { ...current, step: "leaving" });
      await goBehind(slip, active);
    }
    if (!active()) return;
    busy.current = null;
    setGone(slip);
    setHeld(null);
    setArrival({ id: null, from: still ? 0 : NEXT_FROM, focus: "button" });
  };
  const gestured = held?.gesture ? held.all[0] : undefined;
  useEffect(() => {
    if (!gestured) return;
    const token = Symbol();
    busy.current = token;
    const active = () => alive.current && busy.current === token;
    void goBehind(gestured, active).then(() => {
      if (!active()) return;
      busy.current = null;
      setGone(gestured);
      setHeld(null);
      setArrival({ id: null, from: NEXT_FROM, focus: null });
    });
  }, [gestured, goBehind]);
  const review = (slip: SlipView) => {
    if (busy.current || !alive.current) return;
    const current = latest.current.find(
      (s) =>
        s.id === slip.id && s.title === slip.title && s.detail === slip.detail,
    );
    if (!current) return;
    const result = openDetail.current(current);
    if (result) void act(current, () => result, "reviewing");
  };
  const bring = (slip: SlipView) => {
    if (busy.current) return;
    setError(null);
    setFirst(slip.id);
    setArrival({
      id: slip.id,
      from: reduced ? 0 : CHOSEN_FROM,
      focus: "text",
    });
  };

  // Undo brings a slip back still: only what was pressed here moves.
  const shifts =
    !!arrival?.from && arrival.id === front?.id && arrival !== settled;
  useEffect(() => {
    if (shifts) setSettled(arrival);
  }, [shifts, arrival]);

  if (!front) return null;
  const last = held?.step === "closing";
  const failed = failure?.id === front.id && !held ? failure : undefined;
  const retry = failed?.retry;
  // The front slip is first in the tree, at the bottom of the drawing.
  return (
    <Mouth closing={last}>
      <HiddenHeading>{toDoLabel(shown.length)}</HiddenHeading>
      <View style={styles.stack}>
        {last ? null : (
          <Front
            key={front.id}
            slip={front}
            saving={held?.step === "saving" && !asks?.(front)}
            leaving={held?.step === "leaving"}
            sentence={tall?.(front) ?? false}
            arrival={arrival?.id === front.id ? arrival : null}
            error={
              failed?.message ?? (error?.id === front.id ? error.text : null)
            }
            retry={
              failed && retry
                ? {
                    label: failed.label,
                    press: () => {
                      if (activeFront.current === front)
                        void act(
                          front,
                          retry,
                          failed.ignore ? "ignoring" : "saving",
                        );
                    },
                  }
                : undefined
            }
            onAct={() => void act(front, () => onAct(front), "saving")}
            onMore={front.more ? () => review(front) : undefined}
            onIgnore={(choice) =>
              void act(front, () => onChoice(front, choice), "ignoring")
            }
          />
        )}
        {behind.map((slip, i) => (
          <Behind
            key={slip.id}
            depth={i + 1}
            shifts={shifts}
            title={slip.title}
            onPress={() => bring(slip)}
          />
        ))}
        {rest > 0 ? (
          <Behind
            depth={behind.length + 1}
            shifts={shifts}
            title={moreSlips(rest)}
            onPress={() => {
              if (!busy.current) onAll(review);
            }}
          />
        ) : null}
      </View>
    </Mouth>
  );
}

function Front({
  slip,
  saving,
  leaving,
  sentence,
  arrival,
  error,
  retry,
  onAct,
  onMore,
  onIgnore,
}: {
  slip: SlipView;
  saving: boolean;
  leaving: boolean;
  sentence: boolean;
  arrival: Arrival;
  error: string | null;
  retry?: { label: string; press: () => void };
  onAct: () => void;
  onMore?: () => void;
  onIgnore: (choice: SlipChoice) => void;
}) {
  const { colors, pocket, highContrast } = useTheme();
  const { fontScale } = useWindowDimensions();
  const y = useSharedValue(arrival?.from ?? 0);
  const button = useRef<HostInstance | null>(null);
  const words = useRef<HostInstance | null>(null);
  const read = useStillPress(onMore);
  useEffect(() => {
    if (!arrival) return;
    let active = true;
    y.value = arrival.from ? withSpring(0, RISE) : 0;
    if (arrival.focus === "button")
      focusOn(() => (active ? button.current : null), true);
    else if (arrival.focus === "text")
      focusOn(() => (active ? words.current : null));
    return () => {
      active = false;
    };
  }, [arrival, y]);
  // Its own height: larger text makes a taller slip.
  const tall = useRef((sentence ? size.slipTip : size.slip) + HIDDEN);
  useEffect(() => {
    if (!leaving) return;
    y.value = withTiming(tall.current, EXIT);
    return () => {
      y.value = 0;
    };
  }, [leaving, y]);
  const moving = leaving || !!arrival;
  const travel = useAnimatedStyle(() => ({
    transform: [{ translateY: moving ? y.value : 0 }],
  }));
  const titleStyle = [
    textStyle("titleMedium"),
    styles.title,
    { color: colors.onSurface },
  ];
  const detailStyle = [objectTextStyle("detail"), { color: pocket.pencil }];
  const text = (
    <>
      <Text style={titleStyle}>{widenSeparators(slip.title, titleStyle)}</Text>
      <Text style={detailStyle}>
        {widenSeparators(slip.detail, detailStyle)}
      </Text>
    </>
  );
  const said = `${slip.title}${/[?!.…]$/.test(slip.title) ? "" : ","} ${slip.detail}`;
  const ignore = slip.more?.choices.find((c) => c.kind === "ignore");
  return (
    <Animated.View
      onLayout={(e) => {
        tall.current = e.nativeEvent.layout.height;
      }}
      style={[
        styles.slip,
        sentence && styles.sentence,
        { backgroundColor: pocket.slip },
        highContrast && { ...styles.outlined, borderColor: pocket.pencilLine },
        stacksAt(fontScale) && styles.tall,
        travel,
      ]}
    >
      <View style={styles.words}>
        {onMore ? (
          <RingPressable
            ref={words}
            ring={{ radius: corner.small }}
            accessibilityRole="button"
            accessibilityLabel={said}
            accessibilityActions={
              ignore && [{ name: ignore.kind, label: ignore.label }]
            }
            onAccessibilityAction={(e) => {
              if (ignore && e.nativeEvent.actionName === ignore.kind)
                onIgnore(ignore);
            }}
            {...read}
            style={styles.more}
          >
            {text}
          </RingPressable>
        ) : (
          <View ref={words} accessible accessibilityLabel={said}>
            {text}
          </View>
        )}
        <Reveal open={error !== null}>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("titleSmall"),
              objectSize("detail"),
              { color: colors.onSurface },
            ]}
          >
            {error}
          </Text>
        </Reveal>
        <Reveal open={retry !== undefined}>
          {retry ? (
            <Button
              variant="text"
              flush="start"
              label={retry.label}
              accessibilityLabel={retry.label}
              onPress={retry.press}
            />
          ) : null}
        </Reveal>
      </View>
      <View ref={button} collapsable={false}>
        <Button
          object
          variant="tonal"
          label={slip.button}
          accessibilityLabel={slip.spoken}
          loading={saving}
          onPress={onAct}
        />
      </View>
    </Animated.View>
  );
}

function Behind({
  depth,
  shifts,
  title,
  onPress,
}: {
  /** 1 just behind the front slip, 2 behind that. */
  depth: number;
  /** Something was pressed here: it slides to its new place in the stack. */
  shifts: boolean;
  title: string;
  onPress: () => void;
}) {
  const { pocket, highContrast } = useTheme();
  const reduced = useReducedMotion();
  const still = useStillPress(onPress);
  const place = useSharedValue(depth);
  const was = useRef(depth);
  useLayoutEffect(() => {
    if (was.current === depth) return;
    was.current = depth;
    place.value = shifts && !reduced ? withSpring(depth, SHIFT) : depth;
  }, [depth, shifts, reduced, place]);
  const { slipBehind, slipFar } = pocket;
  const back = useAnimatedStyle(() => ({
    marginHorizontal: place.value * space["1half"],
    backgroundColor: interpolateColor(
      place.value,
      [1, 2],
      [slipBehind, slipFar],
    ),
  }));
  // The titles keep the front slip's edge, and every one has at least 6dp
  // before it, the far slip's too (D16.38, the owner's word).
  const edge = useAnimatedStyle(() => ({
    paddingLeft: Math.max(
      space[3] - place.value * space["1half"],
      space["1half"],
    ),
  }));
  return (
    <Animated.View
      style={[
        styles.behind,
        { zIndex: -depth },
        highContrast && { ...styles.outlined, borderColor: pocket.pencilLine },
        back,
      ]}
    >
      <RingPressable
        ring={{ radius: corner.medium, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={title}
        {...still}
        style={styles.behindTitle}
      >
        <Animated.View style={edge}>
          <Text style={[textStyle("labelLarge"), { color: pocket.pencil }]}>
            {widenSeparators(title, textStyle("labelLarge"))}
          </Text>
        </Animated.View>
      </RingPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stack: { flexDirection: "column-reverse" },
  slip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.slip + HIDDEN,
    marginBottom: -HIDDEN,
    // Round the button's 48dp target: 62 in all.
    paddingTop: lock.space.gap,
    paddingBottom: HIDDEN + 7,
    paddingLeft: space[3],
    paddingRight: lock.space.inner,
    borderTopLeftRadius: corner.slip,
    borderTopRightRadius: corner.slip,
  },
  sentence: { minHeight: size.slipTip + HIDDEN },
  // The button goes under the words.
  tall: { flexDirection: "column", alignItems: "stretch", gap: space[1] },
  outlined: { borderWidth: size.fieldBorder },
  words: { flexGrow: 1, flexShrink: 1 },
  more: { minHeight: lock.size.slipMore, justifyContent: "center" },
  title: { lineHeight: lock.lineHeight.slipTitle },
  behind: {
    marginBottom: -space[10],
    borderTopLeftRadius: corner.medium,
    borderTopRightRadius: corner.medium,
    overflow: "hidden",
  },
  behindTitle: {
    minHeight: size.slipBehind + space[10],
    paddingTop: lock.space.rowPadV,
    paddingBottom: space[10] + 5,
    paddingRight: space[3],
  },
});
