import { splitTitleSwipe } from "@pocket/shared";
import type { ReactNode } from "react";
import { AppBarFlag } from "./app-bar-flag";
import { cx } from "./cx";
import { TOOLTIPS_END } from "./tooltip";

export type TopAppBarProps = {
  title?: string;
  /** The navigation icon slot: `arrow_back`, `close`, or the month switcher's chevron. */
  navigation?: ReactNode;
  /** Up to two action icon buttons (more go in a `more_vert` Menu). */
  actions?: ReactNode;
  /** Replaces the title (Home's month switcher). */
  titleSlot?: ReactNode;
  /** A top-level destination: the title's first word gets the highlighter swipe (_À venir_ whole: never a lone letter). */
  topLevel?: boolean;
  className?: string;
};

/** The title, its first word swiped with the highlighter on top-level screens. */
function Title({
  title = "",
  topLevel,
}: {
  title?: string;
  topLevel: boolean;
}) {
  if (!topLevel) return title;
  const [first, rest] = splitTitleSwipe(title);
  return (
    <>
      <span className="title-swipe">{first}</span>
      {rest}
    </>
  );
}

/**
 * Compact: the 64px small top app bar, sticky, fading to `surfaceContainer`
 * once the page scrolls under it (`.app-bar-scrolled`). Medium and up: no bar; the page title
 * (`headlineLarge`) with the actions end-aligned on its line
 * (system-components § Top app bars). On top-level screens the title's first
 * word is marked with the highlighter (rebrand § Surligneur).
 */
export function TopAppBar({
  title,
  navigation,
  actions,
  titleSlot,
  topLevel = false,
  className,
}: TopAppBarProps) {
  return (
    <header className={cx("contents", className)}>
      <div className="app-bar-scrolled sticky top-0 z-30 flex h-top-app-bar-small items-center gap-1 bg-surface px-1 medium:hidden">
        <AppBarFlag />
        {/* Navigation in onSurface (actions stay onSurfaceVariant); the
            title starts at 56px after it. */}
        {navigation ? (
          <div className="shrink-0 me-2 *:text-on-surface">{navigation}</div>
        ) : null}
        <div className={cx("min-w-0 flex-1", !navigation && "ps-3")}>
          {titleSlot ?? (
            <h1 className="truncate text-title-large text-on-surface">
              <Title title={title} topLevel={topLevel} />
            </h1>
          )}
        </div>
        {actions ? (
          <div className={cx("flex shrink-0 items-center", TOOLTIPS_END)}>
            {actions}
          </div>
        ) : null}
      </div>
      <div className="hidden items-center gap-2 pt-10 pb-6 medium:flex">
        {navigation ? <div className="shrink-0">{navigation}</div> : null}
        <div className="min-w-0 flex-1">
          {titleSlot ?? (
            <h1 className="text-headline-large text-on-surface">
              <Title title={title} topLevel={topLevel} />
            </h1>
          )}
        </div>
        {actions ? (
          <div className={cx("flex shrink-0 items-center", TOOLTIPS_END)}>
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
