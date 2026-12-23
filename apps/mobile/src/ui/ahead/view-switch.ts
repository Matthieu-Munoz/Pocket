// _Lignes ↔ À venir_: shared axis X (ahead.md § Motion). The two views are
// two screens behind the route's `view` param, so the segment records which
// way the switch went (`noteViewSwitch`) and the view it opens takes it once
// when its content mounts (`takeViewSwitch`), for `SharedAxis`'s `enters`:
// Lignes → À venir comes in from the right, back from the left. A view opened
// any other way (the tab, _Voir la projection_) doesn't slide, it arrives.
import type { PlanViewName } from "./PlanViewSegment";

let pending: -1 | 0 | 1 = 0;

const ORDER: Record<PlanViewName, number> = { lines: 0, ahead: 1 };

/** The segment switched views: forward (+1) to À venir, backward (−1) to Lignes. */
export function noteViewSwitch(from: PlanViewName, to: PlanViewName): void {
  const d = ORDER[to] - ORDER[from];
  pending = d > 0 ? 1 : d < 0 ? -1 : 0;
}

/** The direction of the switch that opened this view, once; 0 after. */
export function takeViewSwitch(): -1 | 0 | 1 {
  const d = pending;
  pending = 0;
  return d;
}
