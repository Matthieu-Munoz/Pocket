// The animated splash, Android only (rebrand spec § The animated splash). Its
// first frame is the native splash exactly: same colors, the open pocket at
// 96 dp in the middle of the screen, no bar. The native splash has already
// gone by then: the app window's background is the same picture
// (plugins/splash-handoff.js), so nothing changes when this one draws over it.
// It plays the first drop (timeline.ts) on the UI thread, then keeps looping
// while the app isn't ready, settles to the closed mark within 200 ms, and
// leaves: it shrinks into the next screen's brand surface (target.tsx) or
// cross-fades out. Reduced motion: the open pocket, still, then the
// cross-fade. No haptics. The exit's geometry and springs: exit.ts.
import { SPLASH_MARK } from "@pocket/shared";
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
import { exitFrame, FADE, SHRINK } from "./exit";
import { barPath, SPLASH_COLORS } from "./geometry";
import { useSplashTargets } from "./target";
import {
  frameAt,
  LOOP_MS,
  mayLeave,
  OPEN,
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
/** How long the exit waits for the next screen's brand surface to mount. */
const TARGET_WAIT_MS = 500;
/** A stalled UI thread slows the loop rather than making it jump. */
const MAX_STEP_MS = 34;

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

  // Loop clock, then the settle clock once ready (timeline.ts). The loop
  // starts on the open pocket, the native splash's picture.
  const t = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const started = useRef(false);
  const isReady = useSharedValue(false);
  const settleFrom = useSharedValue(-1);
  const settleS = useSharedValue(0);
  const exiting = useSharedValue(false);
  const [settled, setSettled] = useState(mode === "still");

  const frame = useDerivedValue(() => {
    if (mode === "still") return OPEN;
    return settleFrom.value < 0
      ? frameAt(t.value)
      : settleFrame(settleFrom.value, settleS.value);
  });

  const clock = useFrameCallback((info) => {
    const dt = Math.min(info.timeSincePreviousFrame ?? 0, MAX_STEP_MS);
    if (settleFrom.value < 0) {
      t.value = (t.value + dt) % LOOP_MS;
      elapsed.value += dt;
      // The first drop always plays; after it, leave as soon as ready.
      if (isReady.value && mayLeave(elapsed.value)) {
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
    isReady.value = ready;
  }, [ready, isReady]);

  // Exit: shrink into the registered brand surface, or cross-fade.
  const progress = useSharedValue(0);
  const fade = useSharedValue(1);
  const [to, setTo] = useState<(Rect & { color: string }) | null>(null);
  // The parent passes a new onDone on each render: the exit must not start
  // again because of it (round 2 item 11).
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!ready || !settled) return;
    clock.setActive(false);
    const leave = () => done.current();
    const finish = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(leave);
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
  }, [ready, settled, mode, awaitTarget, targets, clock, fade, progress]);

  // The window-sized surface flies by transform, no layout pass per frame.
  const surface = useAnimatedStyle(() => {
    const p = progress.value;
    const f = to
      ? exitFrame(p, window, to)
      : { translateX: 0, translateY: 0, scaleX: 1, scaleY: 1, opacity: 1 };
    return {
      width: window.width,
      height: window.height,
      transform: [
        { translateX: f.translateX },
        { translateY: f.translateY },
        { scaleX: f.scaleX },
        { scaleY: f.scaleY },
      ],
      backgroundColor: to
        ? interpolateColor(p, [0, 1], [background, to.color])
        : background,
      // The surface underneath takes over at the end (its own shape).
      opacity: fade.value * f.opacity,
    };
  });
  const mark = useAnimatedStyle(() => {
    // The mark keeps its size while the surface around it shrinks.
    const f = to ? exitFrame(progress.value, window, to) : null;
    return {
      opacity: interpolate(progress.value, [0, 0.35], [1, 0], "clamp"),
      transform: [
        { translateY: frame.value.dip * DP_PER_UNIT },
        { scaleX: f && f.scaleX > 0 ? 1 / f.scaleX : 1 },
        { scaleY: f && f.scaleY > 0 ? 1 / f.scaleY : 1 },
      ],
    };
  });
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
        // On screen: the drop starts (once: the surface moves again on exit).
        if (mode !== "animate" || started.current) return;
        started.current = true;
        clock.setActive(true);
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
    left: 0,
    top: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  mark: { width: SVG_DP, height: SVG_DP },
});
