// Setup progress (pocket-components § Setup progress): _Étape 3 sur 6_ in
// labelMedium above six equal 6dp segments, `space.1` apart: done in ink,
// the current one on the highlighter (the screen's one highlight), skipped
// ones dashed in pencil, the rest `surfaceContainerHigh`. Not a focus stop:
// the step title's label carries the progress, except with `spoken`.
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";

/** 6dp (pocket-components § Setup progress, Segments). */
const SEGMENT_HEIGHT = space[1] + space.half;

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
          const look =
            n === current
              ? { backgroundColor: pocket.highlight }
              : skipped.includes(n)
                ? {
                    backgroundColor: colors.surfaceContainerHigh,
                    borderColor: pocket.pencilLine,
                    borderWidth: size.fieldBorder,
                    borderStyle: "dashed" as const,
                  }
                : n < current
                  ? { backgroundColor: pocket.ink }
                  : { backgroundColor: colors.surfaceContainerHigh };
          return <View key={n} style={[styles.segment, look]} />;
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
