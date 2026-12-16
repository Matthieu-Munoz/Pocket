// The order of the pocket's slips once the person has touched them
// (pocket-objects § Slip). Pure; slip-stack.tsx draws it.
import type { SlipView } from "@pocket/shared";

/**
 * The slips waiting, the chosen one first. `done`: the ones put away, not
 * drawn again while their list still has them.
 */
export function orderSlips<T extends Pick<SlipView, "id">>(
  slips: readonly T[],
  first: string | null,
  done: readonly string[],
): T[] {
  const waiting = slips.filter((s) => !done.includes(s.id));
  const chosen = waiting.find((s) => s.id === first);
  return chosen ? [chosen, ...waiting.filter((s) => s !== chosen)] : waiting;
}

/**
 * Where the focus goes in a list once `gone` has left it: the slip that
 * followed, else the one before; null when none is left. `order`: the list
 * it was in; `left`: what is drawn now.
 */
export function slipAfter(
  order: readonly string[],
  gone: string,
  left: readonly string[],
): string | null {
  const at = order.indexOf(gone);
  return (
    order.slice(at + 1).find((id) => left.includes(id)) ??
    order.slice(0, Math.max(at, 0)).findLast((id) => left.includes(id)) ??
    null
  );
}
