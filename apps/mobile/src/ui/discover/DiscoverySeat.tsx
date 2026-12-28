// The place the four pockets without a stack give their discovery slip
// (`DiscoveryMouth`), beside a slip of their own (`MouthSlip`).
import { type ReactNode, type RefObject, useState } from "react";
import type { HostInstance } from "react-native";
import { useScreenShown } from "../system/screen-shown";

/**
 * A pocket's place for it, while its mouth has nothing to do in it. `figure`:
 * what the pocket says first, for the focus once the slip has left.
 */
export type DiscoveryPlace = (
  figure: RefObject<HostInstance | null>,
) => ReactNode;

/**
 * Where it stands in a pocket whose mouth has a slip of its own. That one
 * leaves by itself (`plan.slip.fall-short`…): this one waits for the next
 * visit, so the two never pass each other in the mouth.
 */
export function DiscoverySeat({
  busy,
  children,
}: {
  /** The mouth has something to do in it. */
  busy: boolean;
  children: ReactNode;
}) {
  const { focused } = useScreenShown();
  const [taken, setTaken] = useState(busy);
  if (busy && !taken) setTaken(true);
  if (!busy && taken && !focused) setTaken(false);
  return busy || taken ? null : children;
}
