"use client";

import { useState } from "react";

/**
 * A key that changes each time `open` turns true: a form dialog keyed by it
 * starts with fresh fields at every opening, while the `<dialog>` it renders
 * stays mounted through its closing (its footer needs the form's state, so
 * the state lives with the dialog, not inside it).
 */
export function useOpenKey(open: boolean): number {
  const [state, setState] = useState({ open, count: 0 });
  if (open !== state.open) {
    setState({ open, count: open ? state.count + 1 : state.count });
  }
  return state.count;
}
