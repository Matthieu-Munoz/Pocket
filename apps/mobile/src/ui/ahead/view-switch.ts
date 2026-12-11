// _Lignes ↔ À venir_: shared axis X (ahead.md § Motion). The two views are
// two screens behind the route's `view` param, so the segment records which
// way the switch went (`noteViewSwitch`) and the view it opens takes it once
// when its content mounts (`takeViewSwitch`): Lignes → À venir comes in from
// the right, back from the left, fading. A view opened any other way (the
// tab, _Voir la projection_) doesn't slide. Reduced motion: the fade alone.
import { motion } from "@pocket/tokens";
import type { EntryAnimationsValues } from "react-native-reanimated";
import { ReduceMotion, withSpring } from "react-native-reanimated";
import { springFor } from "../motion";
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

const SPATIAL = springFor(motion.expressive.spatialDefault);
const EFFECTS = springFor(motion.expressive.effectsDefault);
const REDUCED_EFFECTS = { ...EFFECTS, reduceMotion: ReduceMotion.Never };

/**
 * The entering animation of a view's content for a switch in `direction`;
 * undefined without one (nothing plays: an empty custom entering once left
 * Plan's content invisible on Android).
 */
export function viewEntering(direction: number, reduced: boolean) {
  if (direction === 0) return undefined;
  const distance = motion.offset.sharedAxis;
  return (_values: EntryAnimationsValues) => {
    "worklet";
    if (reduced)
      return {
        initialValues: { opacity: 0 },
        animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
      };
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: direction * distance }],
      },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateX: withSpring(0, SPATIAL) }],
      },
    };
  };
}
