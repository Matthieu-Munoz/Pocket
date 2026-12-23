// When a screen arrives (06-motion § Screen arrival; the web's twin is
// ui/system/screen-arrival-logic): as it opens, once it has content to show
// (a skeleton never arrives), and on a change of tab. Never on the way back,
// nor on a refresh or a sync, which leave the screen where it is.
//
// A tab come back to is on screen from its first frame: its rows must be at
// their start before that. They are `held` there once the tab is out of
// sight, and the render that brings it back settles it: the rows arrive from
// there or, nothing arriving, are at rest at once. A tab come back to before
// it was out of sight never left its place, so it doesn't arrive.

export type ArrivalState = {
  /** Its content has been on screen. */
  readonly shown: boolean;
  /** Another tab is chosen. */
  readonly left: boolean;
  /** Out of sight, its rows waiting at their start. */
  readonly held: boolean;
  /** Counts the arrivals; 0 before any. */
  readonly run: number;
};

export const NOT_SHOWN: ArrivalState = {
  shown: false,
  left: false,
  held: false,
  run: 0,
};

/** The state after a render; the same object when nothing came of it. */
export function arrivalAfter(
  state: ArrivalState,
  now: {
    ready: boolean;
    focused: boolean;
    chosen: boolean;
    back: boolean;
    /** Another tab is chosen, and has taken its place on screen. */
    hidden: boolean;
  },
): ArrivalState {
  const { left, held, run } = state;
  if (!now.chosen)
    return left && held === now.hidden
      ? state
      : { ...state, left: true, held: now.hidden };
  const arrives = now.ready && now.focused && !now.back;
  if (left)
    return {
      shown: state.shown || now.ready,
      left: false,
      held: false,
      run: held && arrives ? run + 1 : run,
    };
  if (!now.ready || !now.focused || state.shown) return state;
  return { ...state, shown: true, run: arrives ? run + 1 : run };
}
