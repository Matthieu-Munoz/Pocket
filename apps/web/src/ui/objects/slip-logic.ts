// The order of the pocket's slips once the person has touched them
// (pocket-objects § Slip). Pure; slip-stack.tsx draws it.
import type { SlipView } from "@pocket/shared";

/**
 * The slips waiting, the chosen one first. `done`: the one just put away,
 * not drawn again while its list still has it.
 */
export function orderSlips<T extends Pick<SlipView, "id">>(
  slips: readonly T[],
  first: string | null,
  done: string | null,
): T[] {
  const waiting = slips.filter((s) => s.id !== done);
  const chosen = waiting.find((s) => s.id === first);
  return chosen ? [chosen, ...waiting.filter((s) => s !== chosen)] : waiting;
}
