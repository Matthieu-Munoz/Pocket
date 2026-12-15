// A laid out size read during the commit (a layout effect), before the frame
// shows: React Native's `getBoundingClientRect` is synchronous. Zeros where
// it can't be read; `onLayout` then says it, a frame or more later.
export type Box = { width: number; height: number };

export function boxNow(
  node: { getBoundingClientRect?: () => Box } | null,
): Box {
  return node?.getBoundingClientRect?.() ?? { width: 0, height: 0 };
}
