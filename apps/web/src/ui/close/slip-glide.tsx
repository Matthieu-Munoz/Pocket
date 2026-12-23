"use client";

import {
  Component,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { clockValue } from "@/ui/system/motion-clock";
import { useKept } from "@/ui/system/use-kept";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";

/** Where the pocket (first) and what follows it were painted. */
type Tops = [el: Element, top: number][];

/**
 * What one slip's answer hands to the next drawing: whether it is the
 * person's own (a pocket moves for nothing else), and where the pocket was
 * when its page went, for the page that takes its place.
 */
export type SlipCarry = { own: boolean; tops: Tops | null };

const FOLLOWS = "data-follows-pocket";
const plays = new WeakMap<Element, Animation>();

function topsOf(root: Element | null): Tops {
  const pocket = root?.querySelector(".obj-front");
  return pocket
    ? [pocket, ...document.querySelectorAll(`[${FOLLOWS}=""]`)]
        // A page Next keeps hidden has its own.
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => [el, el.getBoundingClientRect().top])
    : [];
}

function move(el: Element, by: number, fades = false) {
  if (Math.abs(by) > 2)
    plays.set(
      el,
      el.animate(
        [{ translate: `0 ${by}px` }, { translate: "0 0" }],
        webSpring("standard-spatial-slow", "--budget-slip-lift"),
      ),
    );
  if (fades) el.animate([{ opacity: 0 }, {}], webSpring("effects-default"));
}

/** The front slip goes down behind its pocket. */
export const fall = (slip: HTMLElement, delay = 0) =>
  slip.animate(
    [{ translate: "0 0" }, { translate: `0 ${slip.offsetHeight}px` }],
    {
      ...webSpring("exit", "--budget-slip-fall"),
      delay,
      fill: "forwards",
    },
  );

/** The next one comes up in front of it. */
export const rise = (slip: HTMLElement) =>
  slip.animate(
    [{ translate: "0 1.75rem" }, { translate: "0 0" }],
    webSpring("standard-spatial-slow"),
  );

/**
 * The pocket under its slips: when they change (`is`) by the person's own
 * answer, or its undo, it glides from where it was painted to its new place,
 * and so does every `data-follows-pocket` that moved with it; one beside it
 * stays still. The same when another page takes this one's place with the
 * same `carry` (Clôture, closed or open again): what only that page has
 * (`data-follows-pocket="new"`) comes in with the pocket. Reduced motion, or
 * a change from elsewhere: everything is in its place at once.
 *
 * A class: only `getSnapshotBeforeUpdate` sees where things were painted
 * just before the change.
 */
export class SlipGlide extends Component<{
  root: RefObject<HTMLElement | null>;
  is: string;
  carry: RefObject<SlipCarry>;
  children: ReactNode;
}> {
  private glide(was: Tops) {
    const { root, carry } = this.props;
    const own = carry.current.own || ownChangeNow();
    carry.current.own = false;
    if (!own || reducedMotion()) return;
    // Another page's: its elements are gone, their order says who is who.
    const other = !was[0]?.[0].isConnected;
    // Read at rest: `was` has what a glide under way had painted.
    for (const [el] of was) plays.get(el)?.cancel();
    const now = topsOf(root.current);
    now.forEach(([el, top], i) => {
      const before = other ? was[i] : was.find(([e]) => e === el);
      if (before) move(el, before[1] - top);
    });
    if (other && was[0] && now[0])
      for (const el of document.querySelectorAll(`[${FOLLOWS}="new"]`))
        move(el, was[0][1] - now[0][1], true);
  }

  override getSnapshotBeforeUpdate(prev: { is: string }): Tops | null {
    return prev.is === this.props.is ? null : topsOf(this.props.root.current);
  }

  override componentDidUpdate(_: unknown, __: unknown, was: Tops | null) {
    if (was) this.glide(was);
  }

  override componentDidMount() {
    const { carry } = this.props;
    const was = carry.current.tops;
    carry.current.tops = null;
    // Its own tops: this page was only hidden (Back, M6), nothing moved.
    if (was?.[0] && !was[0][0].isConnected) this.glide(was);
    else carry.current.own = false;
  }

  override componentWillUnmount() {
    const { root, carry } = this.props;
    carry.current.tops = topsOf(root.current);
  }

  override render() {
    return this.props.children;
  }
}

/** One slip, by its month's or its line's id: another id is another slip. */
export type Slip = { id: string; node: ReactNode };

/**
 * The one slip a pocket may hold (À venir's short month, Abonnements' new
 * price): settled here, it goes down behind the pocket, which then moves up,
 * or the next one rises in its place; undone, the pocket makes room for it
 * again.
 */
export function OneSlip({
  slip,
  children,
}: {
  slip: Slip | null;
  /** The pocket, given the slip to hold. */
  children: (slip: ReactNode) => ReactNode;
}) {
  const id = slip?.id ?? null;
  const root = useRef<HTMLDivElement>(null);
  const node = useRef<HTMLDivElement>(null);
  const carry = useRef<SlipCarry>({ own: false, tops: null });
  // The slip drawn: the next one waits until it has left.
  const [front, setFront] = useState(id);
  const { shown, leaving } = useKept(node, id !== null && id === front, slip);
  if (!leaving && front !== id) setFront(id);
  const fell = useRef(new Set<string>());
  const rises = useRef(false);
  useLayoutEffect(() => {
    if (front === null) return;
    fell.current.delete(front);
    if (rises.current && node.current) rise(node.current);
  }, [front]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per leaving
  useLayoutEffect(() => {
    if (!leaving) {
      // It has left, or came back before it had: nothing is owed any more.
      carry.current.own = false;
      rises.current = false;
      if (front !== null) fell.current.delete(front);
      return;
    }
    // Undone: the slip that fell is back, the one in front wasn't settled.
    const back = id !== null && fell.current.delete(id);
    if (back || !node.current || !ownChangeNow()) return;
    if (front !== null) fell.current.add(front);
    if (reducedMotion()) return;
    carry.current.own = true;
    rises.current = true;
    // Under a sheet: once it has left.
    const under = document.querySelector("dialog[open]");
    const down = fall(node.current, under ? clockValue("--duration-exit") : 0);
    return () => down.cancel();
  }, [leaving]);
  return (
    <SlipGlide root={root} is={shown ? (front ?? "") : ""} carry={carry}>
      <div ref={root}>
        {children(
          shown ? (
            <div key={front} ref={node}>
              {shown.node}
            </div>
          ) : null,
        )}
      </div>
    </SlipGlide>
  );
}
