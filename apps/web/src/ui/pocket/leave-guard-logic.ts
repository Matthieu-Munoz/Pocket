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

/** What the guard does with a popstate. */
export type Popped = "pass" | "swallow" | { retake: () => void };

/**
 * Browser back and forward while a screen has unsaved changes (patterns §
 * Leaving unsaved changes, Web). A popstate can't be cancelled, so the step is
 * undone at once and taken again if the owner abandons. The direction and size
 * come from the session history index (`navigation.currentEntry.index`): a
 * Back is undone forward, a Forward backward, a jump of n entries by n. With
 * no index (no Navigation API) every step counts as one Back.
 */
export class TraversalGuard {
  private restoring = false;
  private leaving = false;

  constructor(
    /** The history index of the entry the screen shows. */
    private at: number | null,
    private readonly history: { go(delta: number): void },
  ) {}

  /** A push, replace or reload landed on the entry at `index`. */
  moved(index: number | null): void {
    this.at = index;
  }

  /**
   * A popstate landed on the entry at `index`: "pass" lets the router see it,
   * "swallow" hides the guard's own undo step, and an object means the step
   * was undone: ask, and call `retake` on _Abandonner_.
   */
  popped(index: number | null, dirty: boolean): Popped {
    if (this.leaving) {
      this.leaving = false;
      this.at = index;
      return "pass";
    }
    if (this.restoring) {
      this.restoring = false;
      return "swallow";
    }
    const delta = index !== null && this.at !== null ? index - this.at : -1;
    if (!dirty || delta === 0) {
      this.at = index;
      return "pass";
    }
    this.restoring = true;
    this.history.go(-delta);
    return {
      retake: () => {
        this.leaving = true;
        this.history.go(delta);
      },
    };
  }
}
