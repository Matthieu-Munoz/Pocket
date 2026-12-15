// A plain pressable (a row, a figure: no press-down, no ripple) with Pocket's
// keyboard focus ring (FocusRing.tsx, 10-accessibility § Keyboard).
import type { ReactNode } from "react";
import type { PressableProps } from "react-native";
import { FocusRing, useKeyboardFocus } from "./FocusRing";
import { Pressable } from "./Pressable";

export type RingPressableProps = Omit<
  PressableProps,
  "children" | "onFocus" | "onBlur" | "android_ripple"
> & {
  /** The ring: its corners, its colour (`primary`), inside for a row that goes edge to edge. */
  ring: { radius: number; color?: string; inside?: boolean };
  children?: ReactNode;
};

export function RingPressable({
  ring,
  children,
  ...props
}: RingPressableProps) {
  const { focused, focusProps } = useKeyboardFocus();
  return (
    <Pressable {...props} {...focusProps}>
      {children}
      {focused ? <FocusRing {...ring} /> : null}
    </Pressable>
  );
}
