// The snackbar host's rules (system-components § Snackbars, Decisions R2):
// one snackbar at a time, a new one replaces the current one (a replaced
// undo's action stands: nothing calls it), 8 s with an action and 4 s
// without, the system's _Time to take action_ honoured, and an action kept
// on screen while TalkBack is on. Pure, so the host stays thin.

export type SnackbarAction = { label: string; onPress: () => void };
export type SnackbarRequest = { message: string; action?: SnackbarAction };

export type ShownSnackbar = SnackbarRequest & { id: number };

export type SnackbarState = {
  /** Bumped on every show and dismiss: the native host is remounted with it. */
  seq: number;
  current: ShownSnackbar | null;
  /** The key of the native host: a new one drops whatever it shows. */
  hostKey: string;
};

export const INITIAL_SNACKBAR: SnackbarState = {
  seq: 0,
  current: null,
  hostKey: "0",
};

export type SnackbarEvent =
  | { type: "show"; request: SnackbarRequest }
  /** Without `id`, whatever shows; with it, only that snackbar (a stale timer does nothing). */
  | { type: "dismiss"; id?: number };

export function snackbarReducer(
  state: SnackbarState,
  event: SnackbarEvent,
): SnackbarState {
  if (event.type === "show") {
    const seq = state.seq + 1;
    return {
      seq,
      current: { ...event.request, id: seq },
      hostKey: String(seq),
    };
  }
  if (state.current === null) return state;
  if (event.id !== undefined && event.id !== state.current.id) return state;
  const seq = state.seq + 1;
  return { seq, current: null, hostKey: String(seq) };
}

/** With an action (_Annuler_, _Ouvrir_). */
export const UNDO_MS = 8000;
/** Without an action (Compose's `short`). */
export const SHORT_MS = 4000;
/** A screen change this soon after showing is the navigation that showed it. */
export const SCREEN_SETTLE_MS = 1000;

/**
 * How long a snackbar stays, in ms, or null to keep it until its action is
 * used or the screen changes. `recommended` is Android's
 * `getRecommendedTimeoutMillis` (_Time to take action_), never shorter than
 * what it is given.
 */
export function snackbarTimeout(i: {
  hasAction: boolean;
  screenReader: boolean;
  recommended: (ms: number) => number;
}): number | null {
  if (i.hasAction && i.screenReader) return null;
  return i.recommended(i.hasAction ? UNDO_MS : SHORT_MS);
}

/** Under TalkBack a snackbar leaves when the screen changes (it has no timer then). */
export function dismissOnScreenChange(i: {
  screenReader: boolean;
  shownForMs: number;
}): boolean {
  return i.screenReader && i.shownForMs > SCREEN_SETTLE_MS;
}

/** Distance from the screen's bottom edge: above the navigation bar on the tabs. */
export function snackbarBottom(i: {
  inTabs: boolean;
  insetBottom: number;
  navigationBar: number;
}): number {
  return i.insetBottom + (i.inTabs ? i.navigationBar : 0);
}

/** What `useSnackbar().height` says: the shown snackbar plus its margin, 0 when none. */
export function snackbarHeight(i: {
  shown: boolean;
  measured: number;
  margin: number;
}): number {
  if (!i.shown || i.measured <= 0) return 0;
  return i.measured + i.margin;
}

/** The four control points of a token's `cubic-bezier(…)` easing (the exit curve). */
export function bezierPoints(easing: string): [number, number, number, number] {
  const m = /cubic-bezier\(([^)]+)\)/.exec(easing);
  const n = (m?.[1] ?? "").split(",").map((s) => Number(s.trim()));
  if (n.length !== 4 || n.some((x) => Number.isNaN(x)))
    throw new Error(`not a cubic-bezier: ${easing}`);
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0];
}
