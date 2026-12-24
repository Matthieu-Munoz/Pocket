"use client";
import { type ReactNode, type Ref, useLayoutEffect, useRef } from "react";
import { cx } from "./cx";
import { useKept } from "./use-kept";
import { settled, webSpring } from "./web-motion";

/**
 * What comes and goes in the flow (06-motion § Other changes): an error, a
 * helper line, a banner, a clear button. It opens its height and fades in,
 * and leaves within 150ms; reduced motion, the fade alone. There from the
 * start, it is at rest. Nothing is in the page while it is hidden, so a live
 * region announces it as it always did, and what leaves is inert.
 *
 * `fade`: no height, for something beside a control (an icon, a button).
 * `across`: in a row, its width in place of its height.
 * `swap`: when it changes while shown, the new content fades in (an error in
 * the place of a helper line). In a column with a `gap`, give it that gap:
 * `className="[--reveal-gap:--spacing(3)]"`.
 */
export function Reveal({
  show,
  fade = false,
  across,
  swap,
  atOnce,
  as: Tag = "div",
  className,
  inside,
  children,
}: {
  show: boolean;
  fade?: boolean;
  across?: boolean;
  swap?: string;
  /**
   * It leaves at once: what quotes a secret isn't held for its exit. `both`:
   * it comes at once too, where the browser's Back leads (M6).
   */
  atOnce?: boolean | "both";
  /** `li` only with `fade`: the row itself is what fades. */
  as?: "div" | "span" | "li";
  className?: string;
  /** The class of what it opens: a subgrid that keeps its rows' columns. */
  inside?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const { shown, leaving } = useKept(ref, show, children);
  // Moves only once it has been away on screen: not for what came while its
  // page was hidden, where layout effects don't run.
  const away = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows, or shows again
  useLayoutEffect(() => {
    away.current = !show;
    return () => {
      away.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!show) away.current = true;
  }, [show]);
  // Its entrance is over once it has settled, or its page is left: shown
  // again by Next, a page it kept is at rest.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!show || !el) return;
    let live = true;
    const rest = () => live && el.removeAttribute("data-in");
    settled(el).then(rest);
    return () => {
      rest();
      live = false;
    };
  }, [show]);
  const was = useRef(show ? swap : undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: as it shows, what it says is no change
  useLayoutEffect(() => {
    was.current = show ? swap : undefined;
  }, []);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = show ? swap : undefined;
    if (before !== undefined && show && before !== swap)
      ref.current?.animate([{ opacity: 0 }, {}], webSpring("effects-default"));
  }, [show, swap]);
  if (!show && (atOnce || !leaving)) return null;
  return (
    <Tag
      ref={ref as Ref<never>}
      data-in={(show && away.current && atOnce !== "both") || undefined}
      data-out={leaving || undefined}
      data-across={across}
      className={cx(fade ? "m-fade" : "m-reveal", className)}
    >
      {fade ? shown : <Tag className={inside}>{shown}</Tag>}
    </Tag>
  );
}
