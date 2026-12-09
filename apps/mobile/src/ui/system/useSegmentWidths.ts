// What segmented buttons measure to fit (`segment-fit.ts`): the row's width
// and each label's one-line width, on hidden copies. Measured again when
// `key` (the labels, the window, the font scale) changes; until then both
// are unknown.
import { useState } from "react";
import type { LayoutChangeEvent } from "react-native";

type Measure = { key: string; row: number; labels: (number | undefined)[] };

export type SegmentWidths = {
  row: number;
  labels: (number | undefined)[];
  onRow: (e: LayoutChangeEvent) => void;
  onLabel: (i: number) => (e: LayoutChangeEvent) => void;
};

export function useSegmentWidths(key: string): SegmentWidths {
  const [measure, setMeasure] = useState<Measure>({
    key,
    row: 0,
    labels: [],
  });
  const measured = measure.key === key ? measure : { key, row: 0, labels: [] };
  const update = (change: (m: Measure) => Measure) =>
    setMeasure((m) => change(m.key === key ? m : { key, row: 0, labels: [] }));
  return {
    row: measured.row,
    labels: measured.labels,
    onRow: (e) => {
      const row = e.nativeEvent.layout.width;
      update((m) => (m.row === row ? m : { ...m, row }));
    },
    onLabel: (i) => (e) => {
      const w = e.nativeEvent.layout.width;
      update((m) => {
        if (m.labels[i] === w) return m;
        const labels = [...m.labels];
        labels[i] = w;
        return { ...m, labels };
      });
    },
  };
}
