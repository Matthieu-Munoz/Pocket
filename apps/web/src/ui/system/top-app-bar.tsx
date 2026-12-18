import type { ReactNode } from "react";
import { AppBarFlag } from "./app-bar-flag";
import { cx } from "./cx";
import { IconButton } from "./icon-button";
import { TOOLTIPS_END } from "./tooltip";

export type TopAppBarProps = {
  title: string;
  /**
   * `arrow_back` in the compact row only (detail screens: system-components
   * § Top app bars). From medium the page title stands alone on the column
   * edge and the way back is the navigation rail or sidebar.
   */
  back?: { href?: string; onClick?: () => void; label: string };
  /** A navigation icon on every row: `close` in a full-screen flow. */
  navigation?: ReactNode;
  /** Up to two action icon buttons (more go in a `more_vert` Menu). */
  actions?: ReactNode;
  className?: string;
};

/**
 * Compact: the 64px small top app bar, sticky, always the page's colour, with
 * a short fade under it once the page scrolls (`.app-bar-scrolled`). It
 * bleeds across the page's 16px padding, so its title, or its navigation
 * glyph, starts on the column edge; the title is one line with an ellipsis,
 * and wraps by words on a phone narrower than `compact-small` or at a large
 * text size; at 200 % zoom (under 300px) a word longer than its room breaks
 * rather than being cut (_Abonnements_ beside the arrow and an action). Medium and up: no bar; the page title (`headlineLarge`) with
 * the actions end-aligned on its line (system-components § Top app bars).
 * Titles carry no highlighter swipe (bars spec, B5): yellow marks the hero,
 * the current tab and the current month only.
 */
export function TopAppBar({
  title,
  back,
  navigation,
  actions,
  className,
}: TopAppBarProps) {
  const lead = back ? (
    <IconButton
      icon="arrow_back"
      label={back.label}
      href={back.href}
      onClick={back.onClick}
    />
  ) : (
    navigation
  );
  return (
    <header className={cx("contents", className)}>
      <div
        className={cx(
          "app-bar-scrolled sticky top-0 z-(--z-sticky) -mx-4 flex h-top-app-bar-small max-compact-small:h-auto max-compact-small:min-h-top-app-bar-small items-center gap-1 bg-surface pe-1 medium:hidden",
          lead ? "ps-2" : "ps-4 max-narrow:ps-2",
        )}
      >
        <AppBarFlag />
        {/* Navigation in onSurface (actions stay onSurfaceVariant); its
            glyph on the 16px edge, the title at 56px. */}
        {lead ? (
          <div className="shrink-0 me-1 *:text-on-surface">{lead}</div>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-title-large text-on-surface max-compact-small:whitespace-normal max-narrow:wrap-break-word">
            {title}
          </h1>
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
          <h1 className="text-headline-large text-on-surface">{title}</h1>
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
