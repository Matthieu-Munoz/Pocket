// A plain pressable (a row, a figure, a switch: no press-down) with Pocket's
// keyboard focus ring (FocusRing.tsx, 10-accessibility § Keyboard) and, with
// no ripple of its own, the state layer while it is pressed (06-motion
// § Touch reactions). Android's grey rectangle is kept off by a transparent
// ripple.
//
//   <RingPressable ring={{ radius: corner.small }} onPress={open}>…
//   layer={{ color: ink.content }}   on a coloured surface
//   layer={false}                    it draws its own pressed look
import { type ReactNode, type Ref, useState } from "react";
import type { HostInstance, PressableProps } from "react-native";
import { useTheme } from "../theme";
import { FocusRing, useKeyboardFocus } from "./FocusRing";
import { Pressable } from "./Pressable";
import { StateLayer } from "./StateLayer";

export type RingPressableProps = Omit<
  PressableProps,
  "children" | "onFocus" | "onBlur"
> & {
  ref?: Ref<HostInstance>;
  /** The ring: its corners, its colour (`primary`), inside for a row that goes edge to edge. */
  ring: { radius: number; color?: string; inside?: boolean };
  /**
   * The pressed state: the ring's colour (`onSurface` with none) at the
   * ring's corners, unless told otherwise. None with `android_ripple`, which
   * is the pressed state then, or without an `onPress`.
   */
  layer?: false | { color?: string; radius?: number };
  children?: ReactNode;
};

export function RingPressable({
  ring,
  layer,
  children,
  ...props
}: RingPressableProps) {
  const { colors } = useTheme();
  const { focused, focusProps } = useKeyboardFocus();
  const [pressed, setPressed] = useState(false);
  const shows =
    layer !== false &&
    props.android_ripple === undefined &&
    props.onPress !== undefined;
  const own = layer || undefined;
  return (
    <Pressable
      {...focusProps}
      {...props}
      android_ripple={props.android_ripple ?? focusProps.android_ripple}
      {...(shows && {
        onPressIn: (e) => {
          setPressed(true);
          props.onPressIn?.(e);
        },
        onPressOut: (e) => {
          setPressed(false);
          props.onPressOut?.(e);
        },
      })}
    >
      {children}
      {shows ? (
        <StateLayer
          color={own?.color ?? ring.color ?? colors.onSurface}
          pressed={pressed && !props.disabled}
          radius={own?.radius ?? ring.radius}
        />
      ) : null}
      {focused ? <FocusRing {...ring} /> : null}
    </Pressable>
  );
}
