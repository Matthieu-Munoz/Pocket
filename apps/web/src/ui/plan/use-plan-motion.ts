"use client";
import { useEffect, useState } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { clockValue } from "@/ui/system/motion-clock";

/**
 * Whether Plan's margin, split and bars move to their new values
 * (plan.save, plan.margin.preview): the person's own write or draft moves
 * them, all together, for `budget.plan`; a sync, another month and coming
 * back to the screen never do. It holds for the whole motion, so what else
 * draws the screen meanwhile can't cut it; other figures from elsewhere do.
 */
export function usePlanMotion({
  scope,
  figures,
  draft,
}: {
  /** What the figures are of: the month. */
  scope: string;
  /** The margin and the lengths drawn, as text. */
  figures: string;
  /** The figures of the draft being typed; null without one. */
  draft: string | null;
}): boolean {
  const [was, setWas] = useState({ scope, figures, draft, moves: false });
  let { moves } = was;
  if (was.scope !== scope || was.figures !== figures || was.draft !== draft) {
    moves = was.scope === scope && (was.draft !== draft || ownChangeNow());
    setWas({ scope, figures, draft, moves });
  }
  useEffect(() => {
    if (!was.moves) return;
    const ended = setTimeout(
      () => setWas((w) => (w === was ? { ...w, moves: false } : w)),
      clockValue("--budget-plan") + 50,
    );
    return () => clearTimeout(ended);
  }, [was]);
  // Left (hidden, `cacheComponents`) midway: at rest when it shows again.
  useEffect(() => () => setWas((w) => ({ ...w, moves: false })), []);
  return moves;
}
