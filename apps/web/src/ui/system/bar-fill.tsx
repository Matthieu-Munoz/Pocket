"use client";
import { type ComponentProps, useLayoutEffect, useRef } from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { cx } from "./cx";
import { webSpring } from "./web-motion";

/**
 * A bar's fill, level or stripes, always mounted, at zero too, so the first
 * euro and the last one move (06-motion § Other changes). At rest on arrival.
 * Its length moves when the person's own write, or another `scope` (the month
 * or the line they chose), changes it; a change from elsewhere takes its new
 * length at once and cross-fades. `big`: a pocket's split and level, on
 * `budget.plan`; every other bar is on `standard.spatial.default`.
 */
export function BarFill({
  scope = "",
  big = false,
  className,
  ...rest
}: { scope?: string; big?: boolean } & ComponentProps<"span">) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef<{ at: string; scope: string; copy: Node } | null>(null);
  const plays = useRef<Animation[]>([]);
  // What it draws: its lengths and its flags (data-some, data-off…).
  const at = JSON.stringify(rest);
  useLayoutEffect(() => {
    const el = ref.current;
    const before = was.current;
    if (!el || (before?.at === at && before.scope === scope)) return;
    was.current = { at, scope, copy: el.cloneNode() };
    for (const play of plays.current) play.finish();
    plays.current = [];
    if (!before || before.scope !== scope || ownChangeNow()) return;
    el.style.transition = "none";
    void el.offsetWidth;
    el.style.removeProperty("transition");
    const time = webSpring("effects-default");
    plays.current = [el.animate([{ opacity: 0 }, {}], time)];
    // A length out of the flow leaves in its own place.
    if (getComputedStyle(el).position !== "absolute") return;
    const old = before.copy as HTMLElement;
    old.setAttribute("data-row-out", "");
    el.before(old);
    const out = old.animate([{}, { opacity: 0 }], {
      ...time,
      fill: "forwards",
    });
    out.onfinish = () => old.remove();
    plays.current.push(out);
  }, [at, scope]);
  useLayoutEffect(
    () => () => {
      for (const play of plays.current) play.finish();
    },
    [],
  );
  return (
    <span
      ref={ref}
      {...rest}
      className={cx(big ? "m-bar-plan" : "m-bar", className)}
    />
  );
}
