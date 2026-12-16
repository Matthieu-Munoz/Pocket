"use client";

import { HOME_PAGES_COPY, type RecapRow } from "@pocket/shared";
import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { accountHref } from "@/ui/accounts/accounts-view";
import { MoneyInText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";

export type HomePage = { key: string; name: string; content: ReactNode };

/**
 * The hero card as pages (home.md § Account pages): the main account, the
 * starred ones, the recap. A scroller that snaps on each page, so a swipe, a
 * trackpad and the dots all move it; the arrows from 600px. Only the page
 * shown can be reached, and the pages take its height.
 */
export function HomePages({
  pages,
  index,
  onIndex,
}: {
  pages: readonly HomePage[];
  index: number;
  onIndex: (index: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const at = Math.min(index, pages.length - 1);
  // The dot follows the scroll; the page changes once it ends. A new height or
  // reach while it moves would snap it back to the page it left.
  const [near, setNear] = useState(at);
  const dot = Math.min(near, pages.length - 1);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pageOf = ({ scrollLeft, clientWidth }: HTMLElement) =>
    clientWidth === 0 ? at : Math.round(scrollLeft / clientWidth);

  // The page shown gives the height: the recap is the tallest, and the lines
  // under an account's page shouldn't start below it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another page, another element
  useLayoutEffect(() => {
    const page = shown.current;
    if (!page) return;
    const read = () => setHeight(page.offsetHeight);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(page);
    return () => observer.disconnect();
  }, [at, pages.length]);

  // A narrower or wider card, or an account gone: still on the same page.
  const current = useRef(at);
  useLayoutEffect(() => {
    current.current = at;
  }, [at]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a resize or another count moves it
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const settle = () => {
      box.scrollTo({
        left: current.current * box.clientWidth,
        behavior: "instant",
      });
    };
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [pages.length]);

  // Gone (another month shown): back on the main account the next time.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on leaving only
  useEffect(
    () => () => {
      clearTimeout(resting.current);
      onIndex(0);
    },
    [],
  );

  const go = (to: number) => {
    const box = scroller.current;
    if (!box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({
      left: to * box.clientWidth,
      behavior: still ? "instant" : "smooth",
    });
  };

  return (
    <section aria-label={HOME_PAGES_COPY.pages}>
      <div
        ref={scroller}
        data-testid="home-pages"
        onScroll={(e) => {
          const box = e.currentTarget;
          setNear(pageOf(box));
          // Browsers with no `scrollend`.
          if ("onscrollend" in window) return;
          clearTimeout(resting.current);
          resting.current = setTimeout(() => onIndex(pageOf(box)), 150);
        }}
        onScrollEnd={(e) => onIndex(pageOf(e.currentTarget))}
        style={{ height }}
        className="flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] motion-safe:transition-[height] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default [&::-webkit-scrollbar]:hidden"
      >
        {pages.map((page, i) => (
          <div
            key={page.key}
            ref={i === at ? shown : undefined}
            inert={i !== at}
            className="w-full shrink-0 snap-start snap-always"
          >
            {page.content}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center">
        <IconButton
          icon="chevron_left"
          label={HOME_PAGES_COPY.previous}
          disabled={dot === 0}
          onClick={() => go(dot - 1)}
          className="max-medium:hidden"
        />
        <ul className="flex flex-wrap justify-center">
          {pages.map((page, i) => (
            <li key={page.key}>
              <button
                type="button"
                aria-label={`${page.name}, page ${i + 1} sur ${pages.length}`}
                aria-current={i === dot ? "page" : undefined}
                onClick={() => go(i)}
                onKeyDown={(e) => {
                  const step =
                    e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                  const to = i + step;
                  if (step === 0 || to < 0 || to >= pages.length) return;
                  e.preventDefault();
                  go(to);
                  const dots = e.currentTarget.closest("ul");
                  dots?.querySelectorAll("button")[to]?.focus();
                }}
                className="state-layer flex h-touch-target w-8 items-center justify-center rounded-full"
              >
                <span
                  className={cx(
                    "h-2 rounded-full transition-[width] motion-reduce:transition-none",
                    i === dot ? "w-5 bg-primary" : "w-2 bg-outline",
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
        <IconButton
          icon="chevron_right"
          label={HOME_PAGES_COPY.next}
          disabled={dot === pages.length - 1}
          onClick={() => go(dot + 1)}
          className="max-medium:hidden"
        />
      </div>
    </section>
  );
}

/** The recap's rows, on the hero card: what is left on each everyday account. */
export function RecapRows({ rows }: { rows: readonly RecapRow[] }) {
  return (
    <div className="mt-4 w-full border-t border-on-brand/24 pt-3 text-start">
      <h3 className="text-label-large text-brand-pencil">
        {HOME_PAGES_COPY.recapRows}
      </h3>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              href={accountHref(row.id)}
              className="state-layer -mx-2 flex min-h-touch-target flex-wrap items-center gap-x-4 rounded-medium px-2 text-on-brand focus-visible:outline-2 focus-visible:outline-on-brand"
            >
              <span className="sr-only">{row.spoken}</span>
              <span aria-hidden className="min-w-0 flex-1 text-body-large">
                {row.name}
              </span>
              <span
                aria-hidden
                className="num-ink ms-auto whitespace-nowrap text-amount-body"
              >
                <MoneyInText text={row.text} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
