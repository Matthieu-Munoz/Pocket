"use client";

import { OBJECTS_COPY, pageLabel } from "@pocket/shared";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cx } from "@/ui/system/cx";
import { draggedTo, keyPage, pageAt } from "./pager-logic";

/** `future`: outlined in pencil; `past`: the night pocket. */
export type PocketLook = "current" | "future" | "past";

export type PocketPage = {
  id: string;
  /** _Comptes_: what its dot is called. */
  name: string;
  /** Any content: its text starts 20 from the edge (`px-pocket-inset`). */
  content: ReactNode;
};

/**
 * The screen's one container for money (pocket-objects § Pocket with
 * pages): the slips behind its mouth, up to three pages of one height, the
 * dots in its arc. Blank blue has no handler of its own: the row scrolls
 * natively under a finger, and a mouse drags it. The page left can't be
 * focused or read. With one page there are no dots; their place may hold
 * a `line`. Opens on its first page every time.
 */
export function Pocket({
  look = "current",
  slips,
  pages,
  line,
  className,
  dynamic = false,
}: {
  look?: PocketLook;
  /** The `SlipStack`, behind the mouth. */
  slips?: ReactNode;
  pages: readonly PocketPage[];
  /** One page only: text where the dots would be (Comptes' total). */
  line?: ReactNode;
  className?: string;
  /** Keep the first page mounted while a filter removes the second. */
  dynamic?: boolean;
}) {
  const [first] = pages;
  return (
    <div className={cx("obj-pocket", className)}>
      {slips}
      <div className="obj-front" data-look={look}>
        {dynamic || pages.length > 1 ? (
          <Pages pages={pages} />
        ) : (
          <>
            {first?.content}
            {line ? (
              <div className="-mb-9.5 flex min-h-11 items-center justify-center px-12 text-center text-body-medium">
                {line}
              </div>
            ) : (
              <DotsRoom />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Where the dots would be (D16.2): a pocket without them keeps their room,
 * so its last row stays as far from the arc as on a pocket with pages.
 */
function DotsRoom() {
  return <div aria-hidden data-dots-room="" className="-mb-9.5 h-11" />;
}

function Pages({ pages }: { pages: readonly PocketPage[] }) {
  const row = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  // The page a dot or a key asked for, while the row is on its way to it:
  // the pages it passes aren't chosen.
  const going = useRef<number | null>(null);
  const dragged = useRef(false);
  const [shown, setShown] = useState(0);
  const [said, setSaid] = useState("");
  const page = Math.min(shown, pages.length - 1);

  const show = (next: number) => {
    const target = pages[next];
    if (next === page || !target) return;
    setShown(next);
    setSaid(pageLabel(target.name, next + 1, pages.length));
  };
  const goTo = (next: number) => {
    const el = row.current;
    if (!el) return;
    going.current = next;
    show(next);
    el.scrollTo({
      left: next * el.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
  const settle = () => {
    const el = row.current;
    if (!el) return;
    const at = pageAt(el.scrollLeft, el.clientWidth, pages.length);
    if (going.current !== null) {
      if (Math.abs(el.scrollLeft - going.current * el.clientWidth) < 2)
        going.current = null;
      return;
    }
    show(at);
  };
  // A new finger, wheel or drag takes the row where it is.
  const take = () => {
    going.current = null;
  };

  // The pocket got wider or narrower: its page stays the one shown. Nothing
  // else may scroll the row while a finger holds it: not a page that became
  // the one shown, nor a pocket that only grew taller.
  useLayoutEffect(() => {
    if (pages.length !== 1) return;
    going.current = null;
    setShown(0);
    setSaid("");
  }, [pages.length]);
  const current = useRef(page);
  useEffect(() => {
    current.current = page;
  }, [page]);
  // The first page every time the screen opens. Next keeps a left screen
  // mounted and hidden, its effects cleaned up; shown again, the browser has
  // put its row back at the start, and the rest must say the same.
  useLayoutEffect(() => {
    const first = () => {
      going.current = null;
      current.current = 0;
      setShown(0);
      setSaid("");
      row.current?.scrollTo({ left: 0, behavior: "instant" });
    };
    first();
    return first;
  }, []);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      el.scrollTo({ left: current.current * width, behavior: "instant" });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);
  const onPointerDown = (event: PointerEvent) => {
    take();
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const from = event.clientX;
    const up = (e: globalThis.PointerEvent) => {
      stopDrag.current?.();
      const next = draggedTo(e.clientX - from, page, pages.length);
      if (Math.abs(e.clientX - from) <= 50) return;
      // The click that ends a drag opens nothing.
      dragged.current = true;
      setTimeout(() => {
        dragged.current = false;
      });
      if (next !== page) goTo(next);
    };
    stopDrag.current = () => window.removeEventListener("pointerup", up);
    window.addEventListener("pointerup", up);
  };
  const onClickCapture = (event: MouseEvent) => {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const next = keyPage(event.key, page, pages.length);
    if (next === null) return;
    event.preventDefault();
    goTo(next);
    dots.current
      ?.querySelectorAll<HTMLElement>("button")
      [next]?.focus({ preventScroll: true });
  };

  return (
    <>
      <div
        ref={row}
        tabIndex={-1}
        data-pocket-pages=""
        className="obj-pages pointer-fine:select-none"
        onScroll={settle}
        onWheel={take}
        onPointerDown={onPointerDown}
        onClickCapture={onClickCapture}
      >
        {pages.map(({ id, content }, i) => (
          <div key={id} inert={i !== page}>
            {content}
          </div>
        ))}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a group of dots, not of fields */}
      <div
        hidden={pages.length === 1}
        ref={dots}
        role="group"
        aria-label={OBJECTS_COPY.pages}
        className="relative -mb-9.5 flex hidden:hidden h-11 items-center justify-center"
        onKeyDown={onKeyDown}
      >
        {pages.map(({ id, name }, i) => (
          <button
            key={id}
            type="button"
            aria-label={pageLabel(name, i + 1, pages.length)}
            aria-current={i === page ? "true" : undefined}
            className="obj-dot touch-target grid h-11 w-10 place-items-center rounded-medium focus-visible:-outline-offset-6"
            onClick={() => goTo(i)}
          />
        ))}
      </div>
      {pages.length === 1 ? <DotsRoom /> : null}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </>
  );
}
