// A list whose rows come and go (06-motion § Other changes, List insert and
// Delete with undo; motion round, M4). The person's own new row opens its
// height, then its content fades in; the one they remove fades, then closes,
// within the 150 ms of `exit`; _Annuler_ opens it again, or turns it round if
// it is still leaving. Rows a sync brings or takes only cross-fade: in at
// their place, out over what took theirs, the layout settling at once
// (own-change tells the two apart). Reduced motion: fades alone.
//
//   <RowMotion scope={month} gap={space[1]}>
//     {days.flatMap((day) => [
//       <DayHeader key={day.date} … />,
//       ...day.rows.map((row) => <Row key={row.id} … />),
//     ])}
//   </RowMotion>
//
// The screens' lists are mapped in a `ScrollView`, none is virtualized, so
// the rows are plain children, each an element with a stable key; a header
// that is one of them comes and goes with its rows. It draws no container:
// the rows stay their parent's children, whose `gap` it is given. Keep it
// mounted when the list is empty, and give another month or filter another
// `scope`: those are other rows, not a change. A change made under a pushed
// screen (Add, a detail) plays when the list shows again; one made while
// another tab is chosen is simply there. A new order is taken at once.
//
// `cell` is for rows that sit side by side (a grid, a strip): the layout of
// the row's own box, which its content fills. No height can open there, so
// they only fade, the others taking their places at once.
//
// `across` is for a strip that scrolls sideways: a row opens and closes its
// width as a list's opens its height.
//
// `useRowMotion` gives the rows to a parent that must hold them itself (a
// `ScrollView` pins only its direct children). `stays` says which rows two
// scopes share: they aren't mounted again, hundreds of them take seconds.
import { motion } from "@pocket/tokens";
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { withDelay, withSpring, withTiming } from "react-native-reanimated";
import { EXIT, fadeFor, timedFadeFor, timingFor } from "../motion";
import { ownChangeNow } from "../own-change";
import { type FoldHow, FoldView } from "./fold";
import { rowsAfter, rowsAtRest, withoutRow } from "./row-motion-logic";
import { useScreenShown } from "./screen-shown";

const FADE_IN = fadeFor(motion.standard.effectsDefault);
/** The height is most of the way by then. */
const FADE_AFTER_MS = motion.webStandard.spatialFast.duration;
/** The fade, then the close: half of `exit` each. */
const HALF = {
  duration: EXIT.duration / 2,
  easing: motion.web.exit.easing,
};
const FADE_OUT = timedFadeFor(HALF);
const CLOSE = timingFor(HALF);

const ROW: FoldHow = {
  fadeIn: () => withDelay(FADE_AFTER_MS, withSpring(1, FADE_IN)),
  fadeOut: () => withTiming(0, FADE_OUT),
  close: () => withDelay(HALF.duration, withTiming(0, CLOSE)),
  outMs: EXIT.duration,
  fadesWhenReduced: true,
  relayoutSprings: false,
};

export type RowMotionProps = {
  /** What the rows are of: the month, the filters. */
  scope: string;
  /** The parent's `gap` between rows, which a row takes with it. */
  gap?: number;
  /** Whose change it is, where the screen knows better than `ownChangeNow`. */
  own?: boolean;
  /** Side by side: the box of a row on the screen. */
  cell?: (row: ReactElement) => StyleProp<ViewStyle>;
  /** In a strip, one row beside the other: their widths open and close. */
  across?: boolean;
  /** Another way in and out than a list's (`MouthSlip`). */
  how?: FoldHow;
  /** Whether the row of this key is the same one in another scope. */
  stays?: (key: string) => boolean;
  /** The rows: elements with stable keys. */
  children: ReactNode;
};

export function RowMotion(props: RowMotionProps) {
  return useRowMotion(props);
}

export function useRowMotion({
  scope,
  gap,
  own,
  cell,
  across,
  how = ROW,
  stays,
  children,
}: RowMotionProps): ReactElement[] {
  const { focused, chosen } = useScreenShown();
  const now = new Map<string, ReactElement>();
  for (const row of Children.toArray(children))
    if (isValidElement(row) && row.key !== null) now.set(row.key, row);
  const keys = [...now.keys()];
  const [state, setState] = useState(() => rowsAtRest(keys, scope));
  const next = rowsAfter(state, keys, scope, own ?? ownChangeNow());
  if (next !== state) setState(next);
  return state.rows.map((row) => {
    const shown = now.get(row.key);
    return (
      <FoldView
        key={stays?.(row.key) ? row.key : `${state.scope} ${row.key}`}
        open={row.present}
        entrance={cell && row.entrance === "opens" ? "fades" : row.entrance}
        quiet={!row.own || cell !== undefined}
        cell={shown && cell?.(shown)}
        across={across}
        how={how}
        gap={gap}
        tracked
        plays={focused ? "now" : chosen && row.own ? "later" : "never"}
        onGone={() => setState((s) => withoutRow(s, row.key))}
      >
        {shown}
      </FoldView>
    );
  });
}
