"use client";

import {
  accountHeroView,
  formatMoney,
  HOME_COPY,
  HOME_PAGES_COPY,
  type HomeAccount,
  type Id,
} from "@pocket/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

function AccountButton({
  account,
  pair,
  onOpen,
}: {
  account: HomeAccount;
  pair: boolean;
  onOpen: () => void;
}) {
  const view = accountHeroView(account);
  return (
    <button
      type="button"
      className={cx(
        "state-layer block w-full rounded-medium text-start focus-visible:-outline-offset-2 focus-visible:outline-on-brand",
        pair && "@min-[20rem]/pocket:pb-2",
      )}
      aria-description={view.hint}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span
        className={cx(
          "flex min-h-touch-target items-center pe-24 text-title-small wrap-anywhere @max-[13rem]/pocket:pe-0",
          pair && "@min-[20rem]/pocket:pe-52",
        )}
      >
        {account.name}
      </span>
      <span className="grid gap-x-3 text-body-medium text-brand-pencil @min-[15rem]/pocket:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[22rem]/pocket:grid-cols-2">
        <span className="self-end">{HOME_PAGES_COPY.balance}</span>
        <span className="text-amount-body num-ink text-on-brand wrap-anywhere whitespace-normal @min-[15rem]/pocket:row-start-2">
          <CrossFade
            quiet
            align="start"
            text={formatMoney(account.figures.balance, { centsMode: "always" })}
          />
        </span>
        <span className="self-end @max-[15rem]/pocket:mt-2">{view.label}</span>
        <span className="text-amount-body num-pencil wrap-anywhere whitespace-normal">
          <CrossFade quiet align="start" text={view.text} />
        </span>
      </span>
      {view.sentence ? (
        <span className="mt-1 flex items-center gap-1 text-label-large text-on-brand">
          <Icon name="warning" size={18} />
          {view.sentence}
        </span>
      ) : null}
    </button>
  );
}

/** Only the visible account is reachable. Keep it by id across reorders. */
export function HomePages({
  pages,
  onOpen,
  onRecap,
}: {
  pages: readonly HomeAccount[];
  onOpen: (id: Id) => void;
  onRecap: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const [selected, select] = useState(pages[0]?.id);
  const at = Math.max(
    0,
    pages.findIndex((page) => page.id === selected),
  );
  const order = pages.map((page) => page.id).join();
  const onIndex = (index: number) => select(pages[index]?.id ?? pages[0]?.id);
  // The dot follows the scroll; the page changes once it ends. A new height or
  // reach while it moves would snap it back to the page it left.
  const [near, setNear] = useState(at);
  const dot = Math.min(near, pages.length - 1);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pageOf = ({ scrollLeft, clientWidth }: HTMLElement) =>
    clientWidth === 0 ? at : Math.round(scrollLeft / clientWidth);

  // A long account name can wrap, especially at 200% zoom.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another page, another element
  useLayoutEffect(() => {
    const page = shown.current;
    if (!page) return;
    const read = () => setHeight(page.offsetHeight);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(page);
    return () => observer.disconnect();
  }, [at, order]);

  // Snap back to the same id after a resize or an edit in another tab.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-align when the pages move
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    clearTimeout(resting.current);
    const settle = () => {
      setNear(at);
      box.scrollTo({ left: at * box.clientWidth, behavior: "instant" });
    };
    settle();
    // The height transition also reports resizes. Re-aligning on those
    // frames would cancel a second swipe or keyboard navigation.
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      clearTimeout(resting.current);
      settle();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [at, order]);

  useEffect(() => () => clearTimeout(resting.current), []);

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
    <section
      aria-label={HOME_PAGES_COPY.pages}
      className="relative mt-2 w-full border-t border-on-brand/25 text-on-brand"
    >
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
            key={page.id}
            ref={i === at ? shown : undefined}
            inert={i !== at}
            className="w-full shrink-0 snap-start snap-always"
          >
            <AccountButton
              account={page}
              pair={pages.length === 2}
              onOpen={() => onOpen(page.id)}
            />
          </div>
        ))}
      </div>
      {pages.length > 1 ? (
        <div
          className={cx(
            "flex min-w-0 items-center justify-center",
            pages.length === 2 &&
              "@min-[20rem]/pocket:absolute @min-[20rem]/pocket:top-0 @min-[20rem]/pocket:end-22",
          )}
        >
          <button
            type="button"
            aria-label={HOME_PAGES_COPY.previous}
            disabled={dot === 0}
            onClick={() => go(dot - 1)}
            className="state-layer flex h-touch-target w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-on-brand disabled:opacity-40 @max-[8rem]/pocket:hidden"
          >
            <Icon name="chevron_left" size={20} />
          </button>
          <ul className="flex flex-wrap justify-center">
            {pages.map((page, i) => (
              <li key={page.id}>
                <button
                  type="button"
                  aria-label={`${page.name}, page ${i + 1} sur ${pages.length}`}
                  aria-current={i === dot ? "page" : undefined}
                  onClick={() => go(i)}
                  onKeyDown={(e) => {
                    const step =
                      e.key === "ArrowRight"
                        ? 1
                        : e.key === "ArrowLeft"
                          ? -1
                          : 0;
                    const to = i + step;
                    if (step === 0 || to < 0 || to >= pages.length) return;
                    e.preventDefault();
                    go(to);
                    const dots = e.currentTarget.closest("ul");
                    dots?.querySelectorAll("button")[to]?.focus();
                  }}
                  className="state-layer flex h-touch-target w-6 items-center justify-center rounded-full focus-visible:outline-on-brand"
                >
                  <span
                    className={cx(
                      "h-2 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-(--easing-spatial-fast)",
                      i === dot ? "w-4 bg-on-brand" : "w-2 bg-on-brand/50",
                    )}
                  />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            aria-label={HOME_PAGES_COPY.next}
            disabled={dot === pages.length - 1}
            onClick={() => go(dot + 1)}
            className="state-layer flex h-touch-target w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-on-brand disabled:opacity-40 @max-[8rem]/pocket:hidden"
          >
            <Icon name="chevron_right" size={20} />
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="state-layer flex min-h-touch-target items-center rounded-medium text-label-large focus-visible:outline-on-brand @min-[13rem]/pocket:absolute @min-[13rem]/pocket:top-0 @min-[13rem]/pocket:end-0 @max-[13rem]/pocket:ms-auto"
        aria-haspopup="dialog"
        aria-label={HOME_PAGES_COPY.pages}
        onClick={onRecap}
      >
        {HOME_COPY.accounts}
        <Icon name="chevron_right" size={18} />
      </button>
    </section>
  );
}
