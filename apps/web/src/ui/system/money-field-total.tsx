"use client";

import { type Cents, formatMoney, spokenMoney, sumTotal } from "@pocket/shared";
import { type ReactNode, useEffect, useState } from "react";
import { createSettler } from "@/ui/pocket/result-strip";
import { CrossFade } from "./cross-fade";
import { cx } from "./cx";
import { Reveal } from "./reveal";

/** What the line under an amount says while a sum is typed in it: its total,
 * kept while the next term isn't there yet. */
export function useSumTotal(text: string): Cents | null {
  const [seen, setSeen] = useState(() => ({
    text,
    total: sumTotal(text, null),
  }));
  if (seen.text === text) return seen.total;
  const total = sumTotal(text, seen.total);
  setSeen({ text, total });
  return total;
}

/**
 * A sum's total, in the line under the field that holds it. The figure
 * cross-fades from key to key, the newest at once; it is spoken when the
 * typing pauses, by the live region around it.
 */
export function SumTotal({
  cents,
  align = "start",
}: {
  cents: Cents;
  align?: "start" | "center";
}) {
  const [said, setSaid] = useState("");
  const [settler] = useState(() => createSettler("", setSaid));
  const words = spokenMoney(cents);
  useEffect(() => {
    settler.push(words);
  }, [settler, words]);
  useEffect(() => settler.cancel, [settler]);
  return (
    <>
      {/* A change in an open dialog waits for a dialog leaving over it: here
          the dialog is the field's own. */}
      <span
        aria-hidden
        data-sum-total=""
        className="tabular whitespace-nowrap [&_[data-crossfade]]:[--change-delay:0s]!"
      >
        <CrossFade text={formatMoney(cents)} scope="sum" align={align} quiet />
      </span>
      <span className="sr-only">{said}</span>
    </>
  );
}

/** The same under a big figure (`children`) with no line of its own: in the
 * room between its baseline and what follows, so that nothing moves. The two
 * are one box: in a form with a gap, the line is no row to put one before.
 * Why the amount is refused (`refused`) wins over the total. Wider than the
 * figure's box, it takes the room the figure may (`--entry-width`); past that
 * it wraps, and only its second line makes room for itself. */
export function SumUnder({
  cents,
  refused = null,
  align = "center",
  children,
}: {
  cents: Cents | null;
  refused?: ReactNode;
  align?: "start" | "center";
  children: ReactNode;
}) {
  return (
    <div>
      {children}
      <div className="flex w-0 min-w-full">
        <p
          aria-live="polite"
          className={cx(
            "pointer-events-none relative -mt-1.5 mb-[calc(var(--spacing)*1.5-1lh)] min-h-[1lh] w-max max-w-[max(100%,var(--entry-width,0px))] shrink-0 text-body-small text-pencil",
            align === "center" && "mx-auto text-center",
          )}
        >
          <Reveal
            as="span"
            fade
            show={refused !== null || cents !== null}
            swap={refused ? "refused" : "total"}
          >
            {refused ??
              (cents === null ? null : (
                <SumTotal cents={cents} align={align} />
              ))}
          </Reveal>
        </p>
      </div>
    </div>
  );
}

/** The line a sheet keeps under its amount: a refusal, else a sum's total,
 * else what the sheet says there. */
export function SumLine({
  total,
  refused = null,
  note,
}: {
  total: Cents | null;
  refused?: ReactNode;
  note: ReactNode;
}) {
  return (
    <p
      aria-live="polite"
      className="min-h-5 text-center text-body-medium text-pencil"
    >
      <Reveal
        as="span"
        show
        fade
        swap={refused ? "refused" : total === null ? "note" : "total"}
      >
        {refused ??
          (total === null ? note : <SumTotal cents={total} align="center" />)}
      </Reveal>
    </p>
  );
}
