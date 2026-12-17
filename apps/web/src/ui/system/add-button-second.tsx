"use client";

import { OBJECTS_COPY } from "@pocket/shared";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { holdControl } from "./add-button-hold";
import { Icon } from "./icon";

const within = (el: Element | null, x: number, y: number) => {
  const box = el?.getBoundingClientRect();
  return (
    !!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
  );
};

/**
 * _Tester un achat_, behind Add (pocket-objects § Second action,
 * `navigation.add.second-action`). A tap or a click on Add is untouched: no
 * delay, nothing to undo. It shows over the page, in the top layer: 20
 * above Add beside the dock, 22 after it on the rail and in the sidebar.
 */
export function SecondAction({
  side,
  addRef,
  onChoose,
  children,
}: {
  side: "above" | "end";
  addRef: RefObject<HTMLElement | null>;
  onChoose: () => void;
  /** The Add button. */
  children: ReactNode;
}) {
  const pill = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<false | "touch" | "other">(false);
  const [hot, setHot] = useState(false);
  const latest = useRef(onChoose);
  latest.current = onChoose;

  const [hold] = useState(() =>
    holdControl({
      hot: setHot,
      show: (next, touch) => {
        const el = pill.current;
        const add = addRef.current;
        if (!el || !add) return;
        if (next) {
          const box = add.getBoundingClientRect();
          const rem = Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          );
          const { style } = el;
          if (side === "end") {
            style.left = `${box.right + 1.375 * rem}px`;
            style.top = `${box.top + box.height / 2 - 1.625 * rem}px`;
          } else {
            style.right = `${document.documentElement.clientWidth - box.right}px`;
            style.bottom = `${window.innerHeight - box.top + 1.25 * rem}px`;
          }
          el.showPopover();
        } else el.hidePopover();
        setOpen(next ? (touch ? "touch" : "other") : false);
      },
      choose: () => {
        // Its sheet gives the focus back to Add.
        addRef.current?.focus({ preventScroll: true });
        latest.current();
      },
    }),
  );
  useEffect(() => hold.cancel, [hold]);

  // A held finger slides onto the action: the page must not scroll with it.
  useEffect(() => {
    const add = addRef.current;
    if (!add) return;
    const keep = (event: TouchEvent) => {
      if (hold.isHolding()) event.preventDefault();
    };
    const other = (event: globalThis.PointerEvent) =>
      hold.other(event.pointerId);
    add.addEventListener("touchmove", keep, { passive: false });
    window.addEventListener("pointerdown", other, true);
    return () => {
      add.removeEventListener("touchmove", keep);
      window.removeEventListener("pointerdown", other, true);
    };
  }, [addRef, hold]);

  // Put away: Escape (back on Add), Back, a tap elsewhere (which does only that).
  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node &&
      (pill.current?.contains(target) || addRef.current?.contains(target));
    const onClick = (event: globalThis.MouseEvent) => {
      if (inside(event.target)) return;
      if (open === "touch") {
        event.preventDefault();
        event.stopPropagation();
      }
      hold.close();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pill.current?.contains(document.activeElement))
        addRef.current?.focus({ preventScroll: true });
      hold.close();
    };
    const onResize = () => hold.close();
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    // Android's Back: where the browser has close watchers.
    const Watcher = (
      window as { CloseWatcher?: new () => EventTarget & { destroy(): void } }
    ).CloseWatcher;
    const watcher = open === "touch" && Watcher ? new Watcher() : null;
    watcher?.addEventListener("close", onResize);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      watcher?.destroy();
    };
  }, [open, addRef, hold]);

  const onAdd = (target: EventTarget) =>
    target instanceof Node && addRef.current?.contains(target);
  const point = (event: PointerEvent) => ({
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  });
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the events of Add and of the action it shows; both are buttons
    <div
      className="contents"
      data-second-open={open || undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") hold.enter();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") hold.leave();
      }}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse" && onAdd(event.target))
          hold.down(point(event));
      }}
      onPointerMove={(event) =>
        hold.move(
          point(event),
          within(pill.current, event.clientX, event.clientY),
        )
      }
      onPointerUp={(event) => {
        const { clientX: x, clientY: y } = event;
        hold.up(
          event.pointerId,
          within(pill.current, x, y)
            ? "second"
            : within(addRef.current, x, y)
              ? "add"
              : "away",
        );
      }}
      onPointerCancel={() => hold.cancel()}
      onContextMenu={(event) => {
        // The long press is ours; a mouse's right click is the browser's.
        if (hold.isHolding() || open === "touch") event.preventDefault();
      }}
      onClickCapture={(event: MouseEvent) => {
        // The lift that ends the hold isn't a tap on Add (a key's click has no detail).
        if (!onAdd(event.target)) return;
        if (hold.endsHold() && event.detail !== 0) {
          event.preventDefault();
          event.stopPropagation();
        } else hold.close();
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "ArrowUp" || !onAdd(event.target)) return;
        event.preventDefault();
        hold.open();
        pill.current?.focus({ preventScroll: true });
      }}
      onBlur={(event) => {
        const to = event.relatedTarget;
        if (to instanceof Node && !event.currentTarget.contains(to))
          hold.close();
      }}
    >
      {side === "above" ? (
        <span
          aria-hidden
          data-on={open === "touch" || undefined}
          className="obj-veil touch-none"
        />
      ) : null}
      {children}
      <button
        ref={pill}
        type="button"
        popover="manual"
        data-second-action=""
        data-side={side}
        data-hot={hot || undefined}
        className="obj-second py-3 ps-4 pe-5 text-start text-[1rem]/[1.5rem] font-(--text-headline-small--font-weight)"
        onClick={() => {
          hold.close();
          addRef.current?.focus({ preventScroll: true });
          onChoose();
        }}
      >
        <span className="flex items-center gap-2.5">
          <Icon name="shopping_bag" className="[--icon-size:1.375rem]!" />
          {OBJECTS_COPY.test}
        </span>
      </button>
    </div>
  );
}
