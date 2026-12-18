// The captions under a pocket's split bar: one row, each under its part, as
// the Plan and Clôture locks draw it (`split-captions.ts` places them). A
// hidden caption keeps its room, so the row's height holds (FZ-01).
import { space } from "@pocket/tokens";
import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import { boardStyle } from "./board-style";
import { placeCaptions, type SplitCaption } from "./split-captions";

export function SplitCaptions<K extends string>({
  captions,
  color,
  gap,
  priority,
  parts,
}: {
  captions: SplitCaption<K>[];
  color: string;
  /** The gap between the bar's parts, also a part's least width. */
  gap: number;
  /** Who stays when two captions would overlap; Plan's order by default. */
  priority?: readonly K[];
  /** How many parts the bar has, when some have no caption. */
  parts?: number;
}) {
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState<Record<string, number>>({});
  const measured =
    width > 0 && captions.every((c) => drawn[c.kind] !== undefined);
  const placed = measured
    ? placeCaptions<string>(captions, width, drawn, gap, priority, parts)
    : null;
  const lineHeight = boardStyle.caption.lineHeight;
  // One row, as tall as its tallest caption (hidden ones keep the height).
  const height =
    Math.max(0, ...captions.map((c) => c.lines.length)) * lineHeight;
  return (
    <View
      testID="split-captions"
      importantForAccessibility="no-hide-descendants"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ marginTop: space["1half"], height }}
    >
      {captions.map((c, i) => {
        const at = placed?.[i];
        return (
          <View
            key={c.kind}
            onLayout={(e: LayoutChangeEvent) => {
              // Measured whole, from the bar's start, before it is placed.
              if (placed) return;
              const w = e.nativeEvent.layout.width;
              setDrawn((d) => (d[c.kind] === w ? d : { ...d, [c.kind]: w }));
            }}
            style={[
              styles.caption,
              at === undefined
                ? { left: 0, opacity: 0 }
                : {
                    left: at.left,
                    top: 0,
                    opacity: at.hidden ? 0 : 1,
                    width: drawn[c.kind],
                  },
            ]}
          >
            {c.lines.map((line) => (
              <Text
                key={line}
                numberOfLines={1}
                style={[boardStyle.caption, { color }]}
              >
                {line}
              </Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { position: "absolute", top: 0 },
});
