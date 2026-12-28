// Setup progress (pocket-components § Setup progress), now turning sync off's
// alone (setup's own is in StepBar): _Étape 1 sur 3_ in labelMedium above
// equal 6dp segments, `space.1` apart: done in ink,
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
  ...outline
}: {
  backgroundColor: string;
} & Pick<ViewStyle, "borderStyle" | "borderWidth" | "borderColor">) {
  const tint = useSharedValue(backgroundColor);
  useLayoutEffect(() => {
    tint.value = withSpring(backgroundColor, COLOR);
  }, [backgroundColor, tint]);
  const paint = useAnimatedStyle(() => ({ backgroundColor: tint.value }));
  return <Animated.View style={[styles.segment, outline, paint]} />;
}

export function SetupProgress({
  label,
  current,
  total,
  skipped,
  spoken = false,
}: {
  label: string;
  /** 1-based. */
  current: number;
  total: number;
  /** 1-based steps passed with _Passer_. */
  skipped: readonly number[];
  /** One stop saying `label`, where no title carries the step (turning sync off). */
  spoken?: boolean;
}) {
  const { colors, pocket } = useTheme();
  const fill = (n: number) =>
    n === current
      ? pocket.highlight
      : n < current && !skipped.includes(n)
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
              backgroundColor={fill(n)}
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
