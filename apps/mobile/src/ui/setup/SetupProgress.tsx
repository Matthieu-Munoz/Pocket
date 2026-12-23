// Setup progress (pocket-components § Setup progress): _Étape 3 sur 6_ in
// labelMedium above six equal 6dp segments, `space.1` apart: done in ink,
// the current one on the highlighter (the screen's one highlight), skipped
// ones dashed in pencil, the rest `surfaceContainerHigh`. Not a focus stop:
// the step title's label carries the progress, except with `spoken`.
import { corner, motion, size, space } from "@pocket/tokens";
import { useLayoutEffect } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";

/** 6dp (pocket-components § Setup progress, Segments). */
const SEGMENT_HEIGHT = space[1] + space.half;

// Only color changes, including under Remove animations. The well, its
// dashed skipped state and the spoken step change with the screen.
const COLOR = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

function Segment({
  backgroundColor,
  was = backgroundColor,
  ...outline
}: {
  backgroundColor: string;
  /** Its color on the step before, read once. */
  was?: string;
} & Pick<ViewStyle, "borderStyle" | "borderWidth" | "borderColor">) {
  const tint = useSharedValue(was);
  useLayoutEffect(() => {
    tint.value = withSpring(backgroundColor, COLOR);
  }, [backgroundColor, tint]);
  const paint = useAnimatedStyle(() => ({ backgroundColor: tint.value }));
  return <Animated.View style={[styles.segment, outline, paint]} />;
}

/** Where a step stands in the progress, its number and the skipped ones. */
export type ProgressMark = {
  current: number;
  skipped: readonly number[];
};

export function SetupProgress({
  label,
  current,
  total,
  skipped,
  from = null,
  spoken = false,
}: {
  label: string;
  /** 1-based. */
  current: number;
  total: number;
  /** 1-based steps passed with _Passer_. */
  skipped: readonly number[];
  /** The step this one takes the place of: the highlighter comes from there. */
  from?: ProgressMark | null;
  /** One stop saying `label`, where no title carries the step (turning sync off). */
  spoken?: boolean;
}) {
  const { colors, pocket } = useTheme();
  const fill = (n: number, at: ProgressMark) =>
    n === at.current
      ? pocket.highlight
      : n < at.current && !at.skipped.includes(n)
        ? pocket.ink
        : colors.surfaceContainerHigh;
  return (
    <View
      style={styles.root}
      {...(spoken
        ? { accessible: true, accessibilityLabel: label }
        : {
            accessibilityElementsHidden: true,
            importantForAccessibility: "no-hide-descendants" as const,
          })}
    >
      <Text
        style={[textStyle("labelMedium"), { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.bar}>
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          const dashed = n !== current && skipped.includes(n);
          return (
            <Segment
              key={n}
              backgroundColor={fill(n, { current, skipped })}
              was={from ? fill(n, from) : undefined}
              {...(dashed
                ? {
                    borderColor: pocket.pencilLine,
                    borderWidth: size.fieldBorder,
                    borderStyle: "dashed" as const,
                  }
                : null)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  bar: { flexDirection: "row", gap: space[1] },
  segment: { flex: 1, height: SEGMENT_HEIGHT, borderRadius: corner.full },
});
