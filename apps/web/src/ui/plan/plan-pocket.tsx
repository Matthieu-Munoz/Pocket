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
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ObjectSheet, Pocket } from "@/ui/objects";
import { percent } from "@/ui/objects/look";
import { TotalFigure as MarginFigure } from "@/ui/objects/total-figure";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";

import { cx } from "@/ui/system/cx";

import { OwnReveal } from "./own-reveal";
import { BudgetBar } from "./plan-bars";
import {
  type LabelPlace,
  labelLines,
  placeLabels,
  type SliceKind,
} from "./split-labels";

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

const LABEL = "obj-note text-object-caption-loose";

/** The split's parts in order; one at zero is drawn with no length. */
const PARTS = ["bill", "spending", "savings", "margin"] as const;
const DRAWN = ".plan-slice:not([data-empty])";

/**
 * The names under the bar (FZ-01), as locked: one row. Measured whenever
 * the bar, a part or a name changes size: each part's box and its name's
 * drawn width, so a name never runs past the bar's end or into another.
 * `null` until measured: every name the lock shows, under its part.
 */
function useLabelPlaces(slices: PlanSlice[]) {
  const bar = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<LabelPlace[] | null>(null);
  const key = slices.map((s) => `${s.kind}:${s.ratio}`).join();
  useLayoutEffect(() => {
    const root = bar.current;
    if (!root || !key) return;
    const measure = () => {
      const box = root.getBoundingClientRect();
      const parts = [...root.querySelectorAll<HTMLElement>(DRAWN)].map(
        (slice) => {
          const r = slice.getBoundingClientRect();
          const name = slice.querySelector<HTMLElement>("[data-label]");
          return {
            kind: slice.dataset.kind as SliceKind,
            start: r.left - box.left,
            width: r.width,
            label: name?.offsetWidth ?? 0,
            shown: slice.dataset.shown === "true",
          };
        },
      );
      const next = placeLabels(parts, box.width);
      setPlaces((was) =>
        JSON.stringify(was) === JSON.stringify(next) ? was : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const el of root.querySelectorAll(`${DRAWN}, [data-label]`))
      observer.observe(el);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [key]);
  return { bar, places };
}

function Split({ pocket }: { pocket: PlanPocket }) {
  const { slices, marker } = pocket;
  const { bar, places } = useLabelPlaces(slices);
  if (!slices.length)
    return (
      <p className="obj-note pt-1.5 pb-2.5">Commence par ce que tu gagnes.</p>
    );
  return (
    <div className={cx("plan-split", marker === null ? "mt-4" : "mt-9.5")}>
      <div ref={bar} className="relative flex gap-0.75">
        {PARTS.map((kind) => {
          const i = slices.findIndex((slice) => slice.kind === kind);
          const slice = slices[i];
          // The same element with and without a length, so it moves.
          const Part = kind === "margin" ? "span" : "button";
          if (!slice)
            return (
              <Part
                key={kind}
                type={kind === "margin" ? undefined : "button"}
                inert
                className="plan-slice"
                data-kind={kind}
                data-empty=""
                style={{ inlineSize: 0 }}
              >
                <span className="plan-part" />
              </Part>
            );
          const { ratio, spoken, label } = slice;
          const style = { inlineSize: percent(ratio) };
          const { lines, shown } = labelLines(kind, label, ratio);
          const place = places?.[i];
          const hidden = place ? place.hidden : !shown;
          const last = i === slices.length - 1;
          const content = (
            <>
              <span className="plan-part" />
              {/* One row, two lines' room; a hidden name keeps it. Wider
                  than its part, a name runs on under its neighbour; the
                  last one ends at the bar's end. */}
              <span
                className={cx(
                  LABEL,
                  "mt-1.75 flex min-h-9 whitespace-nowrap",
                  last ? "justify-end text-end" : "justify-start",
                  hidden && "invisible",
                )}
              >
                <span
                  data-label
                  className="block"
                  style={
                    place?.shift
                      ? { translate: `${place.shift}px 0` }
                      : undefined
                  }
                >
                  {lines[0]}
                  {lines[1] ? (
                    <>
                      <br />
                      {lines[1]}
                    </>
                  ) : null}
                </span>
              </span>
            </>
          );
          return kind === "margin" ? (
            <span
              key={kind}
              className="plan-slice text-end"
              data-kind={kind}
              data-shown={shown}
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
              data-shown={shown}
              style={style}
            >
              {content}
            </button>
          );
        })}
        {/* Off, it is at the bar's end: all of it is covered. */}
        <span
          className="plan-marker pointer-events-none absolute -top-2 h-15 border-s-2 border-hero-swipe"
          data-off={marker === null || undefined}
          style={{ insetInlineStart: percent(marker ?? 1) }}
        >
          <b
            className="absolute -end-0.5 -top-4 rounded-extra-small bg-hero-swipe px-1.75 py-px text-object-caption-loose font-[550] whitespace-nowrap text-on-hero-swipe"
            style={{
              translate: marker !== null && marker < 0.4 ? "90% 0" : "0 0",
            }}
          >
            {pocket.opening ? "ton budget" : "tes revenus"}
          </b>
        </span>
      </div>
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
  discovery,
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
  /** The discovery slip's place, while the mouth has nothing to do in it. */
  discovery?: ReactNode;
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
          <>
            <OwnReveal
              show={short !== null}
              scope={month}
              own={animate || undefined}
              className="plan-slip"
            >
              {short ? (
                <div className="obj-slip mx-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-object-pane-subhead">{title}</p>
                    <p className="text-object-detail text-pencil">
                      {here ? (
                        canCover ? (
                          "Prends sur une autre ligne"
                        ) : (
                          "Ajuste les montants de ton plan"
                        )
                      ) : (
                        <MoneyInText
                          text={`Il manque ${formatMoney(-short.margin)}`}
                        />
                      )}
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
              ) : null}
            </OwnReveal>
            {board.short ? null : discovery}
          </>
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
