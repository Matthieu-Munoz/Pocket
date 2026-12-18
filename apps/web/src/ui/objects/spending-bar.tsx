"use client";

import type {
  BarAction,
  BarHistory,
  BarPanel as BarPanelView,
  BarText,
  BarView,
  Id,
  UnplannedBarView,
} from "@pocket/shared";
import {
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { groupVars, iconOf, PENCIL, percent } from "./look";
import { dockClearance, revealBy, revealMargin } from "./spending-bar-reveal";
import { Spoken } from "./spoken";

/** What the closed bar draws; a plan's line, a loan, _Hors plan_. */
export type BarLook = Pick<
  BarView,
  "name" | "icon" | "level" | "over" | "outline" | "planned" | "end" | "spoken"
> & { color?: BarView["color"] };

/**
 * One bar (pocket-objects § Spending bar): the colour left is the money
 * left. The whole bar is a button that opens `children` in place under it;
 * the bar itself never changes size, place or length by opening.
 */
export function SpendingBar({
  bar,
  open,
  onToggle,
  still = false,
  note,
  children,
}: {
  bar: BarLook;
  /**
   * One line, as Point's lock: the name, this muted note (_34,50 € sur 35 €_)
   * after it, the end (_reste 0,50 €_) bold at the right.
   */
  note?: string;
  open: boolean;
  onToggle: () => void;
  /** Its panel closes at once (one under it was pressed and holds its place). */
  still?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const { level, over, outline, planned } = bar;
  return (
    <div
      style={bar.color ? groupVars(bar.color) : undefined}
      className={cx(
        "rounded-medium transition-colors duration-(--duration-effects-default) ease-(--easing-effects-default)",
        open && "bg-slip",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        data-track={level !== null || undefined}
        data-outline={outline || undefined}
        className={cx(
          "obj-bar flex w-full items-center gap-2.75 py-1 ps-3 pe-3.5 text-start text-on-surface",
          open && level === null && !outline && "rounded-b-none",
        )}
        onClick={onToggle}
      >
        <Spoken name={bar.spoken}>
          {over ? <span className="obj-hatch" /> : null}
          {level !== null && level > 0 ? (
            <span
              data-bar-level=""
              data-full={level >= 0.995 || undefined}
              className={cx("obj-level", planned && "opacity-50")}
              style={{ inlineSize: percent(level) }}
            />
          ) : null}
          <Icon name={iconOf(bar.icon)} className="[--icon-size:1.375rem]!" />
          <span
            className={cx(
              "flex min-w-0 flex-1 flex-col gap-x-3 @min-object-md/bars:flex-row @min-object-md/bars:items-center",
              note && "flex-row! flex-wrap items-baseline",
            )}
          >
            <span
              className={cx(
                "min-w-0 flex-1 text-body-large wrap-anywhere",
                note && "flex-initial!",
                planned
                  ? "font-[450] [font-variation-settings:var(--pencil-font-variation-settings)]"
                  : "font-[550]",
              )}
            >
              {bar.name}
            </span>
            {note ? (
              <span className="text-object-label-loose/6 text-pencil">
                <MoneyInText text={note} />
              </span>
            ) : null}
            {bar.end ? (
              <span
                className={
                  note
                    ? "ms-auto text-object-label-loose/6 font-semibold text-on-surface"
                    : "text-object-label-loose/6 font-[450] text-pencil"
                }
              >
                {bar.end}
              </span>
            ) : null}
          </span>
        </Spoken>
      </button>
      <div
        id={id}
        className="obj-panel"
        data-open={open || undefined}
        data-still={still || undefined}
        inert={!open}
      >
        <div>
          {/* biome-ignore lint/a11y/useSemanticElements: not a group of fields */}
          <div role="group" aria-label={bar.name} className="p-3.5 ps-3 pb-4">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The sentence of an opened bar: its amount is the big one, the plan in pencil. */
export function BarSentence({ parts }: { parts: BarText }) {
  // A plan on its own (_155 € prévus_) is the amount, in pencil.
  const alone = !parts.some((p) => p.look === "amount");
  return parts.map(({ text, look }, i) => {
    const key = i;
    if (look === "text")
      return moneyInTextParts(text).map((part, at) =>
        part.money ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a sentence's parts keep their place
          <span key={`${key}-${at}`} className="num-ink">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      );
    return (
      <span
        key={key}
        className={
          look === "amount"
            ? "me-0.75 text-amount-opened num-ink text-on-surface"
            : alone
              ? PENCIL.opened
              : "num-pencil"
        }
      >
        {text}
      </span>
    );
  });
}

/** Six months of what was spent, this one outlined: one image. Two rows of three where six don't fit. */
function History({ view }: { view: BarHistory }) {
  return (
    <>
      <div
        role="img"
        aria-label={view.spoken}
        className="mt-3 grid grid-cols-3 items-end gap-1.75 text-center @min-object-sm/bars:grid-cols-6 text-object-caption text-pencil"
      >
        {view.columns.map(({ label, amount, level, current }) => (
          <span
            key={label}
            className={cx(
              "flex min-w-0 flex-col gap-0.75",
              current && "font-[550]",
            )}
          >
            <span className="num-ink">{amount}</span>
            <span
              className="rounded-t-extra-small bg-(--fill)"
              style={{
                blockSize: `max(0.125rem, ${(level * 3.375).toFixed(3)}rem)`,
                boxShadow: current
                  ? "inset 0 0 0 var(--spacing-stroke-object) var(--color-on-surface)"
                  : undefined,
              }}
            />
            <span className={current ? "text-on-surface" : undefined}>
              {label}
            </span>
          </span>
        ))}
      </div>
      {view.usual ? (
        <p className="mt-2 text-object-detail/5 text-pencil">
          <MoneyInText text={view.usual} />
        </p>
      ) : null}
    </>
  );
}

/** A plan line's panel: its sentence, its last months, its actions. */
export function BarPanel({
  view,
  onAction,
}: {
  view: BarPanelView;
  onAction: (action: BarAction) => void;
}) {
  return (
    <>
      <p className="text-object-label-loose text-pencil wrap-anywhere">
        <BarSentence parts={view.sentence} />
      </p>
      {view.second ? (
        <p className="text-object-detail/5 text-pencil">
          <BarSentence parts={view.second} />
        </p>
      ) : null}
      {view.history ? <History view={view.history} /> : null}
      {view.actions.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {view.actions.map((action, i) => (
            <Button
              key={action.kind}
              size="object"
              variant={i === 0 ? "tonal" : "text"}
              onClick={() => onAction(action)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </>
  );
}

const UNPLANNED = "unplanned";

/** The panel's opening (standard spatial default) and a frame, at most. */
const REVEAL_FALLBACK_MS = 400;

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The budget's lines in plan order, then _Hors plan_. One is open at a
 * time (`home.lines.open`). Pressed under an open one, a bar holds its place
 * in the window: the one above closes at once and the page scrolls by what
 * it took.
 *
 * `reveal` (Home only, `home.lines.reveal-above-the-dock`): a line opened
 * near the bottom scrolls the page just enough for its actions to clear the
 * floating dock, once its panel has settled; at once under reduced motion.
 * Never on closing, never back up, and not where there is no dock.
 */
export function SpendingBars({
  bars,
  unplanned,
  onAction,
  reveal = false,
}: {
  bars: readonly BarView[];
  unplanned?: UnplannedBarView | null;
  onAction: (line: Id, action: BarAction) => void;
  reveal?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [still, setStill] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const hold = useRef<{ id: string; top: number } | null>(null);
  const opening = useRef<string | null>(null);
  const barOf = (id: string) =>
    list.current?.querySelector<HTMLElement>(`[data-bar="${id}"]`) ?? null;

  const toggle = (id: string) => {
    const bar = barOf(id);
    const above = open !== null && open !== id ? barOf(open) : null;
    hold.current = null;
    setStill(null);
    if (bar && above) {
      const top = bar.getBoundingClientRect().top;
      const panel = above.querySelector<HTMLElement>(".obj-panel");
      const height = panel?.offsetHeight ?? 0;
      // Only where the page can scroll back by that much; else it glides.
      if (
        above.getBoundingClientRect().top < top &&
        document.documentElement.scrollTop >= height
      ) {
        hold.current = { id, top };
        setStill(open);
      }
    }
    opening.current = reveal && open !== id ? id : null;
    setOpen(open === id ? null : id);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening
  useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const held = hold.current;
    if (held && open === held.id) {
      // Measured, so a browser that anchors its scroll isn't corrected twice.
      const keep = () => {
        const now = barOf(held.id)?.getBoundingClientRect().top ?? held.top;
        if (Math.abs(now - held.top) > 0.5)
          window.scrollBy({ top: now - held.top, behavior: "instant" });
      };
      keep();
      const frame = requestAnimationFrame(keep);
      undo.push(() => cancelAnimationFrame(frame));
    }
    const id = opening.current;
    opening.current = null;
    const item = id !== null && open === id ? barOf(id) : null;
    const panel = item?.querySelector<HTMLElement>(".obj-panel");
    if (item && panel) {
      // The settled layout: the panel open, the one above closed.
      const show = () => {
        stop();
        const { top, bottom } = item.getBoundingClientRect();
        const by = revealBy({
          top,
          bottom,
          viewHeight: document.documentElement.clientHeight,
          clearance: dockClearance(),
          margin: revealMargin(),
        });
        if (by > 0)
          window.scrollBy({
            top: by,
            behavior: reduced() ? "instant" : "smooth",
          });
      };
      const onEnd = (event: TransitionEvent) => {
        if (
          event.target === panel &&
          event.propertyName === "grid-template-rows"
        )
          show();
      };
      let frame = 0;
      let timer = 0;
      const stop = () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        panel.removeEventListener("transitionend", onEnd);
      };
      if (reduced()) frame = requestAnimationFrame(show);
      else {
        panel.addEventListener("transitionend", onEnd);
        // No transition ran (it was open already): measure soon anyway.
        timer = window.setTimeout(show, REVEAL_FALLBACK_MS);
      }
      undo.push(stop);
    }
    return () => {
      for (const u of undo) u();
    };
  }, [open]);

  return (
    <ul
      ref={list}
      className="@container/bars flex flex-col gap-(--spacing-spending-bar-gap)"
    >
      {bars.map((bar) => (
        <li key={bar.id} data-bar={bar.id}>
          <SpendingBar
            bar={bar}
            open={open === bar.id}
            still={still === bar.id}
            onToggle={() => toggle(bar.id)}
          >
            <BarPanel
              view={bar.panel}
              onAction={(action) => onAction(bar.id, action)}
            />
          </SpendingBar>
        </li>
      ))}
      {unplanned?.visible ? (
        <li data-bar={UNPLANNED}>
          <SpendingBar
            bar={{
              ...unplanned,
              icon: "more_horiz",
              level: null,
              over: false,
              outline: false,
              planned: false,
            }}
            open={open === UNPLANNED}
            still={still === UNPLANNED}
            onToggle={() => toggle(UNPLANNED)}
          >
            <p className="text-object-label-loose text-pencil">
              <BarSentence parts={unplanned.sentence} />
            </p>
            {unplanned.rows.length > 0 ? (
              <ul className="mt-1.5">
                {unplanned.rows.map((row) => (
                  <li
                    key={row.id}
                    className="flex min-h-8.5 items-center justify-between gap-3 text-body-large text-on-surface"
                  >
                    <span className="min-w-0 wrap-anywhere">{row.name}</span>
                    <span className="num-ink">{row.amount}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </SpendingBar>
        </li>
      ) : null}
    </ul>
  );
}
