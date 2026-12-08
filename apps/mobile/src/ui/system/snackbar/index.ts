// STUB (mobile-activity lane): the snackbar host is built by the mobile-add
// lane in this folder; the orchestrator keeps mobile-add's version at merge.
// This file only fixes the interface Activity codes against:
// `useSnackbar()` gives `show`, `dismiss` and `height` (0 when none showing,
// used to lift the Add button above the snackbar). Nothing shows here.
import type { ReactNode } from "react";

export type SnackbarAction = { label: string; onPress: () => void };
export type SnackbarSpec = { message: string; action?: SnackbarAction };

export type SnackbarApi = {
  show(s: SnackbarSpec): void;
  dismiss(): void;
  height: number;
};

const STUB: SnackbarApi = { show: () => {}, dismiss: () => {}, height: 0 };

/** Stub: no-ops, height 0. */
export function useSnackbar(): SnackbarApi {
  return STUB;
}

/** Stub: renders nothing. */
export function SnackbarHost(_props: { children?: ReactNode }): null {
  return null;
}
