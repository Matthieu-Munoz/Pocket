// Which link clicks leave a screen with unsaved changes (patterns § Leaving
// unsaved changes, Web: in-app navigation is intercepted).

import { namesRecords } from "./address";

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
  if (
    to.pathname === from.pathname &&
    to.search === from.search &&
    // Another record on the same page, or none: the open form goes.
    (to.hash === from.hash ||
      !(namesRecords(to.hash) || (to.hash === "" && namesRecords(from.hash))))
  )
    return null;
  return `${to.pathname}${to.search}${to.hash}`;
}

/** What the guard does with a popstate. */
export type Popped = "pass" | "swallow" | { back: boolean; retake: () => void };

/**
 * Browser back and forward while a screen has unsaved changes (patterns §
 * Leaving unsaved changes, Web), or Back while a dialog is open over it, which
 * closes the dialog and leaves the page (`modal`). A popstate can't be cancelled, so the step is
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

  /**
   * The Navigation API's navigate event, which comes before the step's
   * popstate: true when the guard cancels the step there and asks. The
   * guard's own steps (undoing a step it couldn't cancel, or retaking it on
   * _Abandonner_) are page-initiated, so cancelable, and always go through:
   * cancelling the undo would leave the URL on the other entry with the
   * screen still showing, and the guard no longer asking.
   */
  cancels(
    step: {
      navigationType: string;
      cancelable: boolean;
      /** The history index it goes to; -1 when the browser won't say. */
      to?: number;
    },
    dirty: boolean,
    modal = false,
  ): boolean {
    if (this.restoring || this.leaving) return false;
    const back = step.to === undefined || this.at === null || step.to < this.at;
    return (
      step.navigationType === "traverse" &&
      step.cancelable &&
      (dirty || (modal && back))
    );
  }

  /** A push, replace or reload landed on the entry at `index`. */
  moved(index: number | null): void {
    this.at = index;
  }

  /**
   * A popstate landed on the entry at `index`: "pass" lets the router see it,
   * "swallow" hides the guard's own undo step, and an object means the step
   * was undone: ask, and call `retake` on _Abandonner_.
   */
  popped(index: number | null, dirty: boolean, modal = false): Popped {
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
    if (!(dirty || (modal && delta < 0)) || delta === 0) {
      this.at = index;
      return "pass";
    }
    this.restoring = true;
    this.history.go(-delta);
    return {
      back: delta < 0,
      retake: () => {
        this.leaving = true;
        this.history.go(delta);
      },
    };
  }
}

/**
 * On a link whose own click asks about the open draft (Plan's rows, which
 * keep the list where it is): the app-wide question leaves it alone.
 */
export const ASKS_ITSELF = { "data-asks-itself": "" } as const;
