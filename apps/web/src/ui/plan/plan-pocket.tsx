"use client";
import {
  capitalize,
  formatMoney,
  type MonthKey,
  type MonthStartRule,
  monthName,
  openingLabelOf,
  type PlanBar,
  type PlanBoard,
  type PlanPocket,
  type PlanSlice,
  parseMonthKey,
} from "@pocket/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { ObjectSheet, Pocket } from "@/ui/objects";
import { figureParts } from "@/ui/objects/figure";
import { percent } from "@/ui/objects/look";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { clockValue } from "@/ui/system/motion-clock";
import { BudgetBar } from "./plan-bars";

export function MarginFigure({
  amount,
  animate = false,
}: {
  amount: number;
  animate?: boolean;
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
      className="plan-figure"
      data-long={(animate ? shown : amount) >= 1000000 || undefined}
      style={{ "--digits": euros.length } as React.CSSProperties}
    >
      <span className="sr-only">{full(amount)}</span>
      <span aria-hidden>
        {animate ? euros : <CrossFade text={euros} quiet />}
        <small>{animate ? cents : <CrossFade text={cents} quiet />}</small>
      </span>
    </p>
  );
}

function jump(kind: PlanSlice["kind"]) {
  const heading = document.getElementById(`bande-${kind}`);
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

function Split({ pocket }: { pocket: PlanPocket }) {
  const { slices, marker } = pocket;
  if (!slices.length)
    return (
      <p className="obj-note pt-1.5 pb-2.5">Commence par ce que tu gagnes.</p>
    );
  return (
    <div
      className={cx(
        "relative flex gap-0.75",
        marker === null ? "mt-4" : "mt-9.5",
      )}
    >
      {slices.map(({ kind, ratio, spoken, label }) => {
        const style = { inlineSize: percent(ratio) };
        const content = (
          <>
            <span className="plan-part" />
            <span
              className={cx(
                "obj-note mt-1.75 block min-h-9 text-[0.8125rem]/[1.0625rem]",
                ((ratio < 0.13 && kind !== "savings") ||
                  (kind === "margin" && ratio <= 0.14)) &&
                  "invisible",
              )}
            >
              {label}
            </span>
          </>
        );
        return kind === "margin" ? (
          <span
            key={kind}
            className="plan-slice text-end"
            data-kind={kind}
            style={style}
          >
            {content}
          </span>
        ) : (
          <button
            key={kind}
            type="button"
            aria-label={spoken}
            onClick={() => jump(kind)}
            className="plan-slice text-start"
            data-kind={kind}
            style={style}
          >
            {content}
          </button>
        );
      })}
      {marker === null ? null : (
        <span
          className="pointer-events-none absolute -top-2 h-15 border-s-2 border-hero-swipe"
          style={{ left: percent(marker) }}
        >
          <b
            className="absolute -end-0.5 -top-4 rounded-sm bg-hero-swipe px-1.75 py-px text-[0.8125rem]/[1.0625rem] font-[550] whitespace-nowrap text-on-hero-swipe"
            style={{ translate: marker < 0.4 ? "90% 0" : undefined }}
          >
            {pocket.opening ? "ton budget" : "tes revenus"}
          </b>
        </span>
      )}
    </div>
  );
}

export function BudgetPocket({
  board,
  opening,
  rules,
  preview,
  current,
  month,
  onMonth,
  onCover,
  animate,
}: {
  board: PlanBoard;
  opening?: number;
  rules: MonthStartRule[];
  preview: PlanPocket | null;
  current: MonthKey;
  month: MonthKey;
  onMonth: (month: MonthKey) => void;
  onCover: (bar: PlanBar) => void;
  animate: boolean;
}) {
  const [choosing, choose] = useState(false);
  const pocket = preview ?? board.pocket;
  const short = preview ? null : board.short;
  const here = short?.month === month;
  const canCover = board.cover.length > 0;
  const label = pocket.margin < 0 ? "Il manque" : "Marge prévue";
  const title =
    short && !here
      ? capitalize(monthName(parseMonthKey(short.month)[1], "long")) +
        " est trop juste"
      : "Le plan est trop juste";
  return (
    <>
      <Pocket
        look={month > current ? "future" : month < current ? "past" : "current"}
        className="plan-pocket"
        slips={
          short ? (
            <div className="obj-slip mx-2 flex items-center justify-between gap-2">
              <div className="min-w-0 wrap-anywhere">
                <p className="text-[1rem]/[1.3125rem] font-semibold">{title}</p>
                <p className="text-[0.875rem]/[1.1875rem] text-pencil">
                  {here
                    ? canCover
                      ? "Prends sur une autre ligne"
                      : "Ajuste les montants de ton plan"
                    : `Il manque ${formatMoney(-short.margin)}`}
                </p>
              </div>
              <Button
                size="object"
                variant="tonal"
                onClick={() =>
                  here
                    ? canCover
                      ? choose(true)
                      : jump("income")
                    : onMonth(short.month)
                }
              >
                {here && canCover ? "Choisir" : "Voir"}
              </Button>
            </div>
          ) : undefined
        }
        pages={[
          {
            id: "plan",
            name: label,
            content: (
              <div className="px-pocket-inset pt-3">
                <p className="text-[1rem]/[1.375rem] font-medium">{label}</p>
                <MarginFigure
                  amount={Math.abs(pocket.margin)}
                  animate={animate}
                />
                {opening !== undefined ? (
                  <p className="obj-note mt-1 flex flex-wrap items-baseline justify-between gap-x-2 text-[0.875rem]">
                    <span>{openingLabelOf(rules)}</span>
                    <span className="num-ink font-semibold">
                      {formatMoney(opening)}
                    </span>
                  </p>
                ) : null}
                <Split pocket={pocket} />
              </div>
            ),
          },
        ]}
      />
      <ObjectSheet
        open={choosing && here}
        onClose={() => choose(false)}
        title={`Trouver ${formatMoney(Math.abs(pocket.margin))}`}
      >
        <p className="mb-3 text-pencil">
          {board.cover.length
            ? "Sur quelle ligne les prendre, chaque mois ?"
            : "Aucune ligne disponible. Modifie les montants de ton plan."}
        </p>
        <div className="grid gap-spending-bar-gap">
          {board.cover.map((bar) => {
            const group = board.sections
              .flatMap((section) => section.clusters)
              .find((cluster) => cluster.group.id === bar.line.groupId)?.group;
            return group ? (
              <BudgetBar
                key={bar.line.id}
                group={group}
                name={bar.line.name}
                amount={bar.amount}
                ratio={bar.amount / (board.cover[0]?.amount || 1)}
                onClick={() => {
                  choose(false);
                  onCover(bar);
                }}
              />
            ) : null;
          })}
        </div>
      </ObjectSheet>
    </>
  );
}
