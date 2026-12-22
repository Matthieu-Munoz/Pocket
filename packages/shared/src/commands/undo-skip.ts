import type { DueSkipResponse } from "../api/months";

/** Restore only this skip. A later change or a closed month must win. */
export function undoSkipCommand({ override, previous }: DueSkipResponse) {
  const target = {
    lineId: override.lineId,
    month: override.month,
    expected: override,
    requireOpen: true,
  } as const;
  return previous === null
    ? { ...target, type: "lineOverride.delete" as const }
    : {
        ...target,
        type: "lineOverride.put" as const,
        body: { amount: previous },
        restoreSkip: true as const,
      };
}
