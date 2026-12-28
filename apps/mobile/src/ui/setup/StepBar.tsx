// The bar over a step (onboarding design § Setup), as the tour has it: the
// step before, how far setup is, and _Terminer plus tard_. The restart opens
// the last step alone: only the way back. The segments are for the eye, the
// step's title says _Étape 2 sur 4_. The bar stays while the steps change
// under it, so each segment goes to its new colour from its own.
import { SETUP_FLOW } from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { useLayoutEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";
import { SETUP_COPY as C } from "./copy";
import type { SetupPhaseStep } from "./steps";

// Only colour changes, so Remove animations keeps it.
const COLOR = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

export function StepBar({
  step,
  restart = false,
  onBack,
  onClose,
}: {
  /** Null while the store opens: only the way out. */
  step: SetupPhaseStep | null;
  restart?: boolean;
  /** None on the first step; its place stays. */
  onBack?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.bar}>
      {onBack ? (
        <IconButton
          icon="arrow_back"
          label={restart ? C.back : C.previous}
          onPress={onBack}
          color={colors.onSurface}
        />
      ) : (
        <View style={styles.place} />
      )}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.track}
      >
        {step === null || restart
          ? null
          : SETUP_FLOW.map((s, i) => (
              <Segment key={s} at={i - SETUP_FLOW.indexOf(step)} />
            ))}
      </View>
      {restart ? null : (
        <IconButton
          icon="close"
          label={C.later}
          onPress={onClose}
          color={colors.onSurface}
        />
      )}
    </View>
  );
}

/** `at`: behind the step (< 0), the step (0) or ahead of it. */
function Segment({ at }: { at: number }) {
  const { pocket, group, dark } = useTheme();
  const now = at === 0;
  const fill = at < 0 ? pocket.ink : now ? pocket.heroSwipe : pocket.divider;
  const tint = useSharedValue(fill);
  const ring = useSharedValue(now ? 1 : 0);
  useLayoutEffect(() => {
    tint.value = withSpring(fill, COLOR);
    ring.value = withSpring(now ? 1 : 0, COLOR);
  }, [fill, now, tint, ring]);
  const paint = useAnimatedStyle(() => ({ backgroundColor: tint.value }));
  const edge = useAnimatedStyle(() => ({ opacity: ring.value }));
  return (
    <Animated.View style={[styles.segment, paint]}>
      {/* On white paper the highlighter needs its edge. */}
      {dark ? null : (
        <Animated.View
          style={[styles.ring, { borderColor: group("mimosa").edge }, edge]}
        />
      )}
    </Animated.View>
  );
}

const RADIUS = size.progressBar / 2;

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: size.topAppBarCompact,
    paddingStart: space[1],
    paddingEnd: space[2],
    gap: space[1],
  },
  place: { width: size.touchTarget },
  track: { flex: 1, flexDirection: "row", gap: size.barSlant },
  segment: { flex: 1, height: size.progressBar, borderRadius: RADIUS },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS,
    borderWidth: size.hairline,
  },
});
