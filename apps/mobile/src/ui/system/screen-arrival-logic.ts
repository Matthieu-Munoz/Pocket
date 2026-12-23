// When a screen arrives (06-motion § Screen arrival; the web's twin is
// ui/system/screen-arrival-logic): as it opens, once it has content to show
// (a skeleton never arrives), and on a change of tab. Never on the way back,
// nor on a refresh or a sync, which leave the screen where it is.

export type ArrivalState = {
  /** Its content has been on screen. */
  readonly shown: boolean;
  /** Another tab was chosen since. */
  readonly left: boolean;
  /** Counts the arrivals; 0 before any. */
  readonly run: number;
};

export const NOT_SHOWN: ArrivalState = { shown: false, left: false, run: 0 };

/** The state after a render; the same object when nothing came of it. */
export function arrivalAfter(
  state: ArrivalState,
  now: { ready: boolean; focused: boolean; chosen: boolean; back: boolean },
): ArrivalState {
  if (!now.chosen)
    return state.shown && !state.left ? { ...state, left: true } : state;
  if (!now.ready || !now.focused || (state.shown && !state.left)) return state;
  return {
    shown: true,
    left: false,
    run: now.back ? state.run : state.run + 1,
  };
}
