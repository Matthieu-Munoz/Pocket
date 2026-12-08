import { type KeyboardEvent, useState } from "react";

// Enter on a pressable object (pocket-controls § Press base, Accessibility):
// the action fires once, on release, with the pressed look while the key is
// down. Browsers fire click on Enter keydown and again on each key repeat, and
// show no :active for it; Space already behaves (pressed while down, click on
// release), so it is left alone.

export type PressKeyEvent = {
  type: "keydown" | "keyup";
  key: string;
  repeat: boolean;
};

export type PressKeyStep = {
  /** Show the pressed look (press-down). */
  pressed: boolean;
  /** Fire the action now (the key went up). */
  fire: boolean;
  /** The event is ours: prevent the browser's default. */
  handled: boolean;
};

export function pressKey(pressed: boolean, event: PressKeyEvent): PressKeyStep {
  if (event.key !== "Enter") return { pressed, fire: false, handled: false };
  if (event.type === "keydown")
    return { pressed: true, fire: false, handled: true };
  if (!pressed) return { pressed: false, fire: false, handled: false };
  return { pressed: false, fire: true, handled: true };
}

/**
 * The handlers that give a button, or a link drawn as one, the Enter
 * behaviour above; `pressed` adds `press-down` while Enter is held.
 */
export function usePressKey() {
  const [pressed, setPressed] = useState(false);
  const step = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    const next = pressKey(pressed, {
      type: event.type === "keyup" ? "keyup" : "keydown",
      key: event.key,
      repeat: event.repeat,
    });
    if (!next.handled) return;
    event.preventDefault();
    setPressed(next.pressed);
    if (next.fire) event.currentTarget.click();
  };
  return {
    pressed,
    onKeyDown: step,
    onKeyUp: step,
    onBlur: () => setPressed(false),
  };
}
