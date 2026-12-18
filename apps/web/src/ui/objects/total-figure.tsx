"use client";
import { formatMoney } from "@pocket/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { wideSeparators } from "@/ui/pocket/money-text";
import { CrossFade } from "@/ui/system/cross-fade";
import { clockValue } from "@/ui/system/motion-clock";
import { figureParts } from "./figure";
/**
 * A pocket's total (Plan, Activité, the months ahead; findings ledger WT20):
 * the pocket-figure roles, euros and smaller cents, shrinking to its pocket.
 * In pencil (planned) unless `tone="ink"` (what happened); proportional
 * figures unless `tabular` (a reading that steps through months), their
 * thousands separator widened as in running text (audit R3).
 */
export function TotalFigure({
  amount,
  animate = false,
  tone = "pencil",
  tabular = false,
}: {
  amount: number;
  animate?: boolean;
  tone?: "pencil" | "ink";
  tabular?: boolean;
}) {
  // One owner for the drawn number. A new draft starts at the last painted
  // cent. The accessible value is always the final amount.
  const [shown, show] = useState(amount);
  const painted = useRef(amount);
  useLayoutEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const budget = clockValue("--budget-plan");
    const start = performance.now(),
      from = painted.current;
    let frame = 0;
    function draw(cents: number) {
      painted.current = cents;
      show(cents);
    }
    function finish() {
      cancelAnimationFrame(frame);
      draw(amount);
    }
    function tick(now: number) {
      const t = Math.max(0, (now - start) / budget);
      if (t >= 1) {
        finish();
        return;
      }
      draw(Math.round(amount + (from - amount) * (1 - t) ** 3));
      frame = requestAnimationFrame(tick);
    }
    if (!animate || from === amount || reduce.matches || !budget) {
      finish();
      return;
    }
    frame = requestAnimationFrame(tick);
    reduce.addEventListener("change", finish);
    return () => {
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", finish);
    };
  }, [amount, animate]);
  const full = (n: number) => formatMoney(n, { centsMode: "always" });
  const { euros, cents } = figureParts(full(animate ? shown : amount));
  return (
    <p
      // `plan-figure` until Wave B drops the screens' old overrides of it.
      className="obj-total plan-figure"
      data-tone={tone === "ink" ? "ink" : undefined}
      data-tabular={tabular || undefined}
      data-long={(animate ? shown : amount) >= 1000000 || undefined}
      style={{ "--digits": euros.length } as React.CSSProperties}
    >
      <span className="sr-only">{full(amount)}</span>
      <span aria-hidden>
        {animate ? (
          wideSeparators(euros)
        ) : (
          <CrossFade text={euros} quiet draw={wideSeparators} />
        )}
        <small>{animate ? cents : <CrossFade text={cents} quiet />}</small>
      </span>
    </p>
  );
}
