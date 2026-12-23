"use client";
import { type ReactNode, useState } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { cameBack } from "@/ui/system/screen-arrival-logic";

/**
 * `Reveal` for what the budget itself shows or hides (M4): it opens and
 * closes on the person's own change, fades on a sync's, and is simply there
 * in another `scope` (the month) or after Back.
 */
export function OwnReveal({
  show,
  scope = "",
  own,
  by,
  className,
  children,
}: {
  show: boolean;
  scope?: string;
  /** By default, whether one of their writes is landing. */
  own?: boolean;
  /** The choice that shows or hides it: changed with it, it is the person's. */
  by?: string;
  className?: string;
  children: ReactNode;
}) {
  const [at, setAt] = useState({ show, scope, by, mine: false, round: 0 });
  if (at.show !== show) {
    const chosen = at.by !== by && !cameBack();
    const mine = at.scope === scope && (own ?? (chosen || ownChangeNow()));
    const still = at.scope !== scope || (!mine && cameBack());
    setAt({ show, scope, by, mine, round: at.round + (still ? 1 : 0) });
  } else if (at.scope !== scope || at.by !== by) setAt({ ...at, scope, by });
  return (
    <Reveal
      key={at.round}
      show={show}
      className={cx(!at.mine && "plan-still", className)}
    >
      {children}
    </Reveal>
  );
}
