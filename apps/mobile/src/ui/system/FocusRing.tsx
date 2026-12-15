// The keyboard focus of a Pocket control (MK-P8, 10-accessibility
// § Keyboard): the web's ring, 2dp `primary`, 2dp outside the control,
// following its corners. A pressable takes the focus from a keyboard or a
// switch only, never from a finger, so it is the web's `:focus-visible`.
import { size, space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { View, type ViewStyle } from "react-native";
import { useTheme } from "../theme";

/**
 * For a pressable with no ripple of its own. Android draws a grey rectangle
 * over the whole target of a focused view (even after a touch, once a key is
 * pressed), except over one whose background has a focused state: a ripple
 * has one, so a transparent ripple keeps the rectangle off.
 */
export const NO_FOCUS_HIGHLIGHT = { color: "transparent" } as const;

/** The ring's outer edge, from the control's. */
const OUT = space.half + size.fieldBorderFocus;

type FocusTargets = { target: unknown; currentTarget: unknown };

/** Whether the pressable has the focus, and the props that follow it. */
export function useKeyboardFocus(): {
  focused: boolean;
  focusProps: {
    onFocus: (e?: FocusTargets) => void;
    onBlur: () => void;
    android_ripple: typeof NO_FOCUS_HIGHLIGHT;
  };
} {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    focusProps: {
      // Focus bubbles: a control inside this one draws its own ring.
      onFocus: (e) => {
        if (e?.target === e?.currentTarget) setFocused(true);
      },
      onBlur: () => setFocused(false),
      android_ripple: NO_FOCUS_HIGHLIGHT,
    },
  };
}

/** Drawn in the control's own box while it has the focus. */
export function FocusRing({
  radius,
  color,
  corners,
  inside = false,
}: {
  /** The control's corner radius. */
  radius: number;
  /** `primary`; `pocket.onBrand` on a brand surface. */
  color?: string;
  /** Corners that aren't all alike (the Add button's pocket). */
  corners?: ViewStyle;
  /** Along the control's own edge: a row as wide as the screen has no outside. */
  inside?: boolean;
}): ReactNode {
  const { colors } = useTheme();
  const out = inside ? 0 : -OUT;
  return (
    <View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: out,
          left: out,
          right: out,
          bottom: out,
          borderWidth: size.fieldBorderFocus,
          borderColor: color ?? colors.primary,
          borderRadius: radius - out,
        },
        corners,
      ]}
    />
  );
}
