// The order of the pocket's slips once the person has touched them
// (pocket-objects § Slip). Pure; slip-stack.tsx draws it.
import type { SlipView } from "@pocket/shared";

/** Undo can restore the slip before the write resolves or while it is
 * leaving. A new snapshot alone is not a restoration: first it must leave. */
export function slipPassage(id: string) {
  let absent = false;
  return {
    restored: false,
    observe(slips: readonly Pick<SlipView, "id">[], cancel: () => void) {
      if (!slips.some((s) => s.id === id)) absent = true;
      else if (absent && !this.restored) {
        this.restored = true;
        cancel();
      }
    },
  };
}

/**
 * The slips saved here that their list hasn't heard of yet: `done` holds each
 * as it was read when pressed, and it stays away while the list gives that
 * same object. A new reading with the same id is something still to do (a
 * month still short after a move): it is drawn again.
 */
export const stillDone = <T extends object>(
  done: readonly T[],
  slips: readonly T[],
): T[] => done.filter((slip) => slips.includes(slip));

/**
 * The slips waiting, the chosen one first. `done`: the ones put away
 * (`stillDone`).
 */
export function orderSlips<T extends Pick<SlipView, "id">>(
  slips: readonly T[],
  first: string | null,
  done: readonly T[],
): T[] {
  const waiting = slips.filter((s) => !done.includes(s));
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
