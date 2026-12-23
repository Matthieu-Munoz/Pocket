"use client";

import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { cx } from "@/ui/system/cx";
import { clockValue } from "@/ui/system/motion-clock";
import { reducedMotion } from "@/ui/system/web-motion";
import { fall, rise, type SlipCarry, SlipGlide } from "./slip-glide";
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
  /** What an answer hands to the pocket's move up (`SlipGlide`). */
  carry: RefObject<SlipCarry>;
  /** An answer taken back here: the pocket moves down for its slip. */
  back: () => void;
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
export const still = () => typeof matchMedia === "undefined" || reducedMotion();

/** `carried`: shared by the two pages of a route that take each other's place. */
export function useSlipDrop(carried?: RefObject<SlipCarry>): SlipDrop {
  const root = useRef<HTMLDivElement>(null);
  const mine = useRef<SlipCarry>({ own: false, tops: null });
  const carry = carried ?? mine;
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
    let down: Animation | null = null;
    setState((s) => ({ ...s, holding: true }));
    if (front && !still()) {
      down = fall(front);
      front.inert = true;
    }
    try {
      await Promise.all([write(), down?.finished.catch(() => {})]);
      carry.current.own = true;
      falling.current = down;
      setState((s) => ({ holding: false, round: s.round + 1 }));
      return true;
    } catch (failure) {
      down?.cancel();
      if (front) front.inert = false;
      setState((s) => ({ ...s, holding: false }));
      throw failure;
    } finally {
      busy.current = false;
    }
  };
  const back = () => {
    carry.current.own = true;
  };
  return { root, carry, back, falling, holding, round, drop };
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
  // After an answer: the next slip rises (the pocket's move is SlipGlide's).
  const answered = useRef(control.round);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per answer
  useLayoutEffect(() => {
    if (answered.current === control.round) return;
    answered.current = control.round;
    // The same slip still in front (nothing new to answer yet): back up.
    control.falling.current?.cancel();
    control.falling.current = null;
    const next =
      control.root.current?.querySelector<HTMLElement>("[data-slip-front]");
    if (next) next.inert = false;
    if (still()) return;
    if (next) rise(next);
  }, [control.round]);

  const is = `${control.round} ${shown.slips.map((slip) => slip.id).join()}`;
  return (
    <SlipGlide root={control.root} is={is} carry={control.carry}>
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
    </SlipGlide>
  );
}

/**
 * A figure that counts from its painted value to a new one over 450 ms
 * (`check-in.chip.assign-a-line-to-an-unplanned-transaction`), up or down;
 * nothing counts when it doesn't change, nor on arrival. It counts for the
 * person's own write, or for what they chose (another `scope`); a change from
 * elsewhere (M4), and reduced motion, take the new value at once.
 */
export function useCountTo(value: number, scope = ""): number {
  const [shown, setShown] = useState(value);
  const painted = useRef(value);
  const chosen = useRef(scope);
  useLayoutEffect(() => {
    const own = chosen.current !== scope || ownChangeNow();
    chosen.current = scope;
    const from = painted.current;
    if (from === value) return;
    if (!own || still()) {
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
  }, [value, scope]);
  return shown;
}
