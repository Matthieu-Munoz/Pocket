// A plain pressable (a row, a figure, a switch: no press-down) with Pocket's
// keyboard focus ring (FocusRing.tsx, 10-accessibility § Keyboard). With no
// ripple of its own it takes a transparent one, which keeps Android's grey
// rectangle off.
import type { ReactNode, Ref } from "react";
import type { HostInstance, PressableProps } from "react-native";
import { FocusRing, useKeyboardFocus } from "./FocusRing";
import { Pressable } from "./Pressable";

export type RingPressableProps = Omit<
  PressableProps,
  "children" | "onFocus" | "onBlur"
> & {
  ref?: Ref<HostInstance>;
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
    <Pressable
      {...focusProps}
      {...props}
      android_ripple={props.android_ripple ?? focusProps.android_ripple}
    >
      {children}
      {focused ? <FocusRing {...ring} /> : null}
    </Pressable>
  );
}
