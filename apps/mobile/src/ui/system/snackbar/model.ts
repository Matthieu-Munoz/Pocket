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

/**
 * Distance from the screen's bottom edge: above the screen's fixed bottom
 * panel when it has one (`panel`: its height, the inset it pads included);
 * on the tabs, above the bottom chrome (`chrome`: the dock, and the
 * accessory while it shows; 0 when a tab hides them); above the inset
 * elsewhere.
 */
export function snackbarBottom(i: {
  inTabs: boolean;
  insetBottom: number;
  chrome: number;
  panel?: number | null;
}): number {
  if (i.panel != null) return i.panel;
  return i.insetBottom + (i.inTabs ? i.chrome : 0);
}

/** Where the snackbar is, and on which screen (`snackbarPlace`). */
export type SnackbarPlace = {
  key: string;
  bottom: number;
  /** The screen is still coming in: the snackbar takes no tap. */
  moving: boolean;
  /** How many transitions had ended when the screen changed. */
  since: number;
  /** The panel up when the screen changed: the old screen's, not yet gone. */
  left: object | null;
  /** The highest each screen's panel has put it as it came in, by its name. */
  panels: Readonly<Record<string, number>>;
};

/**
 * Where the snackbar goes as the screens change (ledger G-34). `target` is
 * `snackbarBottom`'s answer for the route, which changes before the screen
 * does: off the tabs it would drop the snackbar onto the dock still drawn,
 * _Annuler_ on the Add button. So it keeps its place until the new screen's
 * panel says its height, or the screen has come in (`ended`: the last one
 * that did, transition.ts), and takes no tap until then. A panel it knows
 * from the last time (Add's keypad) it goes above at once: its old place is
 * over 7, 8 and 9, and a digit typed right away was lost. The old screen's
 * panel goes a little after the route does: until then it isn't the new
 * screen's. Back on the tabs it goes above the dock at once. The same object
 * when nothing changed.
 */
export function snackbarPlace(
  was: SnackbarPlace | null,
  i: {
    /** The screen: its route and its path. */
    key: string;
    /** Its name in the root stack, as `ended` says it. */
    name: string;
    inTabs: boolean;
    target: number;
    /** The panel `target` is above, the same object while it stays. */
    panel: object | null;
    ended: { name: string; count: number };
  },
): SnackbarPlace {
  const changed = was !== null && was.key !== i.key;
  const since = was === null || changed ? i.ended.count : was.since;
  const isIn = i.ended.count > since && i.ended.name === i.name;
  const moving = was !== null && !i.inTabs && !isIn && (changed || was.moving);
  const left = changed ? i.panel : (was?.left ?? null);
  const own = i.panel !== null && i.panel !== left;
  const known = was?.panels ?? {};
  const panels =
    moving && own && i.target > (known[i.name] ?? 0)
      ? { ...known, [i.name]: i.target }
      : known;
  const bottom =
    moving && !own ? Math.max(was.bottom, known[i.name] ?? 0) : i.target;
  if (
    was !== null &&
    !changed &&
    was.bottom === bottom &&
    was.moving === moving &&
    panels === known
  )
    return was;
  return { key: i.key, bottom, moving, since, left, panels };
}

/**
 * How far the keyboard moves the snackbar up from `bottom`. A panel that
 * rides on the keyboard takes the snackbar with it, its own inset (`behind`)
 * going behind the keyboard (`BottomBar`); anything else is covered, and the
 * snackbar goes above the keyboard once it passes `bottom`. Runs on the UI
 * thread, every frame the keyboard moves.
 */
export function snackbarLift(i: {
  bottom: number;
  /** The keyboard's height now, and how open it is (0 to 1). */
  keyboard: number;
  progress: number;
  rides: boolean;
  behind: number;
}): number {
  "worklet";
  return i.rides
    ? Math.max(0, i.keyboard - i.progress * i.behind)
    : Math.max(0, i.keyboard - i.bottom);
}

/** What `useSnackbarHeight()` says: the shown snackbar plus its margin, 0 when none. */
export function snackbarHeight(i: {
  shown: boolean;
  measured: number;
  margin: number;
}): number {
  if (!i.shown || i.measured <= 0) return 0;
  return i.measured + i.margin;
}

/** Tries to reach a freshly mounted native host, and the wait between them. */
export const SHOW_TRIES = 30;
export const SHOW_RETRY_MS = 16;

/**
 * Shows on a native host that was just remounted. Its `showSnackbar` is bound
 * in a Compose `DisposableEffect`, after the first composition, so a call
 * from the effect right after the remount can find no ref (`undefined`) or
 * reject (_No handler registered_): try again, a frame apart, while the
 * snackbar is still the current one. Resolves with the result (action or
 * dismissed), or null if it never showed.
 */
export async function showWhenReady<R>(i: {
  show: () => Promise<R> | undefined;
  live: () => boolean;
  wait: (ms: number) => Promise<void>;
  tries?: number;
  delayMs?: number;
}): Promise<R | null> {
  const tries = i.tries ?? SHOW_TRIES;
  for (let n = 0; n < tries; n += 1) {
    if (n > 0) await i.wait(i.delayMs ?? SHOW_RETRY_MS);
    if (!i.live()) return null;
    const call = i.show();
    if (call !== undefined) {
      try {
        return await call;
      } catch {
        // Not bound yet: try again.
      }
    }
    if (!i.live()) return null;
  }
  return null;
}

/** The four control points of a token's `cubic-bezier(…)` easing (the exit curve). */
export function bezierPoints(easing: string): [number, number, number, number] {
  const m = /cubic-bezier\(([^)]+)\)/.exec(easing);
  const n = (m?.[1] ?? "").split(",").map((s) => Number(s.trim()));
  if (n.length !== 4 || n.some((x) => Number.isNaN(x)))
    throw new Error(`not a cubic-bezier: ${easing}`);
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0];
}
