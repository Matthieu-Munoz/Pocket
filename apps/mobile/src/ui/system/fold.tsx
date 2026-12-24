// The engine under `Reveal`, `Unfold` and `RowMotion`: content that opens its
// height in the flow and fades in, and closes the way it came. Screens use
// those three, not this file.
//
// - In the flow (`flow`) the content has its own height and nothing drives
//   it: drawn open, come in with a fade, or reduced motion.
// - Folding (`fold`), the frame's height is animated over the content, which
//   is laid out at its full height behind it. Once it has opened, the frame
//   no longer clips: focus rings and bleeds show whole.
// - Taken away by a sync (`over`), it fades where it stood, out of the flow,
//   as what takes its place comes.
//
// `across`: beside others in a strip, it is the width that opens and closes.
// Once open it has its content's own width again: a day's strip follows the
// tickets that open and close in it without waiting for JS to measure them.
//
// Asked back on its way out, it turns round from where it is. The end of an
// exit is a JS timer: an animation's callback has been seen not to reach JS
// (activity/SwipeRow).
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { useLastShown } from "./last-shown";
import { useReducedMotion } from "./useReducedMotion";

const HEIGHT = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const HEIGHT_MS = motion.webStandard.spatialDefault.duration;
const QUIET = fadeFor(motion.expressive.effectsDefault);
const QUIET_MS = motion.web.effectsDefault.duration;

/** What differs between the three. */
export type FoldHow = {
  /** The opacity's way in, once the height starts to open. */
  fadeIn: () => number;
  /** The height's way in, and how long it takes; by default the spring. */
  open?: { to: (height: number) => number; ms: number };
  /** The way out: the opacity, the height, and how long until it is gone. */
  fadeOut: () => number;
  close: () => number;
  outMs: number;
  /** Reduced motion keeps the fade; else it is there, or gone, at once. */
  fadesWhenReduced: boolean;
  /** Content that changes height while open: on the spring, or at once. */
  relayoutSprings: boolean;
  /** Taken away by a sync, it keeps its room while it fades: what moves up
   *  would cover it (the pocket over its slip). */
  holdsRoom?: boolean;
};

const OPEN = {
  to: (height: number) => withSpring(height, HEIGHT),
  ms: HEIGHT_MS,
};

const FADE_IN = fadeFor(motion.standard.effectsDefault);

export const REVEAL: FoldHow = {
  fadeIn: () => withSpring(1, FADE_IN),
  fadeOut: () => withTiming(0, EXIT_FADE),
  close: () => withTiming(0, EXIT),
  outMs: EXIT.duration,
  fadesWhenReduced: true,
  relayoutSprings: false,
};

type Box = { top: number; left: number; width: number; height: number };
type Place =
  | { at: "flow" }
  /** The frame's height until its animation has one. */
  | { at: "fold"; height: number; opened?: boolean }
  | ({ at: "over" } & Box);

type Change = {
  open: boolean;
  quiet: boolean;
  reduced: boolean;
  holdsRoom?: boolean;
};

/** Where the content goes when it opens again or starts to leave. */
function placeAfter(place: Place, c: Change, height: number, box: Box): Place {
  if (c.open) return place.at === "over" ? { at: "flow" } : place;
  if (c.quiet) return c.holdsRoom ? place : { at: "over", ...box };
  if (c.reduced || place.at === "over") return place;
  return { at: "fold", height };
}

export type FoldViewProps = {
  open: boolean;
  /** How it first shows: at rest, opening its height, or fading in place. */
  entrance: "still" | "opens" | "fades";
  how: FoldHow;
  /** The change isn't the person's: only fades, the layout settles at once. */
  quiet?: boolean;
  /** `later` holds a change until it can be seen, `never` skips to its end. */
  plays?: "now" | "later" | "never";
  /** The parent's `gap`, which opens and closes with the content. */
  gap?: number;
  /** Follows its place in the parent, for a quiet exit. */
  tracked?: boolean;
  /** Beside others, not above them: the layout of its box, which it fills. */
  cell?: StyleProp<ViewStyle>;
  /** In a strip: it opens its width. */
  across?: boolean;
  /** Once per opening, with the height it opens to; never drawn open. */
  onOpened?: (height: number) => void;
  /** Held by `later`, it has its size: played now, it starts at once. */
  onReady?: () => void;
  /** Its exit has ended: stop drawing it. */
  onGone: () => void;
  children: ReactNode;
};

export function FoldView({
  open,
  entrance,
  how,
  quiet = false,
  plays = "now",
  gap = 0,
  tracked = false,
  cell,
  across = false,
  onOpened,
  onReady,
  onGone,
  children,
}: FoldViewProps) {
  const reduced = useReducedMotion();
  const { holdsRoom, open: opens = OPEN } = how;
  const content = useLastShown(children, open);
  const [place, setPlace] = useState<Place>(() =>
    entrance === "opens" && !reduced
      ? { at: "fold", height: 0 }
      : { at: "flow" },
  );
  const [was, setWas] = useState(open);
  // At rest since it was drawn: a plain view (`StateLayer` says why).
  const [moves, setMoves] = useState(entrance !== "still");
  const tall = useRef(0);
  const box = useRef<Box>({ top: 0, left: 0, width: 0, height: 0 });
  if (was !== open) {
    setWas(open);
    setMoves(true);
    setPlace(
      placeAfter(
        place,
        { open, quiet, reduced, holdsRoom },
        tall.current,
        box.current,
      ),
    );
  }

  /** Below 0: not driven yet, the frame has the height of its place. */
  const height = useSharedValue(-1);
  const full = useSharedValue(0);
  const opacity = useSharedValue(
    entrance === "still" || (reduced && !how.fadesWhenReduced) ? 1 : 0,
  );
  const driven = useRef(false);
  /** The state last played: open when it is drawn open. */
  const played = useRef<boolean | null>(entrance === "still" ? true : null);
  /** An opening is told once; content drawn open is no opening. */
  const told = useRef(entrance === "still");
  const openedAt = useRef(0);

  const tell = () => {
    if (told.current || tall.current === 0) return;
    told.current = true;
    onOpened?.(tall.current);
  };
  const enter = () => {
    const folds = place.at === "fold";
    // Its height isn't known before it is laid out.
    if (folds && tall.current === 0) return;
    played.current = true;
    const atOnce = plays === "never" || (reduced && !how.fadesWhenReduced);
    if (folds) {
      driven.current = true;
      openedAt.current = performance.now();
      full.value = tall.current;
      height.value =
        atOnce || reduced || quiet ? tall.current : opens.to(tall.current);
    }
    opacity.value = atOnce
      ? 1
      : quiet || reduced
        ? withSpring(1, QUIET)
        : how.fadeIn();
    tell();
  };
  /** Starts the exit; how long it lasts. */
  const leave = (): number => {
    played.current = false;
    told.current = false;
    if (
      plays === "never" ||
      tall.current === 0 ||
      (reduced && !how.fadesWhenReduced)
    )
      return 0;
    if (quiet) {
      opacity.value = withSpring(0, QUIET);
      return QUIET_MS;
    }
    if (reduced) {
      opacity.value = withTiming(0, EXIT_FADE);
      return EXIT.duration;
    }
    if (!driven.current) {
      driven.current = true;
      height.value = tall.current;
      full.value = tall.current;
    }
    opacity.value = how.fadeOut();
    height.value = how.close();
    return how.outMs;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it opens or leaves, and when that can be seen
  useEffect(() => {
    if (plays === "later") {
      if (open && played.current !== true && tall.current > 0) onReady?.();
      return;
    }
    if (open) {
      if (played.current !== true) enter();
      return;
    }
    const ms = leave();
    if (ms === 0) {
      onGone();
      return;
    }
    const timer = setTimeout(onGone, ms);
    return () => clearTimeout(timer);
  }, [open, plays]);
  const folding = place.at === "fold" && !place.opened;
  useEffect(() => {
    if (!open || !folding || plays === "later") return;
    const timer = setTimeout(
      () => setPlace((p) => (p.at === "fold" ? { ...p, opened: true } : p)),
      opens.ms,
    );
    return () => clearTimeout(timer);
  }, [open, folding, plays, opens.ms]);

  const laidOut = (e: LayoutChangeEvent) => {
    const { layout } = e.nativeEvent;
    const next = across ? layout.width : layout.height;
    if (!open || next === tall.current) return;
    tall.current = next;
    if (played.current !== true) {
      if (plays === "later") onReady?.();
      else enter();
      return;
    }
    tell();
    if (place.at !== "fold") return;
    full.value = next;
    // Still opening, it goes to the new height; open, its place just follows.
    const opening = performance.now() - openedAt.current < opens.ms;
    // Under another screen it is simply that tall when it shows again.
    height.value =
      plays !== "later" && !reduced && (how.relayoutSprings || opening)
        ? opens.to(next)
        : next;
  };

  const folded = place.at === "fold";
  const free = across && place.at === "fold" && place.opened === true;
  const frame = useAnimatedStyle(() => {
    // Said, not left out: Reanimated keeps the last width it was given.
    if (free) return { opacity: opacity.value, width: "auto", marginRight: 0 };
    if (!folded || height.value < 0) return { opacity: opacity.value };
    const size = across ? { width: height.value } : { height: height.value };
    if (gap === 0) return { opacity: opacity.value, ...size };
    const share = full.value > 0 ? Math.min(1, height.value / full.value) : 0;
    const taken = -gap * (1 - share);
    return {
      opacity: opacity.value,
      ...size,
      ...(across ? { marginRight: taken } : { marginBottom: taken }),
    };
  });

  return (
    <Animated.View
      pointerEvents={open ? "auto" : "none"}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      onLayout={
        tracked
          ? (e: LayoutChangeEvent) => {
              const { x, y, width, height } = e.nativeEvent.layout;
              if (open) box.current = { top: y, left: x, width, height };
            }
          : undefined
      }
      style={[
        across ? [styles.across, styles.strip] : cell,
        place.at === "fold"
          ? [
              place.opened ? null : styles.folded,
              across
                ? {
                    width: free ? "auto" : place.height,
                    marginRight: !free && place.height === 0 ? -gap : 0,
                  }
                : {
                    height: place.height,
                    marginBottom: place.height === 0 ? -gap : 0,
                  },
            ]
          : place.at === "over"
            ? [
                styles.over,
                {
                  top: place.top,
                  left: place.left,
                  width: place.width,
                  height: place.height,
                },
              ]
            : null,
        moves ? frame : null,
      ]}
    >
      <View
        style={
          across
            ? styles.across
            : place.at === "fold"
              ? styles.behind
              : cell
                ? styles.filling
                : null
        }
        onLayout={laidOut}
      >
        {content}
      </View>
    </Animated.View>
  );
}

/**
 * Content that is there or not: mounted while it is open or leaving. One that
 * `waits` opens only once it no longer does: of two that trade places, the
 * other starts to close in the same render, and the sum of their heights goes
 * straight from one to the other.
 */
export function Fold({
  open,
  waits = false,
  ...rest
}: Omit<
  FoldViewProps,
  "entrance" | "onGone" | "quiet" | "tracked" | "plays"
> & { waits?: boolean }) {
  // Drawn open, there is nothing to open from.
  const [{ kept, still }, set] = useState({ kept: open, still: open });
  if (open && !kept) set({ kept: true, still: false });
  if (!open && !kept) return null;
  return (
    <FoldView
      {...rest}
      open={open}
      plays={waits ? "later" : "now"}
      entrance={still ? "still" : "opens"}
      onGone={() => set({ kept: false, still: false })}
    />
  );
}

const styles = StyleSheet.create({
  folded: { overflow: "hidden" },
  behind: { position: "absolute", top: 0, left: 0, right: 0 },
  filling: { flexGrow: 1 },
  // A row: its content keeps its own width however narrow the frame is, is
  // as tall as the strip, and makes the strip as tall as it needs.
  across: { flexDirection: "row" },
  // The strip's frame is never exactly 0 wide: Yoga gives whatever is in such
  // a row no width at all, so the width to open to would never be known and
  // the row would stay shut. Rounded to pixels, this is nothing.
  strip: { minWidth: 0.01 },
  over: { position: "absolute" },
});
