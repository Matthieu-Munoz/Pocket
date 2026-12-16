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
import { corner, motion, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type RefObject,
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { writeErrorMessage } from "../plan/useOnline";
import { Button } from "../system/Button";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { focusOn } from "./focus";
import { HiddenHeading } from "./HiddenHeading";

const RISE = springFor(motion.standard.spatialFast);
const CLOSE = springFor(motion.standard.spatialDefault);
const CLOSE_MS = motion.webStandard.spatialDefault.duration;
const LEAVE = {
  duration: motion.web.exit.duration,
  easing: Easing.bezier(0.3, 0, 0.8, 0.15),
};
/** The part of a slip the pocket hides. */
const HIDDEN = 38;
/** Where the next slip, and a chosen one, come from. */
const NEXT_FROM = -space["1half"];
const CHOSEN_FROM = 18;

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
  /** The front slip's text, when it has more to say or other choices. */
  onMore: (slip: SlipView) => void;
  /** _et 2 autres_: the list of everything waiting. */
  onAll: () => void;
  /** Takes the focus once no slip is left (`FigureButton`'s ref). */
  figure?: RefObject<HostInstance | null>;
  errorText?: (error: unknown) => string;
};

type Held = {
  /** The slips as they were when the button was pressed. */
  all: SlipView[];
  step: "saving" | "ignoring" | "leaving" | "closing";
};
type Arrival = {
  /** Null: whichever is in front once the list is drawn without the one done. */
  id: string | null;
  from: number;
  focus: "button" | "text";
} | null;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function SlipStack({
  slips,
  onAct,
  onChoice,
  asks,
  onMore,
  onAll,
  figure,
  errorText = writeErrorMessage,
}: SlipStackProps) {
  const reduced = useReducedMotion();
  const busy = useRef(false);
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
  useEffect(() => {
    if (!visited) setFirst(null);
  }, [visited]);
  // Put away, until the data follows. The slip itself, not its id: one that
  // comes back (Undo) is another.
  const [gone, setGone] = useState<SlipView | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [arrival, setArrival] = useState<Arrival>(null);

  const waiting = slips.all.filter((s) => s !== gone);
  const chosen = waiting.find((s) => s.id === first);
  const order = chosen
    ? [chosen, ...waiting.filter((s) => s !== chosen)]
    : waiting;
  const shown = held?.all ?? order;
  const { front, behind, rest } = stackSlips(shown);

  // The list as last given, for what is still running.
  const latest = useRef(slips.all);
  useLayoutEffect(() => {
    latest.current = slips.all;
  }, [slips.all]);
  const landing = arrival !== null && arrival.id === null && held === null;
  if (landing && front) setArrival({ ...arrival, id: front.id });
  const toFigure = landing && !front;
  useEffect(() => {
    if (!toFigure) return;
    setArrival(null);
    if (figure) focusOn(() => figure.current);
  }, [toFigure, figure]);

  const act = async (slip: SlipView, choice?: SlipChoice) => {
    // Only what the slip asks for goes into the pocket.
    const still = reduced || choice !== undefined;
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setArrival(null);
    setHeld({ all: shown, step: choice ? "ignoring" : "saving" });
    const stay = (text?: string) => {
      busy.current = false;
      if (!alive.current) return;
      setHeld(null);
      if (text) setError({ id: slip.id, text });
    };
    try {
      const done = await (choice ? onChoice(slip, choice) : onAct(slip));
      if (done === false) return stay();
    } catch (e) {
      return stay(errorText(e));
    }
    if (!alive.current) return;
    if (!still) {
      setHeld({ all: shown, step: "leaving" });
      await wait(LEAVE.duration);
      if (latest.current.every((s) => s === slip)) {
        setHeld({ all: shown, step: "closing" });
        await wait(CLOSE_MS);
      }
    }
    busy.current = false;
    if (!alive.current) return;
    setGone(slip);
    setHeld(null);
    setArrival({ id: null, from: still ? 0 : NEXT_FROM, focus: "button" });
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

  if (!front) return null;
  const last = held?.step === "closing";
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
            arrival={arrival?.id === front.id ? arrival : null}
            error={error?.id === front.id ? error.text : null}
            onAct={() => void act(front)}
            onMore={front.more ? () => onMore(front) : undefined}
            onIgnore={(choice) => void act(front, choice)}
          />
        )}
        {behind.map((slip, i) => (
          <Behind
            key={slip.id}
            depth={i + 1}
            title={slip.title}
            onPress={() => bring(slip)}
          />
        ))}
        {rest > 0 ? (
          <Behind
            depth={behind.length + 1}
            title={moreSlips(rest)}
            onPress={() => {
              if (!busy.current) onAll();
            }}
          />
        ) : null}
      </View>
    </Mouth>
  );
}

/** The last slip gone, the page comes up by the mouth's height. */
function Mouth({
  closing,
  children,
}: {
  closing: boolean;
  children: React.ReactNode;
}) {
  const tall = useRef(0);
  const height = useSharedValue(0);
  useLayoutEffect(() => {
    if (!closing) return;
    height.value = tall.current;
    height.value = withSpring(0, CLOSE);
  }, [closing, height]);
  const style = useAnimatedStyle(() => ({ height: Math.max(0, height.value) }));
  return (
    <Animated.View
      style={[styles.mouth, closing && style]}
      onLayout={(e) => {
        if (!closing) tall.current = e.nativeEvent.layout.height;
      }}
    >
      {children}
    </Animated.View>
  );
}

function Front({
  slip,
  saving,
  leaving,
  arrival,
  error,
  onAct,
  onMore,
  onIgnore,
}: {
  slip: SlipView;
  saving: boolean;
  leaving: boolean;
  arrival: Arrival;
  error: string | null;
  onAct: () => void;
  onMore?: () => void;
  onIgnore: (choice: SlipChoice) => void;
}) {
  const { colors, pocket, highContrast } = useTheme();
  const { fontScale } = useWindowDimensions();
  const y = useSharedValue(arrival?.from ?? 0);
  const button = useRef<HostInstance | null>(null);
  const words = useRef<HostInstance | null>(null);
  const focus = arrival?.focus;
  useEffect(() => {
    if (!focus) return;
    y.value = withSpring(0, RISE);
    if (focus === "button") focusOn(() => button.current, true);
    else focusOn(() => words.current);
  }, [focus, y]);
  // Its own height: larger text makes a taller slip.
  const tall = useRef(size.slip + HIDDEN);
  useEffect(() => {
    if (leaving) y.value = withTiming(tall.current, LEAVE);
  }, [leaving, y]);
  const travel = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  const text = (
    <>
      <Text
        style={[
          textStyle("titleMedium"),
          styles.title,
          { color: colors.onSurface },
        ]}
      >
        {slip.title}
      </Text>
      <Text
        style={[
          textStyle("bodyMedium"),
          styles.detail,
          { color: pocket.pencil },
        ]}
      >
        {slip.detail}
      </Text>
    </>
  );
  const said = `${slip.title}, ${slip.detail}`;
  const ignore = slip.more?.choices.find((c) => c.kind === "ignore");
  return (
    <Animated.View
      onLayout={(e) => {
        tall.current = e.nativeEvent.layout.height;
      }}
      style={[
        styles.slip,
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
            onPress={onMore}
            style={styles.more}
          >
            {text}
          </RingPressable>
        ) : (
          <View ref={words} accessible accessibilityLabel={said}>
            {text}
          </View>
        )}
        {error ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("titleSmall"),
              styles.detail,
              { color: colors.onSurface },
            ]}
          >
            {error}
          </Text>
        ) : null}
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
  title,
  onPress,
}: {
  /** 1 just behind the front slip, 2 behind that. */
  depth: number;
  title: string;
  onPress: () => void;
}) {
  const { pocket, highContrast } = useTheme();
  return (
    <RingPressable
      ring={{ radius: corner.medium, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[
        styles.behind,
        {
          zIndex: -depth,
          marginHorizontal: depth * space["1half"],
          // The titles stay on the front slip's edge.
          paddingLeft: space[3] - depth * space["1half"],
          backgroundColor: depth > 1 ? pocket.slipFar : pocket.slipBehind,
        },
        highContrast && { ...styles.outlined, borderColor: pocket.pencilLine },
      ]}
    >
      <Text style={[textStyle("labelLarge"), { color: pocket.pencil }]}>
        {title}
      </Text>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  mouth: { paddingHorizontal: space[2], justifyContent: "flex-end" },
  stack: { flexDirection: "column-reverse" },
  slip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.slip + HIDDEN,
    marginBottom: -HIDDEN,
    // Round the button's 48dp target: 62 in all.
    paddingTop: 7,
    paddingBottom: HIDDEN + 7,
    paddingLeft: space[3],
    paddingRight: 10,
    borderTopLeftRadius: corner.slip,
    borderTopRightRadius: corner.slip,
  },
  // The button goes under the words.
  tall: { flexDirection: "column", alignItems: "stretch", gap: space[1] },
  outlined: { borderWidth: size.fieldBorder },
  words: { flexGrow: 1, flexShrink: 1 },
  more: { minHeight: 46, justifyContent: "center" },
  title: { lineHeight: 21 },
  detail: { lineHeight: 19 },
  behind: {
    minHeight: size.slipBehind + space[10],
    marginBottom: -space[10],
    paddingTop: 5,
    paddingBottom: space[10] + 5,
    paddingRight: space[3],
    borderTopLeftRadius: corner.medium,
    borderTopRightRadius: corner.medium,
  },
});
