// The one slip a pocket has something to say with (_Trop juste_ in Plan and À
// venir, a price in Abonnements, a month to close in Rapports):
// `plan.slip.fall-short`, `ahead.slip.leave`, `reports.slip.leave`.
// It comes from the figures, so nothing is put away here; what waits to be
// done, one behind the other, is `SlipStack`'s.
//
// Its room opens under it and the pocket, drawn over it, goes down (350 ms)
// or back up over it (260 ms): it comes from behind the pocket and returns
// there, whole, never fading. A sync's only fades, in its place; so do both
// with reduced motion. Another `scope` (the month) has its own, at rest.
import type { ReactNode } from "react";
import { withTiming } from "react-native-reanimated";
import { SLIP_FALL, SLIP_LIFT } from "../motion";
import type { FoldHow } from "../system/fold";
import { RowMotion } from "../system/RowMotion";

const BEHIND: FoldHow = {
  fadeIn: () => 1,
  open: {
    to: (height) => withTiming(height, SLIP_LIFT),
    ms: SLIP_LIFT.duration,
  },
  fadeOut: () => 1,
  close: () => withTiming(0, SLIP_FALL),
  outMs: SLIP_FALL.duration,
  fadesWhenReduced: true,
  relayoutSprings: false,
  holdsRoom: true,
};

export function MouthSlip({
  scope,
  own,
  children,
}: {
  scope: string;
  /** Whose change it is, where the screen knows better than `ownChangeNow`. */
  own?: boolean;
  /** The slip, or null. */
  children: ReactNode;
}) {
  return (
    <RowMotion scope={scope} own={own} how={BEHIND}>
      {children}
    </RowMotion>
  );
}
