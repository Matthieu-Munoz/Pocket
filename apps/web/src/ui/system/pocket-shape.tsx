"use client";

import { pocketPath } from "@pocket/shared";
import type { GroupColor } from "@pocket/tokens";
import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cx } from "./cx";

export type PocketTone = "brand" | "object" | GroupColor;

/** The tokens of its background and of what stands on it (always emitted: `@theme static`). */
function toneTokens(tone: PocketTone): [fill: string, content: string] {
  if (tone === "brand") return ["brand", "on-brand"];
  if (tone === "object") return ["object", "on-surface"];
  return [`group-${tone}-fill`, `group-${tone}-on-fill`];
}

/**
 * The pocket outline as a CSS border radius: `topRadius` corners on top, and
 * two quarter-ellipses of `width / 2` by `depth` that meet in the middle of
 * the bottom, i.e. the same elliptical arc pocketPath draws. Used before a
 * PocketShape has measured itself, and by objects whose press base is a
 * shadow (the Add button).
 */
export function pocketRadius({
  topRadius,
  depth,
}: {
  topRadius: number;
  /** px; omitted, a quarter of the height (`pocketCardDepth`). */
  depth?: number;
}): string {
  const r = `${topRadius}px`;
  const d = depth === undefined ? "25%" : `${depth}px`;
  return `${r} ${r} 50% 50% / ${r} ${r} ${d} ${d}`;
}

/**
 * A pocket card's default depth: about a quarter of its height
 * (05-shape-elevation § Drawing it; 300 × 160 → 40).
 */
export function pocketCardDepth(height: number): number {
  return height / 4;
}

export type PocketShapeProps = {
  tone: PocketTone;
  /** The flat top's corners, px (16dp on the hero card). */
  topRadius?: number;
  /** How far the rounded bottom curves up from the bottom edge, px; a quarter of the height by default. */
  depth?: number;
  className?: string;
  children?: ReactNode;
};

/**
 * Pocket's signature form (rebrand § Shape): a flat top with rounded
 * corners, straight sides and an arched bottom, in a brand, object or group
 * tone. It measures itself and draws pocketPath behind its children; until
 * it has measured (server render), the same outline comes from a border
 * radius. Never on line or account avatars.
 */
export function PocketShape({
  tone,
  topRadius = 16,
  depth,
  className,
  children,
}: PocketShapeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setSize((s) =>
        s && s.width === width && s.height === height ? s : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [fill, content] = toneTokens(tone);
  return (
    <div
      ref={ref}
      className={cx(
        "relative isolate",
        !size && "bg-(--tone)",
        "text-(--on-tone)",
        className,
      )}
      style={
        {
          "--tone": `var(--color-${fill})`,
          "--on-tone": `var(--color-${content})`,
          borderRadius: size ? undefined : pocketRadius({ topRadius, depth }),
        } as CSSProperties
      }
    >
      {size && size.width > 0 && size.height > 0 ? (
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 size-full"
          viewBox={`0 0 ${size.width} ${size.height}`}
        >
          <path
            className="fill-(--tone)"
            d={pocketPath({
              width: size.width,
              height: size.height,
              topRadius,
              depth: depth ?? pocketCardDepth(size.height),
            })}
          />
        </svg>
      ) : null}
      {children}
    </div>
  );
}
