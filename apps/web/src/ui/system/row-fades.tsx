"use client";

import { Component, createRef, type ReactNode } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { clockValue } from "./motion-clock";
import { reducedMotion, webSpring } from "./web-motion";

type Was = { rect: DOMRect; parents: Element[] };
/** The rows before a change; those out of the window have no place to fade from. */
type Rows = Map<Element, Was | null>;
type Before = {
  rows: Rows;
  /** The person's own change: every element there was, and in what order. */
  own: { all: Set<Element>; kids: Map<Element, Element[]> } | null;
};

function fade(row: Element, id: "row-in" | "row-out"): Animation {
  return row.animate(
    id === "row-in" ? [{ opacity: 0 }, {}] : [{}, { opacity: 0 }],
    {
      id,
      ...webSpring("effects-default"),
      fill: id === "row-out" ? "forwards" : "none",
    },
  );
}

/** A row with no room at all; its list's gap is closed by `closeGap`. */
const SHUT: Keyframe = {
  height: "0px",
  minHeight: "0px",
  paddingBlock: "0px",
  borderBlockWidth: "0px",
  marginBlock: "0px",
  overflow: "clip",
};

/**
 * Closes the gap beside a row with it, or opens it: on the row next to it,
 * since a grid's track can't be shorter than nothing. Added to that row's own
 * margin, so two rows leaving at once both count.
 */
function closeGap(
  row: Element,
  time: KeyframeAnimationOptions,
  opening: boolean,
  /** How much of it is closed: 1, or less for a row that turns back. */
  part = 1,
): Animation | undefined {
  let list = row.parentElement;
  while (list && getComputedStyle(list).display === "contents")
    list = list.parentElement;
  const style = list && getComputedStyle(list);
  const gap = style && /flex|grid/.test(style.display) ? style.rowGap : "";
  const side = row.nextElementSibling ?? row.previousElementSibling;
  if (!side || !Number.parseFloat(gap)) return;
  const edge = row.nextElementSibling ? "marginBlockStart" : "marginBlockEnd";
  const frames = [{ [edge]: `calc(${-part} * ${gap})` }, { [edge]: "0px" }];
  return side.animate(opening ? frames : frames.reverse(), {
    id: "row-gap",
    ...time,
    composite: "add",
    // Kept to the row's last frame, then taken away with it.
    fill: opening ? "none" : "forwards",
  });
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
 * `own`: the person's own rows move (M4). One they add opens its height, then
 * fades in; one they remove is held where it was, and fades and closes within
 * 150ms, with its section when it was the last; undone meanwhile, it opens
 * again from where it is. Reduced motion: they fade as a sync's do.
 *
 * A class: only `getSnapshotBeforeUpdate` sees the rows where they stood
 * just before the change. It updates with the data only, so what a screen
 * shows or hides by itself isn't a sync's either.
 */
export class RowFades extends Component<{
  scope: string;
  /** The rows, as a selector. */
  rows: string;
  /** The person's own rows open and close (a list with no motion of its own). */
  own?: boolean;
  children: ReactNode;
}> {
  private root = createRef<HTMLDivElement>();
  private departing = new Map<HTMLElement, Animation>();
  private gaps = new WeakMap<HTMLElement, Animation>();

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
    const own = ownChangeNow();
    if (!root || prev.scope !== this.props.scope || (own && !this.props.own))
      return null;
    const kids = new Map<Element, Element[]>();
    const rows: Rows = new Map(
      this.drawn().map((row) => {
        const rect = row.getBoundingClientRect();
        if (!inWindow(rect)) return [row, null];
        const parents: Element[] = [];
        for (let p = row.parentElement; p; p = p.parentElement) {
          parents.push(p);
          if (own && !kids.has(p)) kids.set(p, [...p.children]);
          if (p === root) break;
        }
        return [row, { rect, parents }];
      }),
    );
    return {
      rows,
      own: own ? { all: new Set(root.querySelectorAll("*")), kids } : null,
    };
  }

  override componentDidUpdate(_: unknown, __: unknown, before: Before | null) {
    // A replacement snapshot (including Undo or another filter) owns all
    // visible rows. Its predecessor must never paint over a restored row.
    if (!before) {
      this.clearDepartures();
      return;
    }
    const { rows, own } = before;
    const moves = own && !reducedMotion() ? own : null;
    /** Sections opened or closed as one, with the rows in them. */
    const whole = new Set<Element>();
    for (const row of this.drawn()) {
      if (rows.has(row)) continue;
      let from: { height: string; opacity: string } | null = null;
      for (const [copy, play] of this.departing) {
        if (copy.dataset.departing !== (row.id || row.textContent)) continue;
        const { height, opacity } = getComputedStyle(copy);
        from = { height, opacity };
        play.cancel();
        this.gaps.get(copy)?.cancel();
        copy.remove();
        this.departing.delete(copy);
      }
      if (!inWindow(row.getBoundingClientRect())) continue;
      if (moves) this.open(this.top(row, moves.all), whole, from);
      else fade(row, "row-in");
    }
    for (const [row, was] of rows) {
      if (!was || row.isConnected) continue;
      if (moves) this.close(row, was, moves.kids, whole);
      else this.leave(row, was);
    }
  }

  /** The new row, or what came with it: a day's first row brings its heading. */
  private top(row: Element, all: Set<Element>): Element {
    let top = row;
    for (let p = row.parentElement; p && p !== this.root.current; ) {
      if (all.has(p)) break;
      top = p;
      p = p.parentElement;
    }
    return top;
  }

  private open(
    row: Element,
    whole: Set<Element>,
    from: { height: string; opacity: string } | null,
  ) {
    if (whole.has(row)) return;
    whole.add(row);
    const { height } = row.getBoundingClientRect();
    const time = webSpring("standard-spatial-default");
    row.animate(
      [
        { ...SHUT, ...(from && { height: from.height }) },
        { height: `${height}px`, minHeight: "0px", overflow: "clip" },
      ],
      { id: "row-open", ...time },
    );
    closeGap(
      row,
      time,
      true,
      from ? 1 - Number.parseFloat(from.height) / height : 1,
    );
    row.animate([{ opacity: from?.opacity ?? 0 }, {}], {
      id: "row-in",
      ...webSpring("effects-default"),
      delay: from ? 0 : clockValue("--duration-exit"),
      fill: "backwards",
    });
  }

  /** Holds a removed row in the flow, inert, while it fades and closes. */
  private close(
    row: Element,
    { rect, parents }: Was,
    kids: Map<Element, Element[]>,
    whole: Set<Element>,
  ) {
    const at = parents.findIndex((p) => p.isConnected);
    const parent = parents[at];
    const top = at > 0 ? parents[at - 1] : row;
    if (!parent || !top || whole.has(top)) return;
    whole.add(top);
    const siblings = kids.get(parent) ?? [];
    const next = siblings
      .slice(siblings.indexOf(top) + 1)
      .find((el) => el.parentNode === parent);
    const copy = this.copy(top, row);
    parent.insertBefore(copy, next ?? null);
    // A row still opening closes from the height it had reached.
    const { height } = top === row ? rect : copy.getBoundingClientRect();
    const time = webSpring("exit");
    const gap = closeGap(copy, time, false);
    this.depart(
      copy,
      copy.animate(
        [
          { height: `${height}px`, minHeight: "0px", overflow: "clip" },
          { ...SHUT, opacity: 0 },
        ],
        { id: "row-close", ...time, fill: "forwards" },
      ),
      gap,
    );
  }

  /** What `top` showed, said by no one; `row` is the one it may come back as. */
  private copy(top: Element, row: Element): HTMLElement {
    const copy = top.cloneNode(true) as HTMLElement;
    for (const el of [copy, ...copy.querySelectorAll("[id]")])
      el.removeAttribute("id");
    for (const name of ["role", "tabindex", "aria-selected"])
      copy.removeAttribute(name);
    copy.setAttribute("aria-hidden", "true");
    copy.setAttribute("data-row-out", "");
    copy.inert = true;
    copy.dataset.departing = row.id || (row.textContent ?? "");
    return copy;
  }

  private depart(copy: HTMLElement, play: Animation, gap?: Animation) {
    this.departing.set(copy, play);
    if (gap) this.gaps.set(copy, gap);
    const gone = () => {
      gap?.cancel();
      this.departing.delete(copy);
      copy.remove();
    };
    play.finished.then(gone, gone);
  }

  /** A copy of a removed row, out of the flow and of the tree, fading where it was. */
  private leave(row: Element, { rect, parents }: Was) {
    // What is left of its list: the copy keeps the styles it inherited.
    const parent = parents.find((p) => p.isConnected);
    if (!parent) return;
    const copy = this.copy(row, row);
    copy.removeAttribute("style");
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
    this.depart(copy, fade(copy, "row-out"));
  }

  override render() {
    return (
      <div ref={this.root} className="contents">
        {this.props.children}
      </div>
    );
  }
}
