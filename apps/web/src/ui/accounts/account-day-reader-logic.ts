import {
  beginReading,
  type ComptesView,
  endReading,
  moveReading,
  pathScale,
  type ReadingGesture,
  readingAt,
  stepReading,
} from "@pocket/shared";
import { stepsOf } from "@/ui/objects/account-path";

export type DayLine = NonNullable<ComptesView["line"]>;

/** Home's steps, split at the real point today. When the account opens
 * on its own last day both readings belong to a single calendar position. */
export function dayDrawing(line: DayLine) {
  const { todayIndex, points: days } = line;
  const short = todayIndex === 0;
  const width = 358;
  const height = short ? 64 : 116;
  const inset = short ? 65 : 0;
  const scale = pathScale(days, {
    width: width - inset,
    height,
    top: short ? 34 : 10,
    bottom: 4,
    includeZero: true,
    sameDay: "align",
  });
  const singleDay = days[0]?.day === days.at(-1)?.day;
  const points = scale.points.map(({ x, y }) => ({
    x: singleDay ? width / 2 : x + inset,
    y,
  }));
  const plan = points.slice(todayIndex);
  const end = points.at(-1);
  const endpoint = plan.filter((p) => p.x >= width * 0.68);
  const highest = Math.min(
    ...(endpoint.length ? endpoint : plan).map((p) => p.y),
  );
  // Reserve a little room beside a high ending balance instead of
  // drawing its label across the line.
  const above = highest >= 26;
  const labelY = above
    ? highest - 26
    : Math.min(height - 22, (end?.y ?? 0) + 6);
  return {
    width,
    height,
    short,
    points,
    zero: scale.zero,
    labelY,
    ink: short ? "" : stepsOf(points.slice(0, todayIndex + 1)),
    planned: stepsOf(plan),
  };
}
type Drawing = ReturnType<typeof dayDrawing>;

export function dayKey(line: DayLine, index: number | null, key: string) {
  const from = index ?? line.todayIndex;
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      return stepReading(line.points, from, "next");
    case "ArrowDown":
    case "ArrowLeft":
      return stepReading(line.points, from, "previous");
    case "PageUp":
      return stepReading(line.points, from, "weekForward");
    case "PageDown":
      return stepReading(line.points, from, "weekBack");
    case "Home":
      return stepReading(line.points, from, "home");
    case "End":
      return stepReading(line.points, from, "end");
    case "Escape":
      return null;
    default:
      return undefined;
  }
}

export type DayInput = { index: number | null; gesture: ReadingGesture | null };
export const resetDay: DayInput = { index: null, gesture: null };
export type DayPointer =
  | "start"
  | "move"
  | "end"
  | "hover"
  | "leave"
  | "cancel";

/** Project the steps to CSS pixels so the six-pixel scroll decision
 * is independent of the SVG's size and the user's zoom. */
export function dayPointer(
  state: DayInput,
  drawing: Drawing,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  type: DayPointer,
  clientX: number,
  clientY: number,
): DayInput {
  if (type === "cancel" || type === "leave") return resetDay;
  const x = clientX - rect.left,
    y = clientY - rect.top;
  if (type === "start")
    return { index: state.index, gesture: beginReading(x, y, state.index) };
  const points = drawing.points.map((p) => ({
    x: (p.x * rect.width) / drawing.width,
    y: (p.y * rect.height) / drawing.height,
  }));
  if (type === "hover")
    return { index: readingAt(points, x, y), gesture: null };
  if (!state.gesture) return state;
  if (type === "end")
    return { index: endReading(state.gesture, points, x, y), gesture: null };
  const gesture = moveReading(state.gesture, points, x, y);
  return { index: gesture.index, gesture };
}
