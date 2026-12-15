// The fixed bottom panels (Add's keypad, a form's save bar): the focused
// screen's panel says how tall it is, and the snackbar sits above it instead
// of over its controls (system-components § Snackbars, ledger G-7). A module
// of its own: the panels don't need the host, only this store.
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { type SessionStore, sessionStore } from "../../session-store";

export type SnackbarPanel = {
  /** As laid out, the bottom inset it pads included. */
  height: number;
  /** It rides on the keyboard; false: the keyboard covers it. */
  rides: boolean;
  /** Riding, the part of it that goes behind the keyboard (its inset). */
  behind: number;
};

export type SnackbarPanels = Pick<
  SessionStore<SnackbarPanel | null>,
  "get" | "subscribe"
> & {
  /** Shows `panel` as the bottom panel; returns its removal. */
  add: (panel: SnackbarPanel) => () => void;
};

/** The panels on screen, the last one added first. */
export function createPanels(): SnackbarPanels {
  const top = sessionStore<SnackbarPanel | null>(null);
  let all: SnackbarPanel[] = [];
  const changed = () => top.set(all.at(-1) ?? null);
  return {
    get: top.get,
    subscribe: top.subscribe,
    add: (panel) => {
      all = [...all, panel];
      changed();
      return () => {
        all = all.filter((p) => p !== panel);
        changed();
      };
    },
  };
}

export const snackbarPanels = createPanels();

/**
 * Registers a screen's fixed bottom panel while the screen is focused. Give
 * what it returns to the panel's `onLayout`.
 */
export function useSnackbarPanel({
  rides = true,
  behind = 0,
}: {
  rides?: boolean;
  behind?: number;
} = {}): (
  e: LayoutChangeEvent | { nativeEvent: { layout: { height: number } } },
) => void {
  const focused = useIsFocused();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!focused || height <= 0) return;
    return snackbarPanels.add({ height, rides, behind });
  }, [focused, height, rides, behind]);
  return useCallback((e) => setHeight(e.nativeEvent.layout.height), []);
}
