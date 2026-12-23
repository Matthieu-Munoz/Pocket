"use client";

import { Component, createRef, type ReactNode } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import type { Before, RowsRun } from "./row-fades-run";

let Run: typeof RowsRun | undefined;
/** Asked for again by the next change if it didn't come. */
const load = () =>
  import("./row-fades-run").then(
    (m) => {
      Run = m.RowsRun;
    },
    () => {},
  );
if (typeof window !== "undefined") void load();

/**
 * Around a screen's lists: the rows a sync adds fade in, those it removes
 * fade out where they stood, over the rows that took their place (06-motion
 * § Other changes, _Changes you didn't cause_). The layout settles at once,
 * nothing moves, so reduced motion plays the same. The person's own changes
 * have their own motions and play nothing here, nor does another `scope`
 * (month, filters, selection): those are other rows, not a change.
 *
 * `own`: the person's own rows move (M4). One they add opens its height, then
 * fades in; one they remove is held where it was, and fades and closes within
 * 150ms, with its section when it was the last; undone meanwhile, it opens
 * again from where it is. Reduced motion: they fade as a sync's do.
 *
 * A row with `data-row-swap` that CSS hides and shows in place (Activité's
 * header, under its search bar) fades too, while it has it.
 *
 * What plays them is fetched as the page's code runs, before its store has
 * opened: no page waits for it, and a change that comes sooner is simply made.
 *
 * A class: only `getSnapshotBeforeUpdate` sees the rows where they stood
 * just before the change. It reads them at each of its owner's renders, a
 * typed letter's too, unless `keys` says that they are the same.
 */
export class RowFades extends Component<{
  scope: string;
  /** The rows, as a selector. */
  rows: string;
  /** The person's own rows open and close (a list with no motion of its own). */
  own?: boolean;
  /**
   * What the list shows of its scope (a filter, a search). When it changes
   * with the person's own write, the rows are another list's: none opens.
   */
  query?: string;
  /** Which rows there are: the same as before, nothing came or went. */
  keys?: string;
  children: ReactNode;
}> {
  private root = createRef<HTMLDivElement>();
  private run: RowsRun | undefined;

  override componentWillUnmount() {
    this.run?.clear();
  }

  override getSnapshotBeforeUpdate(prev: {
    scope: string;
    query?: string;
    keys?: string;
  }): Before | "same" | null {
    const { scope, rows, own, query, keys } = this.props;
    const root = this.root.current;
    const mine = ownChangeNow();
    if (!root || prev.scope !== scope || (mine && !own)) return null;
    if (keys !== undefined && keys === prev.keys) return "same";
    if (!Run) {
      void load();
      return null;
    }
    this.run ??= new Run(root, rows);
    return this.run.before(mine && query === prev.query);
  }

  override componentDidUpdate(
    _: unknown,
    __: unknown,
    before: Before | "same" | null,
  ) {
    if (before === "same") return;
    // A replacement snapshot (including Undo or another filter) owns all
    // visible rows. Its predecessor must never paint over a restored row.
    if (before) this.run?.after(before);
    else this.run?.clear();
  }

  override render() {
    return (
      <div ref={this.root} className="contents">
        {this.props.children}
      </div>
    );
  }
}
