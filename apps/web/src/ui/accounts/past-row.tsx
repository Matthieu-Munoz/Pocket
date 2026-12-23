"use client";
import type { ComptesSelection, Id } from "@pocket/shared";
import Link from "next/link";
import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useOperationMenu } from "@/ui/activity/use-operation-menu";
import { useRun } from "@/ui/plan/local-data";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { reducedMotion } from "@/ui/system/web-motion";
import { accountActivity } from "./comptes-links";
import { useLatestState, useSaid } from "./comptes-write";

/** As Activité's rows: past this, letting go deletes. */
const AWAY = -96;
const SLOP = 8;

export type PastRows = {
  subject: ComptesSelection;
  /** The operation's menu, at the pointer or under the row. */
  open: (id: Id, event: MouseEvent<HTMLElement>) => void;
  /** Settles once it is deleted, or kept after a refused write. */
  remove: (id: Id) => Promise<void>;
};

/**
 * A page's past operations: right click (or a hold, or the menu key) for the
 * operation's menu, Delete or a swipe to take one out, with _Annuler_. All of
 * it is on the operation's own page too, behind its ⋮.
 */
export function usePastRows(subject: ComptesSelection): {
  rows: PastRows;
  menu: ReactNode;
} {
  const run = useRun();
  const state = useLatestState();
  const bar = useSnackbar();
  const said = useSaid();
  const deleting = useRef(new Set<Id>());
  const remove = async (id: Id) => {
    const tx = state().get("transaction", id);
    if (!tx || deleting.current.has(id)) return;
    deleting.current.add(id);
    // The focus of a row that goes passes to the next one, or the one above.
    const row = document.querySelector(`[data-past="${id}"]`);
    const item = row?.closest("li");
    const next = (
      item?.nextElementSibling ?? item?.previousElementSibling
    )?.querySelector<HTMLElement>("[data-past]");
    const focused = row === document.activeElement;
    try {
      await run<"transaction.delete">({ type: "transaction.delete", id });
      if (focused) next?.focus({ preventScroll: true });
      said(
        tx.type === "expense" ? "Dépense supprimée" : "Opération supprimée",
        () => run<"transaction.restore">({ type: "transaction.restore", id }),
      );
    } catch (e) {
      bar.show(apiErrorMessage(e));
    } finally {
      deleting.current.delete(id);
    }
  };
  const { open, menu } = useOperationMenu({
    hide: subject.id,
    onDelete: (tx) => remove(tx.id),
  });
  return { rows: { subject, open, remove }, menu };
}

export function PastRow({
  id,
  className,
  rows: { subject, open, remove },
  children,
}: {
  id: Id;
  className: string;
  rows: PastRows;
  children: ReactNode;
}) {
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const dragged = useRef(false);
  const leaving = useRef(false);
  const listeners = useRef<AbortController | null>(null);
  useEffect(() => () => listeners.current?.abort(), []);
  const [drag, setDrag] = useState(0);
  // The bin stays behind the row until it is home again.
  const [away, setAway] = useState(false);
  const cancel = () => {
    listeners.current?.abort();
    start.current = null;
    if (leaving.current) return;
    setDrag(0);
    if (!drag) setAway(false);
  };
  const take = async () => {
    leaving.current = true;
    await remove(id);
    leaving.current = false;
    setDrag(0);
  };
  const far = drag <= AWAY;
  const swiped = drag < 0 || away;
  return (
    <div className="relative overflow-x-clip">
      {swiped ? (
        <span
          aria-hidden
          className={cx(
            "absolute inset-0 flex items-center justify-end rounded-small pe-4 text-primary transition-colors duration-(--duration-effects-fast) ease-effects-fast",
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
      <Link
        href={accountActivity(subject, id)}
        data-past={id}
        aria-keyshortcuts="Delete Backspace"
        draggable={false}
        className={cx(
          className,
          "state-layer touch-pan-y touch-pinch-zoom",
          swiped && "bg-surface select-none",
          !drag &&
            "motion-safe:transition-[translate] motion-safe:duration-(--duration-standard-spatial-fast) motion-safe:ease-(--easing-standard-spatial-fast)",
        )}
        style={drag ? { translate: `${drag}px` } : undefined}
        onClick={(e) => {
          if (dragged.current && e.detail) e.preventDefault();
        }}
        onContextMenu={(e) => {
          cancel();
          open(id, e);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          e.preventDefault();
          // Held, it would go on with the row the focus moves to.
          if (e.repeat) return;
          void remove(id);
        }}
        onPointerDown={(e) => {
          dragged.current = false;
          if (!e.isPrimary) return cancel();
          // A mouse has the right click and the key; beside its list (from
          // 1200px) the pane doesn't swipe either.
          if (
            e.pointerType === "mouse" ||
            leaving.current ||
            matchMedia("(min-width: 75rem)").matches
          )
            return;
          start.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
          listeners.current?.abort();
          listeners.current = new AbortController();
          const { signal } = listeners.current;
          // A second finger anywhere ends it.
          window.addEventListener("pointerdown", cancel, {
            capture: true,
            once: true,
            signal,
          });
          window.addEventListener("blur", cancel, { once: true, signal });
        }}
        onPointerMove={(e) => {
          const from = start.current;
          if (from?.pointer !== e.pointerId) return;
          const x = e.clientX - from.x;
          const y = e.clientY - from.y;
          if (!dragged.current) {
            if (Math.max(Math.abs(x), Math.abs(y)) < SLOP) return;
            if (x >= 0 || Math.abs(y) >= -x) return cancel();
            dragged.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDrag(Math.min(0, x));
          // Reduced motion, it is home at once: no way back to wait for.
          setAway(x < 0 && !reducedMotion());
        }}
        onPointerUp={(e) => {
          const from = start.current;
          if (from?.pointer !== e.pointerId) return;
          if (dragged.current && e.clientX - from.x < AWAY) void take();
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
      >
        {children}
      </Link>
    </div>
  );
}
