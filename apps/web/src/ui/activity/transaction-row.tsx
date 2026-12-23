"use client";
import { activityAmountMatches, activityHighlights } from "@pocket/shared";
import {
  type KeyboardEvent,
  type MouseEvent,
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
import { reducedMotion } from "@/ui/system/web-motion";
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
  /** A right click, a hold or the keyboard's menu key: the operation's menu. */
  onContextMenu?: (event: MouseEvent<HTMLDivElement>) => void;
  /** Cmd or Ctrl and a click, or the middle button: its page in a new tab. */
  onOpenTab?: () => void;
  /** Settles once the row is deleted, or kept after a refused write. */
  onDelete?: () => void | Promise<void>;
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
  onContextMenu,
  onOpenTab,
  onDelete,
}: TransactionRowProps) {
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const dragged = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  // Swiped past the threshold: it leaves from where it was let go.
  const leaving = useRef(false);
  const cancel = () => {
    controller.current?.abort();
    start.current = null;
    if (leaving.current) return;
    setDrag(0);
    if (!drag) setAway(false);
  };
  const remove = async () => {
    leaving.current = true;
    try {
      await onDelete?.();
    } finally {
      leaving.current = false;
      setDrag(0);
    }
  };
  const [drag, setDrag] = useState(0);
  // The bin stays behind the row until it is home again.
  const [away, setAway] = useState(false);
  const far = drag <= -96;
  const filled = selected || marked;
  const amountHit =
    query !== "" && activityAmountMatches(view.amount.cents, query);
  return (
    <div role="none" className="-mx-2 relative overflow-clip rounded-small">
      {drag < 0 || away ? (
        <span
          aria-hidden
          className={cx(
            "absolute inset-0 flex items-center justify-end pe-4 text-primary transition-colors duration-(--duration-effects-fast) ease-effects-fast",
            far ? "bg-primary-container" : "bg-surface-container-high",
          )}
        >
          <Icon
            name="delete"
            className={cx(
              "motion-safe:transition-[scale] motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-spatial-fast",
              far && "scale-(--scale-swipe-threshold)",
            )}
          />
        </span>
      ) : null}
      <div
        ref={ref}
        id={id}
        role="option"
        aria-selected={selected}
        aria-keyshortcuts="Delete Backspace"
        tabIndex={tabIndex}
        onClick={(event) => {
          if (dragged.current && event.detail) return;
          if (onOpenTab && (event.metaKey || event.ctrlKey)) onOpenTab();
          else onClick?.();
        }}
        onContextMenu={onContextMenu}
        // The middle button would start the page's scrolling.
        onMouseDown={(event) => {
          if (onOpenTab && event.button === 1) event.preventDefault();
        }}
        onAuxClick={(event) => {
          if (event.button === 1) onOpenTab?.();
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
          // Reduced motion, it is home at once: no way back to wait for.
          setAway(x < 0 && !reducedMotion());
        }}
        onPointerUp={(e) => {
          const p = start.current;
          if (!p || p.pointer !== e.pointerId) return;
          if (dragged.current && e.clientX - p.x < -96) void remove();
          cancel();
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={(e) => {
          // A finger is held by what it landed on first: that one losing it
          // to the row is the swipe starting, not ending.
          if (e.target === e.currentTarget) cancel();
        }}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && e.propertyName === "translate")
            setAway(false);
        }}
        style={drag ? { translate: `${drag}px` } : undefined}
        className={cx(
          "state-layer relative flex min-h-touch-target touch-pan-y touch-pinch-zoom cursor-pointer items-center gap-x-3 rounded-small px-2 py-1.75 text-start select-none max-slim:flex-wrap focus-inset",
          "transition-colors duration-(--duration-effects-slow) ease-effects-slow",
          // The way home; under the finger it follows at once.
          !drag &&
            "motion-safe:[transition:background-color_var(--duration-effects-slow)_var(--easing-effects-slow),translate_var(--duration-standard-spatial-fast)_var(--easing-standard-spatial-fast)]",
          filled
            ? "bg-primary-container text-on-primary-container"
            : "bg-surface text-on-surface",
        )}
      >
        <span aria-hidden className="contents">
          <Tile avatar={view.avatar} />
          <span className="min-w-0 flex-1 wrap-anywhere max-slim:basis-[calc(100%-3.5rem)]">
            <span className="block text-object-name">
              <Highlighted text={view.primary} query={query} />
            </span>
            {view.secondary.length ? (
              <span
                className={cx(
                  "block text-object-detail",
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
              "ms-auto max-w-full max-narrow:whitespace-normal max-narrow:wrap-break-word font-semibold!",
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
