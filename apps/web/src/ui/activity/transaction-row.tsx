"use client";
import { activityAmountMatches, activityHighlights } from "@pocket/shared";
import {
  type KeyboardEvent,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import { Emoji } from "@/ui/emoji/emoji";
import { groupVars, iconOf } from "@/ui/objects/look";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { RowAvatar, RowView } from "./rows";

const MARK = "rounded-[0.125rem] bg-highlight font-medium text-on-highlight";
export function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  return activityHighlights(text, query).map((part, i) =>
    part.match ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: ordered pieces of one string
      <mark key={i} className={MARK}>
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

function Tile({ avatar }: { avatar: RowAvatar }) {
  const group = avatar.kind === "group";
  const unplanned = avatar.kind === "unplanned";
  const icon = group
    ? iconOf(avatar.icon)
    : unplanned
      ? "more_horiz"
      : avatar.kind === "transfer"
        ? "swap_horiz"
        : avatar.kind === "adjustment"
          ? "tune"
          : "history";
  return (
    <span
      style={group ? groupVars(avatar.color) : undefined}
      className={cx(
        "grid h-10 w-11 shrink-0 place-items-center rounded-s-small rounded-tr-extra-small",
        group
          ? "bg-(--fill) text-(--on-fill) [clip-path:polygon(0_0,100%_0,92%_100%,0_100%)]"
          : unplanned
            ? "rounded-small border border-dashed border-pencil-line text-pencil"
            : "bg-surface-container-high text-pencil",
      )}
    >
      {unplanned && avatar.emoji ? (
        <Emoji emoji={avatar.emoji} size={22} />
      ) : (
        <Icon name={icon} size={20} />
      )}
    </span>
  );
}
export type TransactionRowProps = {
  view: RowView;
  query?: string;
  id?: string;
  selected?: boolean;
  marked?: boolean;
  tabIndex?: number;
  ref?: Ref<HTMLDivElement>;
  onClick?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
  onDelete?: () => void;
};

export function TransactionRow({
  view,
  query = "",
  id,
  selected = false,
  marked = false,
  tabIndex = -1,
  ref,
  onClick,
  onKeyDown,
  onFocus,
  onDelete,
}: TransactionRowProps) {
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const dragged = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const cancel = () => {
    controller.current?.abort();
    start.current = null;
    setDrag(0);
  };
  const [drag, setDrag] = useState(0);
  const filled = selected || marked;
  const amountHit =
    query !== "" && activityAmountMatches(view.amount.cents, query);
  return (
    <div role="none" className="-mx-2 relative overflow-clip rounded-small">
      {drag < 0 ? (
        <span
          aria-hidden
          className={cx(
            "absolute inset-0 flex items-center justify-end pe-4 text-primary",
            drag <= -96 ? "bg-primary-container" : "bg-surface-container-high",
          )}
        >
          <Icon name="delete" />
        </span>
      ) : null}
      <div
        ref={ref}
        id={id}
        role="option"
        aria-selected={selected}
        aria-keyshortcuts="Delete"
        tabIndex={tabIndex}
        onClick={(event) => {
          if (!dragged.current || !event.detail) onClick?.();
        }}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          if (!e.isPrimary) {
            cancel();
            return;
          }
          dragged.current = false;
          if (
            e.button !== 0 ||
            !onDelete ||
            matchMedia("(min-width: 75rem)").matches
          )
            return;
          start.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
          const guard = new AbortController();
          controller.current?.abort();
          controller.current = guard;
          // Cancel if a second finger lands anywhere, including over a
          // different row. Pointer capture alone cannot see that touch.
          window.addEventListener("pointerdown", cancel, {
            capture: true,
            once: true,
            signal: guard.signal,
          });
          window.addEventListener("pointerup", cancel, {
            once: true,
            signal: guard.signal,
          });
          window.addEventListener("blur", cancel, {
            once: true,
            signal: guard.signal,
          });
        }}
        onPointerMove={(e) => {
          const p = start.current;
          if (!p || p.pointer !== e.pointerId) return;
          const x = e.clientX - p.x,
            y = e.clientY - p.y;
          if (!dragged.current) {
            if (Math.max(Math.abs(x), Math.abs(y)) < 8) return;
            if (x >= 0 || Math.abs(y) >= -x) {
              cancel();
              return;
            }
            dragged.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDrag(Math.min(0, x));
        }}
        onPointerUp={(e) => {
          const p = start.current;
          if (!p || p.pointer !== e.pointerId) return;
          cancel();
          if (dragged.current && e.clientX - p.x < -96) onDelete?.();
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        style={drag ? { transform: `translateX(${drag}px)` } : undefined}
        className={cx(
          "state-layer relative flex min-h-touch-target touch-pan-y touch-pinch-zoom cursor-pointer items-center gap-x-3 rounded-small px-2 py-1.75 text-start outline-none select-none max-[21rem]:flex-wrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
          !drag &&
            "motion-safe:transition-[background-color,transform] motion-safe:duration-(--duration-effects-slow) motion-safe:ease-effects-slow",
          filled
            ? "bg-primary-container text-on-primary-container"
            : "bg-surface text-on-surface",
        )}
      >
        <span aria-hidden className="contents">
          <Tile avatar={view.avatar} />
          <span className="min-w-0 flex-1 wrap-anywhere max-[21rem]:basis-[calc(100%-3.5rem)]">
            <span className="block text-[1rem]/[1.3125rem] font-medium">
              <Highlighted text={view.primary} query={query} />
            </span>
            {view.secondary.length ? (
              <span
                className={cx(
                  "block text-[0.875rem]/[1.125rem]",
                  !filled && "text-pencil",
                )}
                data-meta=""
              >
                <Highlighted
                  text={view.secondary.map((s) => s.text).join(", ")}
                  query={query}
                />
              </span>
            ) : null}
          </span>
          <MoneyText
            cents={view.amount.cents}
            sign={view.amount.sign}
            inRow
            className={cx(
              "ms-auto max-w-full wrap-anywhere font-semibold!",
              amountHit
                ? MARK
                : filled
                  ? "text-on-primary-container!"
                  : view.amount.neutral && "text-pencil!",
            )}
          />
        </span>
        <span className="sr-only">{view.label}</span>
      </div>
    </div>
  );
}
