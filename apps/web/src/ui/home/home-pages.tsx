"use client";

import {
  accountHeroView,
  formatMoney,
  HOME_PAGES_COPY,
  type HomeAccount,
  type Id,
} from "@pocket/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";

function AccountButton({
  account,
  onOpen,
}: {
  account: HomeAccount;
  onOpen: () => void;
}) {
  const view = accountHeroView(account);
  return (
    <button
      type="button"
      className="state-layer flex w-full flex-col gap-1 rounded-medium px-3 py-2 text-start focus-visible:-outline-offset-2"
      aria-description={view.hint}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span className="flex w-full items-center justify-between gap-2 text-title-medium">
        <span className="min-w-0 wrap-anywhere">{account.name}</span>
        <Icon
          name="chevron_right"
          size={20}
          className="text-on-surface-variant"
        />
      </span>
      <span className="flex w-full flex-wrap gap-x-4 gap-y-1">
        <span className="flex flex-1 flex-col">
          <span className="text-body-medium text-on-surface-variant">
            {HOME_PAGES_COPY.balance}
          </span>
          <span className="text-amount-body num-ink whitespace-nowrap">
            <CrossFade
              quiet
              text={formatMoney(account.figures.balance, {
                centsMode: "always",
              })}
            />
          </span>
        </span>
        <span className="flex flex-1 flex-col">
          <span className="text-body-medium text-on-surface-variant">
            {view.label}
          </span>
          <span className="text-amount-body num-pencil whitespace-nowrap">
            <CrossFade quiet text={view.text} />
          </span>
        </span>
      </span>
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
    const observer = new ResizeObserver(settle);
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
      className="rounded-large bg-surface-container px-1 pt-1 pb-1 text-on-surface"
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
            <AccountButton account={page} onOpen={() => onOpen(page.id)} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 px-1">
        {pages.length > 1 ? (
          <div className="flex min-w-0 items-center justify-center">
            <IconButton
              icon="chevron_left"
              label={HOME_PAGES_COPY.previous}
              disabled={dot === 0}
              onClick={() => go(dot - 1)}
              className="max-[18.75rem]:hidden"
            />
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
              className="max-[18.75rem]:hidden"
            />
          </div>
        ) : null}
        <Button
          className="ms-auto"
          variant="text"
          aria-haspopup="dialog"
          onClick={onRecap}
        >
          Voir tous les comptes
        </Button>
      </div>
    </section>
  );
}
