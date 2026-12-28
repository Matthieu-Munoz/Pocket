// The one discovery slip in the mouth of a pocket that has no stack of its own
// (Activité, Plan, À venir, Rapports), drawn as Home's: the same slip, the same
// way behind the pocket (`home.slips.put-away`). What the screen has to do
// there comes first: it is then drawn in this one's place.
import {
  type DiscoveryScreen,
  type DiscoverySlip,
  discoveryUnderstood,
  stackSlips,
} from "@pocket/shared";
import { type RefObject, useMemo } from "react";
import type { HostInstance } from "react-native";
import { SlipStack } from "../objects/SlipStack";
import { useSlipSheet } from "./slip-sheet";
import { putAway, triedNow } from "./tried";
import { useDiscoverySlip } from "./use-discovery-slip";

/** One slip: nothing to list, nothing to ignore. */
const nothing = () => {};
/** Its detail is a sentence (Découverte, locked). */
const tall = () => true;

export function DiscoveryMouth({
  screen,
  colours,
  off,
  onOpen,
  figure,
}: {
  screen: DiscoveryScreen;
  /** Activité: how many lines have spending in the month shown. */
  colours?: number;
  /** What it teaches can't be done here now. */
  off?: boolean;
  /** What the slip's button opens, for one that isn't _Compris_. */
  onOpen?: () => void;
  /** Takes the focus once the slip has left. */
  figure?: RefObject<HostInstance | null>;
}) {
  const slip = useDiscoverySlip({ screen, colours, off });
  const { more, sheet } = useSlipSheet();
  const slips = useMemo(() => stackSlips(slip ? [slip] : []), [slip]);
  return (
    <>
      <SlipStack
        slips={slips}
        tall={tall}
        gesture={triedNow}
        figure={figure}
        onAct={(shown) => {
          const { slip: key } = (shown as DiscoverySlip).action;
          if (discoveryUnderstood(key)) {
            putAway(key);
            return true;
          }
          // It leaves once the thing is done, not opened.
          onOpen?.();
          return false;
        }}
        onChoice={nothing}
        onMore={(shown) => more(shown as DiscoverySlip)}
        onAll={nothing}
      />
      {sheet}
    </>
  );
}
