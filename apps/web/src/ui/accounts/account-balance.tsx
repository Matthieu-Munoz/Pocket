"use client";
import type { MonthKey } from "@pocket/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { figureParts } from "@/ui/objects/figure";
import { RollingDigits, useDigitHandoff } from "@/ui/objects/figure-motion";
import {
  type HeroMotion,
  heroMotion,
  lastToRest,
  rollColumns,
} from "@/ui/objects/figure-motion-logic";
import { wideSeparators } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import styles from "./comptes-detail.module.css";

// Share Home's decision and strips. Do not consume the next local change
// meant for Home's forecast. A correction has its own receipt.
function sign(text: string) {
  if (!/[1-9]/.test(text)) return 0;
  return /^[−-]/.test(text) ? -1 : 1;
}

export function accountMotion(
  month: MonthKey,
  from: string,
  to: string,
  confirmed: string | null,
  reduced: boolean,
) {
  const box = { month, start: 0, width: 0 };
  return heroMotion(
    { ...box, text: from },
    {
      ...box,
      text: to,
      rolls: sign(from) === sign(to),
      reduced,
      own: confirmed === to,
    },
  );
}

function Amount({ text, from }: { text: string; from?: string }) {
  const handoff = useDigitHandoff();
  const { euros, cents } = figureParts(text);
  const columns = from ? rollColumns(from, text) : null;
  const last = columns ? lastToRest(columns) : -1;
  return (
    <>
      {columns ? (
        <RollingDigits
          columns={columns.slice(0, euros.length)}
          wide
          handoff={handoff}
          last={last}
        />
      ) : (
        wideSeparators(euros)
      )}
      {cents ? (
        <small>
          {columns ? (
            <RollingDigits
              columns={columns.slice(euros.length)}
              handoff={handoff}
              last={last}
            />
          ) : (
            cents
          )}
        </small>
      ) : null}
    </>
  );
}

/** The store can render its update before the correction promise resolves.
 * Keep the displayed amount under the modal until it exits. Only the next
 * frame of this same account can use its successful receipt. */
export function AccountAmount({
  text,
  month,
  editing,
  confirmed,
}: {
  text: string;
  month: MonthKey;
  editing: boolean;
  confirmed: string | null;
}) {
  const previous = useRef({ text, month, editing });
  const [held, setHeld] = useState(text);
  const [effect, setEffect] = useState<HeroMotion | null>(null);
  useLayoutEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (media.matches) setEffect(null);
    };
    media.addEventListener("change", stop);
    return () => media.removeEventListener("change", stop);
  }, []);
  // On screen, or back on it (Next keeps a page it leaves): at rest.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows
  useLayoutEffect(() => {
    if (!editing) previous.current = { text, month, editing };
    setEffect(null);
  }, []);
  useLayoutEffect(() => {
    const before = previous.current;
    if (editing) {
      previous.current = { ...before, editing: true };
      setEffect(null);
      return;
    }
    previous.current = { month, text, editing: false };
    setHeld(text);
    if (before.month !== month) {
      setEffect(null);
      return;
    }
    if (before.text !== text)
      setEffect(
        accountMotion(
          month,
          before.text,
          text,
          before.editing ? confirmed : null,
          matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      );
  }, [text, month, editing, confirmed]);
  const current = editing ? held : text;
  return (
    <span
      className={cx(
        "num-ink relative",
        effect && "whitespace-nowrap",
        styles.balance,
      )}
      data-long={current.lastIndexOf(",") > 7 || undefined}
      data-motion={effect?.kind}
      onAnimationEnd={(e) => {
        if (
          e.animationName === "pocket-fade-in" ||
          (e.animationName === "pocket-digit-roll" &&
            !e.currentTarget
              .getAnimations({ subtree: true })
              .some((a) => a.playState === "running"))
        )
          setEffect(null);
      }}
    >
      {effect?.kind === "fade" ? (
        <>
          <span className="m-crossfade-out absolute start-0 top-0">
            <Amount text={effect.from} />
          </span>
          <span className="m-crossfade">
            <Amount text={current} />
          </span>
        </>
      ) : (
        <Amount key={current} text={current} from={effect?.from} />
      )}
    </span>
  );
}
