"use client";

import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cx } from "@/ui/system/cx";
import { clockValue } from "@/ui/system/motion-clock";
import "./lock.css";

/**
 * Clôture's and Point de la semaine's pocket with its slips, as locked
 * (prototypes/cloture-point; `close.step.continue-or-return-through-the-review`,
 * `close.close.cloturer-the-budget-month`, `check-in.finish.terminer-the-weekly-review`):
 * Home's slips, the front one tall with one question and its answers, the
 * others by their name, no count. An answer drops the front slip into the
 * pocket (`drop`), which moves up to take its place, and the next slip rises
 * in front. Once nothing is left the pocket closes with the yellow stroke
 * of + across its top. With reduced motion everything goes straight to its
 * final state.
 */
export type SlipDrop = {
  root: RefObject<HTMLDivElement | null>;
  /** The pocket's top before an answer: the pocket moves up from there. */
  moved: RefObject<number | null>;
  /** The front slip's fall, ended once the next slip is in. */
  falling: RefObject<Animation | null>;
  /**
   * While the front slip falls the pocket keeps drawing what it drew
   * before the answer: the store commits in a few ms, the fall takes
   * longer, and the lock changes its state only once the slip is in.
   */
  holding: boolean;
  /** Counts the answers that landed: the next slip rises after each. */
  round: number;
  /**
   * Drops the front slip while `write` runs; resolves true once both are
   * done. A write that fails brings the slip back up and rejects.
   */
  drop: (write: () => Promise<unknown>) => Promise<boolean>;
};

/** Reduced motion (or no window): the slips go straight to their final state. */
export const still = () =>
  typeof matchMedia === "undefined" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A duration token with an easing token, for the Web Animations API. */
function timing(duration: string, easing: string) {
  const value =
    typeof document === "undefined"
      ? ""
      : getComputedStyle(document.documentElement)
          .getPropertyValue(easing)
          .trim();
  return {
    duration: clockValue(duration),
    easing:
      value && CSS.supports("animation-timing-function", value)
        ? value
        : "ease-out",
  };
}

export function useSlipDrop(): SlipDrop {
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef<number | null>(null);
  const falling = useRef<Animation | null>(null);
  const busy = useRef(false);
  const [{ holding, round }, setState] = useState({
    holding: false,
    round: 0,
  });
  const drop = async (write: () => Promise<unknown>) => {
    if (busy.current) return false;
    busy.current = true;
    const front = root.current?.querySelector<HTMLElement>("[data-slip-front]");
    const pocket = root.current?.querySelector<HTMLElement>("[data-pocket]");
    let fall: Animation | null = null;
    setState((s) => ({ ...s, holding: true }));
    if (front && !still()) {
      fall = front.animate(
        [{ translate: "0 0" }, { translate: `0 ${front.offsetHeight}px` }],
        {
          ...timing("--duration-standard-spatial-slow", "--easing-exit"),
          fill: "forwards",
        },
      );
      front.inert = true;
    }
    try {
      await Promise.all([write(), fall?.finished.catch(() => {})]);
      // Still drawn as before the answer: where the pocket was.
      moved.current = pocket?.getBoundingClientRect().top ?? null;
      falling.current = fall;
      setState((s) => ({ holding: false, round: s.round + 1 }));
      return true;
    } catch (failure) {
      fall?.cancel();
      if (front) front.inert = false;
      setState((s) => ({ ...s, holding: false }));
      throw failure;
    } finally {
      busy.current = false;
    }
  };
  return { root, moved, falling, holding, round, drop };
}

export function SlipPocket({
  control,
  slips,
  front,
  frontLabel,
  shut,
  children,
  className,
}: {
  control: SlipDrop;
  /** What is left, the front one first: only names show behind it. */
  slips: readonly { id: string; name: string }[];
  /** The front slip's question and answers. */
  front: ReactNode;
  /** The id of the front slip's title. */
  frontLabel: string;
  /** Nothing left: the stroke across the top; `new` draws it in. */
  shut: false | "new" | "done";
  /** The pocket's own content (its front). */
  children: ReactNode;
  className?: string;
}) {
  // While the front slip falls, what was drawn before the answer.
  const live = { slips, front, shut, children };
  const kept = useRef(live);
  if (!control.holding) kept.current = live;
  const shown = control.holding ? kept.current : live;
  const [first] = shown.slips;
  const behind = shown.slips.slice(1, 4).reverse();
  // After an answer: the pocket moves up from where it was, the next slip rises.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per answer
  useLayoutEffect(() => {
    const was = control.moved.current;
    if (was === null) return;
    control.moved.current = null;
    // The same slip still in front (nothing new to answer yet): back up.
    control.falling.current?.cancel();
    control.falling.current = null;
    const held =
      control.root.current?.querySelector<HTMLElement>("[data-slip-front]");
    if (held) held.inert = false;
    if (still()) return;
    const node = control.root.current;
    const pocket = node?.querySelector<HTMLElement>("[data-pocket]");
    const now = pocket?.getBoundingClientRect().top;
    if (pocket && now !== undefined && Math.abs(was - now) > 2) {
      const move = timing(
        "--duration-spatial-default",
        "--easing-standard-spatial-slow",
      );
      for (const el of [
        pocket,
        ...document.querySelectorAll<HTMLElement>("[data-follows-pocket]"),
      ])
        el.animate(
          [{ translate: `0 ${was - now}px` }, { translate: "0 0" }],
          move,
        );
    }
    const next = node?.querySelector<HTMLElement>("[data-slip-front]");
    next?.animate(
      [{ translate: "0 1.75rem" }, { translate: "0 0" }],
      timing(
        "--duration-standard-spatial-slow",
        "--easing-standard-spatial-slow",
      ),
    );
  }, [control.round]);

  return (
    <div
      ref={control.root}
      className={cx("cl-pk", className)}
      data-shut={shown.shut || undefined}
    >
      {first ? (
        <div className="cl-slips">
          {behind.map((slip) => (
            <div
              key={slip.id}
              className="obj-slip-behind text-object-detail/5 font-medium"
            >
              {slip.name}
            </div>
          ))}
          {/* biome-ignore lint/a11y/useSemanticElements: not a group of fields */}
          <div
            key={first.id}
            role="group"
            aria-labelledby={frontLabel}
            data-slip-front=""
            className="cl-slip"
          >
            {shown.front}
          </div>
        </div>
      ) : null}
      <div data-pocket="" className="obj-front">
        {shown.children}
      </div>
    </div>
  );
}

/**
 * A figure that counts from its painted value to a new one over 450 ms
 * (`check-in.chip.assign-a-line-to-an-unplanned-transaction`), up or down;
 * nothing counts when it doesn't change, nor on arrival. Reduced motion:
 * the new value at once.
 */
export function useCountTo(value: number): number {
  const [shown, setShown] = useState(value);
  const painted = useRef(value);
  useLayoutEffect(() => {
    const from = painted.current;
    if (from === value) return;
    if (still()) {
      painted.current = value;
      setShown(value);
      return;
    }
    const duration = clockValue("--budget-plan") || 1;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const q = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - (1 - q) ** 3;
      const at = Math.round(from + (value - from) * eased);
      painted.current = at;
      setShown(at);
      if (q < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}
