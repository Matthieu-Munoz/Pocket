"use client";
import { Component, createRef, type ReactNode } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";

type Row = { row: HTMLElement; list: Element; top: number };

/**
 * Around lists whose rows the person moves up or down
 * (plan.reorder.move-a-group-up-or-down): each row slides from where it was
 * drawn to its new place, midway too when moved again; reduced motion, it
 * fades in there. A sync's order is simply there. `[data-moves]` is the list
 * its places are measured in; rows added or removed are `RowFades`'.
 *
 * A class: only `getSnapshotBeforeUpdate` sees the rows where they stood.
 */
export class RowMoves extends Component<{
  /** The rows, as a selector. */
  rows: string;
  children: ReactNode;
}> {
  private root = createRef<HTMLDivElement>();
  private playing = new WeakMap<Element, Animation>();

  private places(): Row[] {
    const lists = new Map<Element, number>();
    return Array.from(
      this.root.current?.querySelectorAll<HTMLElement>(this.props.rows) ?? [],
    ).flatMap((row) => {
      const list = row.closest("[data-moves]");
      if (!list || row.closest("[data-row-out]")) return [];
      const from = lists.get(list) ?? list.getBoundingClientRect().top;
      lists.set(list, from);
      return [{ row, list, top: row.getBoundingClientRect().top - from }];
    });
  }

  override getSnapshotBeforeUpdate(): Row[] | null {
    return ownChangeNow() ? this.places() : null;
  }

  override componentDidUpdate(_: unknown, __: unknown, before: Row[] | null) {
    if (!before) return;
    const drawn = new Set(before.map((b) => b.row));
    const now = this.places();
    const same =
      now.length === before.length && now.every((n) => drawn.has(n.row));
    if (!same || now.every((n, i) => n.row === before[i]?.row)) return;
    for (const { row } of now) this.playing.get(row)?.cancel();
    const still = reducedMotion();
    const from = new Map(before.map((b) => [b.row, b]));
    for (const { row, list, top } of this.places()) {
      const was = from.get(row);
      const by = (was?.top ?? top) - top;
      if (was?.list !== list || Math.abs(by) < 1) continue;
      this.playing.set(
        row,
        still
          ? row.animate([{ opacity: 0 }, {}], webSpring("effects-default"))
          : row.animate(
              [{ translate: `0 ${by}px` }, { translate: "0px" }],
              webSpring("spatial-default"),
            ),
      );
    }
  }

  override render() {
    return (
      <div ref={this.root} className="contents">
        {this.props.children}
      </div>
    );
  }
}
