// The animated splash, Android only (rebrand spec § The animated splash). Its
// first frame is the native splash exactly: same colors, the mark at 96 dp in
// the middle of the screen, the bar closed. Once it is on screen it hides the
// native splash, then loops (timeline.ts) on the UI thread until the app is
// ready, settles to the closed mark within 200 ms, and leaves: it shrinks
// into the next screen's brand surface (target.tsx) or cross-fades out.
// Reduced motion: the closed mark, still, then the cross-fade. No haptics.
import { SPLASH_MARK } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useColorScheme, useWindowDimensions } from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { barPath, SPLASH_COLORS } from "./geometry";
import { useSplashTargets } from "./target";
import {
  CLOSED,
  frameAt,
  LOOP_MS,
  settleDuration,
  settleFrame,
} from "./timeline";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The size `expo-splash-screen` draws its image at (app.json `imageWidth`). */
const NATIVE_IMAGE_DP = 96;
const [, , MARK_SIZE] = SPLASH_MARK.markBox.split(" ").map(Number) as number[];
const [, , VIEW_SIZE] = SPLASH_MARK.viewBox.split(" ").map(Number) as number[];
const DP_PER_UNIT = NATIVE_IMAGE_DP / (MARK_SIZE as number);
const SVG_DP = (VIEW_SIZE as number) * DP_PER_UNIT;
/** The loop starts on the closed mark, where the native splash leaves it. */
const START = 950;
/**
 * The native splash fades out over 400 ms on Android (expo-splash-screen's
 * default exit animation) on top of this one: hold the closed mark until it
 * is gone, so the two pictures never differ.
 */
const HANDOVER_MS = 450;
/** How long the exit waits for the next screen's brand surface to mount. */
const TARGET_WAIT_MS = 500;
/** A stalled UI thread slows the loop rather than making it jump. */
const MAX_STEP_MS = 34;

/** A spring token as Reanimated's stiffness and damping (mass 1). */
function spring(token: { stiffness: number; dampingRatio: number }) {
  return {
    stiffness: token.stiffness,
    damping: token.dampingRatio * 2 * Math.sqrt(token.stiffness),
  };
}
const SHRINK = spring(motion.expressive.spatialDefault);
const FADE = spring(motion.standard.effectsDefault);

type Rect = { x: number; y: number; width: number; height: number };

export function AnimatedSplash({
  mode,
  ready,
  awaitTarget,
  onDone,
}: {
  mode: "animate" | "still";
  /** The app can show its first screen. */
  ready: boolean;
  /**
   * The first screen has a brand surface to shrink into (target.tsx): wait
   * for it to register. False: cross-fade at once.
   */
  awaitTarget: boolean;
  onDone: () => void;
}) {
  const dark = useColorScheme() === "dark";
  const background = dark
    ? SPLASH_COLORS.background.dark
    : SPLASH_COLORS.background.light;
  const window = useWindowDimensions();
  const targets = useSplashTargets();

  // Loop clock, then the settle clock once ready (timeline.ts).
  const t = useSharedValue(START);
  const isReady = useSharedValue(false);
  const settleFrom = useSharedValue(-1);
  const settleS = useSharedValue(0);
  const exiting = useSharedValue(false);
  const [settled, setSettled] = useState(mode === "still");
  const [handedOver, setHandedOver] = useState(false);
  const hidden = useRef(false);
  const looping = useRef(false);

  const frame = useDerivedValue(() => {
    if (mode === "still") return CLOSED;
    return settleFrom.value < 0
      ? frameAt(t.value)
      : settleFrame(settleFrom.value, settleS.value);
  });

  const clock = useFrameCallback((info) => {
    const dt = Math.min(info.timeSincePreviousFrame ?? 0, MAX_STEP_MS);
    if (settleFrom.value < 0) {
      t.value = (t.value + dt) % LOOP_MS;
      if (isReady.value) {
        settleFrom.value = t.value;
        settleS.value = 0;
      }
      return;
    }
    settleS.value += dt;
    if (settleS.value >= settleDuration(settleFrom.value) && !exiting.value) {
      exiting.value = true;
      scheduleOnRN(setSettled, true);
    }
  }, false);

  useEffect(() => {
    if (mode !== "animate" || looping.current) return;
    // Ready before the loop began: the closed mark is already showing, so
    // leave at once (startup is never held back, even for the hand-over).
    if (ready) setSettled(true);
    else if (handedOver) {
      looping.current = true;
      clock.setActive(true);
    }
  }, [ready, handedOver, mode, clock]);

  useEffect(() => {
    isReady.value = ready;
  }, [ready, isReady]);

  // Exit: shrink into the registered brand surface, or cross-fade.
  const progress = useSharedValue(0);
  const fade = useSharedValue(1);
  const [to, setTo] = useState<(Rect & { color: string }) | null>(null);
  useEffect(() => {
    if (!ready || !settled) return;
    clock.setActive(false);
    const finish = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(onDone);
    };
    const crossFade = () => {
      fade.value = withSpring(0, FADE, finish);
    };
    if (mode !== "animate" || !awaitTarget) {
      crossFade();
      return;
    }
    // The next screen may mount a frame or two after the app is ready: wait
    // for its brand surface, briefly, then fall back to the cross-fade.
    const started = Date.now();
    let frame = 0;
    const attempt = () => {
      const target = targets?.current();
      const node = target?.ref.current;
      if (!target || !node) {
        if (Date.now() - started < TARGET_WAIT_MS)
          frame = requestAnimationFrame(attempt);
        else crossFade();
        return;
      }
      node.measureInWindow((x, y, width, height) => {
        if (!width || !height) return crossFade();
        setTo({ x, y, width, height, color: target.color });
        progress.value = withSpring(1, SHRINK, finish);
      });
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [
    ready,
    settled,
    mode,
    awaitTarget,
    targets,
    clock,
    fade,
    progress,
    onDone,
  ]);

  const surface = useAnimatedStyle(() => {
    const p = progress.value;
    const end = to ?? {
      x: 0,
      y: 0,
      width: window.width,
      height: window.height,
    };
    return {
      left: interpolate(p, [0, 1], [0, end.x]),
      top: interpolate(p, [0, 1], [0, end.y]),
      width: interpolate(p, [0, 1], [window.width, end.width]),
      height: interpolate(p, [0, 1], [window.height, end.height]),
      backgroundColor: to
        ? interpolateColor(p, [0, 1], [background, to.color])
        : background,
      // The surface underneath takes over at the end (its own shape).
      opacity: fade.value * interpolate(p, [0.85, 1], [1, 0], "clamp"),
    };
  });
  const mark = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35], [1, 0], "clamp"),
    transform: [{ translateY: frame.value.dip * DP_PER_UNIT }],
  }));
  const coin = useAnimatedProps(() => {
    const c = frame.value.coin;
    return { cy: c ? c.cy : SPLASH_MARK.coinFromY, opacity: c ? c.opacity : 0 };
  });
  const bar = useAnimatedProps(() => ({
    d: barPath(frame.value.bar.from, frame.value.bar.to) || "M0 0",
  }));

  return (
    <Animated.View
      style={[styles.surface, surface]}
      pointerEvents={ready && settled ? "none" : "auto"}
      accessible
      accessibilityLabel="Pocket"
      accessibilityState={{ busy: !ready }}
      onLayout={() => {
        if (hidden.current) return;
        hidden.current = true;
        // Once this frame is on screen, the native splash can go.
        requestAnimationFrame(() => {
          SplashScreen.hide();
          setTimeout(() => setHandedOver(true), HANDOVER_MS);
        });
      }}
    >
      <StatusBar style="light" />
      <Animated.View style={[styles.mark, mark]}>
        <Svg width={SVG_DP} height={SVG_DP} viewBox={SPLASH_MARK.viewBox}>
          <AnimatedCircle
            cx={SPLASH_MARK.coinX}
            r={SPLASH_MARK.coinR}
            fill={SPLASH_COLORS.highlight}
            animatedProps={coin}
          />
          <Path d={SPLASH_MARK.body} fill={SPLASH_COLORS.pocket} />
          <AnimatedPath fill={SPLASH_COLORS.highlight} animatedProps={bar} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  surface: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  mark: { width: SVG_DP, height: SVG_DP },
});
