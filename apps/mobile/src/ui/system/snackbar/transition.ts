// The root stack's finished transitions, for the snackbar (ledger G-34): while
// a screen comes in over the tabs, the dock is still drawn, so the snackbar
// keeps its place until the new screen has come in (`snackbarPlace`). The
// root layout passes `screenListeners` to its Stack.
import { type SessionStore, sessionStore } from "../../session-store";

/** A screen whose transition never reports its end lets the snackbar go after this long. */
export const TRANSITION_CAP_MS = 2000;

/** The last screen that came in, and how many have: the same screen twice counts twice. */
export type EndedTransition = { name: string; count: number };

export type ScreenTransitions = Pick<
  SessionStore<EndedTransition>,
  "get" | "subscribe"
> & { ended: (name: string) => void };

/** A route's name without its `/index`, as `useSegments` gives it. */
export function screenName(route: string): string {
  return route.replace(/\/index$/, "");
}

function createTransitions(): ScreenTransitions {
  const store = sessionStore<EndedTransition>({ name: "", count: 0 });
  return {
    get: store.get,
    subscribe: store.subscribe,
    ended: (name) =>
      store.set({ name: screenName(name), count: store.get().count + 1 }),
  };
}

export const screenTransitions = createTransitions();

/** The root Stack's `screenListeners`: tells when each screen has come in. */
export const transitionListeners = ({
  route,
}: {
  route: { name: string };
}) => ({
  transitionEnd: (e: { data: { closing: boolean } }) => {
    if (!e.data.closing) screenTransitions.ended(route.name);
  },
});
