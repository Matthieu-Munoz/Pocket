"use client";
import {
  capitalize,
  formatMoney,
  lineIcon,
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
import { percent } from "@/ui/objects/look";
import { TotalFigure as MarginFigure } from "@/ui/objects/total-figure";
import { Button } from "@/ui/system/button";

import { cx } from "@/ui/system/cx";

import { BudgetBar } from "./plan-bars";
import { type LabelPlace, placeLabels } from "./split-labels";

export { MarginFigure };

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

const LABEL =
  "obj-note text-object-caption-loose [text-wrap:balance] [overflow-wrap:normal]";

/**
 * The names' places under the bar (FV-01), measured: each part's box and
 * its name's longest word and one-line widths, again whenever the bar or a
 * part changes size. `null` until measured: every name under its part.
 */
function useLabelPlaces(count: number) {
  const bar = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<LabelPlace[] | null>(null);
  useLayoutEffect(() => {
    const root = bar.current;
    if (!root || !count) return;
    const measure = () => {
      const box = root.getBoundingClientRect();
      const slices = [...root.querySelectorAll<HTMLElement>(".plan-slice")];
      const parts = slices.map((slice) => {
        const r = slice.getBoundingClientRect();
        const width = (kind: string) =>
          slice.querySelector<HTMLElement>(`[data-measure="${kind}"]`)
            ?.offsetWidth ?? 0;
        return {
          start: r.left - box.left,
          width: r.width,
          min: width("min"),
          max: width("max"),
        };
      });
      const next = placeLabels(parts, box.width);
      setPlaces((was) =>
        JSON.stringify(was) === JSON.stringify(next) ? was : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const slice of root.querySelectorAll(".plan-slice"))
      observer.observe(slice);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [count]);
  return { bar, places };
}

function Split({ pocket }: { pocket: PlanPocket }) {
  const { slices, marker } = pocket;
  const { bar, places } = useLabelPlaces(slices.length);
  if (!slices.length)
    return (
      <p className="obj-note pt-1.5 pb-2.5">Commence par ce que tu gagnes.</p>
    );
  const stagger = Math.max(0, ...(places ?? []).map((p) => p.row));
  return (
    <div className={cx("plan-split", marker === null ? "mt-4" : "mt-9.5")}>
      <div ref={bar} className="relative flex gap-0.75">
        {slices.map(({ kind, ratio, spoken, label }, i) => {
          const style = { inlineSize: percent(ratio) };
          const place = places?.[i];
          const content = (
            <>
              <span className="plan-part" />
              {/* What the name needs: its longest word, and one line. */}
              <span
                aria-hidden
                data-measure="min"
                className={cx(LABEL, "invisible absolute w-min")}
              >
                {label}
              </span>
              <span
                aria-hidden
                data-measure="max"
                className={cx(
                  LABEL,
                  "invisible absolute w-max whitespace-nowrap",
                )}
              >
                {label}
              </span>
              <span
                className={cx(
                  LABEL,
                  "mt-1.75 block",
                  // Two lines' room under the bar, unless a name steps down.
                  stagger === 0 && "min-h-9",
                  // The last part's name ends at the bar's end.
                  i === slices.length - 1 && "text-end",
                )}
              >
                {place && !place.inPart ? (
                  place.row === 0 ? (
                    // Wider than its part, the last name overhangs to the
                    // left, on one line, never onto its neighbour's.
                    <span className="flex justify-end whitespace-nowrap">
                      {label}
                    </span>
                  ) : null
                ) : (
                  label
                )}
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
              className="absolute -end-0.5 -top-4 rounded-extra-small bg-hero-swipe px-1.75 py-px text-object-caption-loose font-[550] whitespace-nowrap text-on-hero-swipe"
              style={{ translate: marker < 0.4 ? "90% 0" : undefined }}
            >
              {pocket.opening ? "ton budget" : "tes revenus"}
            </b>
          </span>
        )}
      </div>
      {/* The names that step down: one row each, under their parts, no
          tick (FV-01). */}
      {Array.from({ length: stagger }, (_, r) => r + 1).map((row) => (
        <div
          key={row}
          aria-hidden
          data-label-row={row}
          className={cx(LABEL, "relative")}
        >
          {"\u00a0"}
          {slices.map(({ kind, label }, i) => {
            const place = places?.[i];
            return place?.row === row ? (
              <span
                key={kind}
                className="absolute top-0 whitespace-nowrap"
                style={{ left: place.x }}
              >
                {label}
              </span>
            ) : null;
          })}
        </div>
      ))}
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
                <p className="text-object-pane-subhead">{title}</p>
                <p className="text-object-detail text-pencil">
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
                <p className="text-object-name">{label}</p>
                <MarginFigure
                  amount={Math.abs(pocket.margin)}
                  animate={animate}
                />
                {opening !== undefined ? (
                  <p className="obj-note mt-1 flex flex-wrap items-baseline justify-between gap-x-2 text-object-detail">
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
                icon={lineIcon(bar.line, group)}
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
