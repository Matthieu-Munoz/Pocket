// The working half of RowFades, fetched beside the page (row-fades.tsx).
import { clockValue } from "./motion-clock";
import { reducedMotion, webSpring } from "./web-motion";

/** Where a row that comes back had got to. */
type From = { height: number; width: number; opacity: string };
type Was = { rect: DOMRect; parents: Element[] };
/** A row that CSS hides and shows, while it says so (`data-row-swap`). */
const swaps = (row: Element) => row.hasAttribute("data-row-swap");
const hidden = (row: Element) => !row.getClientRects().length;
/** The rows before a change; those out of the window have no place to fade from. */
type Rows = Map<Element, Was | null>;
export type Before = {
  rows: Rows;
  /** Those that swap, and whether they were hidden. */
  swaps: Map<Element, boolean>;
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
const SHUT = {
  height: {
    height: "0px",
    minHeight: "0px",
    paddingBlock: "0px",
    borderBlockWidth: "0px",
    marginBlock: "0px",
    overflow: "clip",
  },
  // Side by side: a row wider than its list must not squeeze this one.
  width: {
    width: "0px",
    minWidth: "0px",
    flexShrink: 0,
    paddingInline: "0px",
    borderInlineWidth: "0px",
    marginInline: "0px",
    overflow: "clip",
  },
};
type Side = keyof typeof SHUT;
const full = (side: Side, size: number): Keyframe =>
  side === "height"
    ? { height: `${size}px`, minHeight: "0px", overflow: "clip" }
    : { width: `${size}px`, minWidth: "0px", flexShrink: 0, overflow: "clip" };

/** The list around `row`, and the side its rows open: its width in a strip. */
function listOf(row: Element) {
  let list = row.parentElement;
  while (list && getComputedStyle(list).display === "contents")
    list = list.parentElement;
  const style = list && getComputedStyle(list);
  const flex = style?.display === "flex" || style?.display === "inline-flex";
  const side: Side =
    flex && style.flexDirection.startsWith("row") ? "width" : "height";
  const gap =
    style && (flex || style.display.endsWith("grid"))
      ? side === "width"
        ? style.columnGap
        : style.rowGap
      : "";
  return { side, gap };
}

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
  const { side: axis, gap } = listOf(row);
  const side = row.nextElementSibling ?? row.previousElementSibling;
  if (!side || !Number.parseFloat(gap)) return;
  const edge = `margin${axis === "width" ? "Inline" : "Block"}${
    row.nextElementSibling ? "Start" : "End"
  }`;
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

export class RowsRun {
  private departing = new Map<HTMLElement, Animation>();
  private gaps = new WeakMap<HTMLElement, Animation>();

  constructor(
    private root: HTMLElement,
    private rows: string,
  ) {}

  /** Nothing of the last change is left. */
  clear() {
    for (const [copy, play] of this.departing) {
      play.cancel();
      copy.remove();
    }
    this.departing.clear();
  }

  private drawn(): Element[] {
    const { root } = this;
    // The rows of the same surface: a list in a dialog (Add, _À faire_) has
    // its own, a dialog opened over a list isn't one of its rows.
    const around = root.closest("dialog");
    return Array.from(root.querySelectorAll(this.rows)).filter(
      (row) =>
        row.closest("dialog") === around && !row.closest("[data-row-out]"),
    );
  }

  /** The rows as they stand, just before the change. */
  before(own: boolean): Before {
    const { root } = this;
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
      swaps: new Map([...rows.keys()].filter(swaps).map((r) => [r, hidden(r)])),
      own: own ? { all: new Set(root.querySelectorAll("*")), kids } : null,
    };
  }

  /** What came fades in or opens, what went leaves. */
  after({ rows, own, swaps: before }: Before) {
    const moves = own && !reducedMotion() ? own : null;
    /** Sections opened or closed as one, with the rows in them. */
    const whole = new Set<Element>();
    for (const row of this.drawn()) {
      if (rows.has(row)) continue;
      let from: From | null = null;
      for (const [copy, play] of this.departing) {
        if (copy.dataset.departing !== (row.id || row.textContent)) continue;
        const { opacity } = getComputedStyle(copy);
        const { height, width } = copy.getBoundingClientRect();
        from = { height, width, opacity };
        play.cancel();
        this.gaps.get(copy)?.cancel();
        copy.remove();
        this.departing.delete(copy);
      }
      if (!inWindow(row.getBoundingClientRect())) continue;
      if (moves) this.open(this.top(row, moves.all), whole, from);
      else fade(row, "row-in");
    }
    for (const [row, away] of before) {
      const was = rows.get(row);
      if (!row.isConnected || !swaps(row) || hidden(row) === away) continue;
      if (away) fade(row, "row-in");
      else if (was) this.leave(row, was);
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
    for (let p = row.parentElement; p && p !== this.root; ) {
      if (all.has(p)) break;
      top = p;
      p = p.parentElement;
    }
    return top;
  }

  private open(row: Element, whole: Set<Element>, from: From | null) {
    if (whole.has(row)) return;
    whole.add(row);
    const { side } = listOf(row);
    const size = row.getBoundingClientRect()[side];
    const time = webSpring("standard-spatial-default");
    row.animate(
      [
        { ...SHUT[side], ...(from && { [side]: `${from[side]}px` }) },
        full(side, size),
      ],
      { id: "row-open", ...time },
    );
    closeGap(row, time, true, from ? 1 - from[side] / size : 1);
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
    const { side } = listOf(copy);
    const size = (top === row ? rect : copy.getBoundingClientRect())[side];
    const time = webSpring("exit");
    const gap = closeGap(copy, time, false);
    this.depart(
      copy,
      copy.animate([full(side, size), { ...SHUT[side], opacity: 0 }], {
        id: "row-close",
        ...time,
        fill: "forwards",
      }),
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
    const parent = parents.find(
      // One hidden with it would hide its copy too.
      (p) => p.isConnected && !(row.isConnected && hidden(p)),
    );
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
}
