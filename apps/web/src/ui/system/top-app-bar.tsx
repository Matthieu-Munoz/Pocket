import type { ReactNode } from "react";
import { cx } from "./cx";

export type TopAppBarProps = {
  title?: string;
  /** The navigation icon slot: `arrow_back`, `close`, or the month switcher's chevron. */
  navigation?: ReactNode;
  /** Up to two action icon buttons (more go in a `more_vert` Menu). */
  actions?: ReactNode;
  /** Replaces the title (Home's month switcher). */
  titleSlot?: ReactNode;
  className?: string;
};

/**
 * Compact: the 64px small top app bar, sticky, `surfaceContainer` once the
 * page scrolls under it. Medium and up: no bar; the page title
 * (`headlineLarge`) with the actions end-aligned on its line
 * (system-components § Top app bars).
 */
export function TopAppBar({
  title,
  navigation,
  actions,
  titleSlot,
  className,
}: TopAppBarProps) {
  return (
    <header className={cx("contents", className)}>
      <div className="app-bar-scrolled sticky top-0 z-30 flex h-top-app-bar-small items-center gap-1 bg-surface px-1 min-[600px]:hidden">
        {navigation ? <div className="shrink-0">{navigation}</div> : null}
        <div className={cx("min-w-0 flex-1", !navigation && "ps-3")}>
          {titleSlot ?? (
            <h1 className="truncate text-title-large text-on-surface">
              {title}
            </h1>
          )}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center">{actions}</div>
        ) : null}
      </div>
      <div className="hidden items-center gap-2 pt-10 pb-6 min-[600px]:flex">
        {navigation ? <div className="shrink-0">{navigation}</div> : null}
        <div className="min-w-0 flex-1">
          {titleSlot ?? (
            <h1 className="text-headline-large text-on-surface">{title}</h1>
          )}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
