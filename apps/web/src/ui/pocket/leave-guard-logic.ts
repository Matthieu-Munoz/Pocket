// Which link clicks leave a screen with unsaved changes (patterns § Leaving
// unsaved changes, Web: in-app navigation is intercepted).

export type LinkClick = {
  /** The link's href attribute. */
  href: string;
  target?: string;
  download?: boolean;
  /** Mouse button (0 = main). */
  button: number;
  /** Ctrl, Meta, Shift or Alt held: the browser opens another tab or window. */
  modified: boolean;
  defaultPrevented: boolean;
};

/**
 * The in-app URL (path, query, hash) a click navigates to in this tab, or
 * null when it leaves nothing behind: another tab or window, a download, an
 * anchor on the same page, the same URL, another site.
 */
export function leavingHref(click: LinkClick, current: string): string | null {
  if (click.defaultPrevented || click.button !== 0 || click.modified)
    return null;
  if (click.download || (click.target && click.target !== "_self")) return null;
  const from = new URL(current);
  const to = new URL(click.href, from);
  if (to.origin !== from.origin) return null;
  if (to.pathname === from.pathname && to.search === from.search) return null;
  return `${to.pathname}${to.search}${to.hash}`;
}
