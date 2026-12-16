"use client";

import { Component, createRef, type ReactNode } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";

type Was = { rect: DOMRect; parents: Element[] };
/** The rows before a change; those out of the window have no place to fade from. */
type Before = Map<Element, Was | null>;

/** A duration token (`165ms`), and its curve. */
function token(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

function fade(row: Element, id: "row-in" | "row-out"): Animation {
  return row.animate(
    id === "row-in" ? [{ opacity: 0 }, {}] : [{}, { opacity: 0 }],
    {
      id,
      duration: Number.parseFloat(token("--duration-effects-default")),
      easing: token("--easing-effects-default"),
      fill: id === "row-out" ? "forwards" : "none",
    },
  );
}

const inWindow = (rect: DOMRect) =>
  rect.width > 0 &&
  rect.height > 0 &&
  rect.bottom > 0 &&
  rect.top < window.innerHeight;

/**
 * Around a screen's lists: the rows a sync adds fade in, those it removes
 * fade out where they stood, over the rows that took their place (06-motion
 * § Other changes, _Changes you didn't cause_). The layout settles at once,
 * nothing moves, so reduced motion plays the same. The person's own changes
 * have their own motions and play nothing here, nor does another `scope`
 * (month, filters, selection): those are other rows, not a change.
 *
 * A class: only `getSnapshotBeforeUpdate` sees the rows where they stood
 * just before the change. It updates with the data only, so what a screen
 * shows or hides by itself isn't a sync's either.
 */
export class RowFades extends Component<{
  scope: string;
  /** The rows, as a selector. */
  rows: string;
  children: ReactNode;
}> {
  private root = createRef<HTMLDivElement>();
  private departing = new Map<HTMLElement, Animation>();

  private clearDepartures() {
    for (const [copy, play] of this.departing) {
      play.cancel();
      copy.remove();
    }
    this.departing.clear();
  }

  override componentWillUnmount() {
    this.clearDepartures();
  }

  private drawn(): Element[] {
    return Array.from(
      this.root.current?.querySelectorAll(this.props.rows) ?? [],
    ).filter((row) => !row.closest("dialog, [data-row-out]"));
  }

  override getSnapshotBeforeUpdate(prev: { scope: string }): Before | null {
    const root = this.root.current;
    if (!root || prev.scope !== this.props.scope || ownChangeNow()) return null;
    return new Map(
      this.drawn().map((row) => {
        const rect = row.getBoundingClientRect();
        if (!inWindow(rect)) return [row, null];
        const parents: Element[] = [];
        for (let p = row.parentElement; p; p = p.parentElement) {
          parents.push(p);
          if (p === root) break;
        }
        return [row, { rect, parents }];
      }),
    );
  }

  override componentDidUpdate(_: unknown, __: unknown, before: Before | null) {
    // A replacement snapshot (including Undo or another filter) owns all
    // visible rows. Its predecessor must never paint over a restored row.
    if (!before) {
      this.clearDepartures();
      return;
    }
    for (const row of this.drawn()) {
      if (before.has(row)) continue;
      for (const [copy, play] of this.departing) {
        if (
          row.id
            ? row.id !== copy.dataset.departing
            : copy.textContent !== row.textContent
        )
          continue;
        play.cancel();
        copy.remove();
        this.departing.delete(copy);
      }
      if (inWindow(row.getBoundingClientRect())) fade(row, "row-in");
    }
    for (const [row, was] of before) {
      if (was && !row.isConnected) this.leave(row, was);
    }
  }

  /** A copy of a removed row, out of the flow and of the tree, fading where it was. */
  private leave(row: Element, { rect, parents }: Was) {
    // What is left of its list: the copy keeps the styles it inherited.
    const parent = parents.find((p) => p.isConnected);
    if (!parent) return;
    const copy = row.cloneNode(true) as HTMLElement;
    for (const el of [copy, ...copy.querySelectorAll("[id]")])
      el.removeAttribute("id");
    for (const name of ["role", "tabindex", "aria-selected", "style"])
      copy.removeAttribute(name);
    copy.setAttribute("aria-hidden", "true");
    copy.setAttribute("data-row-out", "");
    copy.inert = true;
    if (row.id) copy.dataset.departing = row.id;
    Object.assign(copy.style, {
      position: "absolute",
      boxSizing: "border-box",
      margin: "0",
      top: "0",
      left: "0",
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      pointerEvents: "none",
      userSelect: "none",
    });
    parent.append(copy);
    const at = copy.getBoundingClientRect();
    copy.style.top = `${rect.top - at.top}px`;
    copy.style.left = `${rect.left - at.left}px`;
    const play = fade(copy, "row-out");
    this.departing.set(copy, play);
    const gone = () => {
      this.departing.delete(copy);
      copy.remove();
    };
    play.finished.then(gone, gone);
  }

  override render() {
    return (
      <div ref={this.root} className="contents">
        {this.props.children}
      </div>
    );
  }
}
