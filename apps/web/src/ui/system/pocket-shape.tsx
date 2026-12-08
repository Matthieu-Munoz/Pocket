"use client";

import { pocketPath } from "@pocket/shared";
import type { GroupColor } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { cx } from "./cx";

export type PocketTone = "brand" | "object" | GroupColor;

/** Full class names, so Tailwind sees them in the source. */
const TONES: Record<PocketTone, { bg: string; fill: string; text: string }> = {
  brand: { bg: "bg-brand", fill: "fill-brand", text: "text-on-brand" },
  object: { bg: "bg-object", fill: "fill-object", text: "text-on-surface" },
  ardoise: {
    bg: "bg-group-ardoise-fill",
    fill: "fill-group-ardoise-fill",
    text: "text-group-ardoise-on-fill",
  },
  bleuet: {
    bg: "bg-group-bleuet-fill",
    fill: "fill-group-bleuet-fill",
    text: "text-group-bleuet-on-fill",
  },
  lagon: {
    bg: "bg-group-lagon-fill",
    fill: "fill-group-lagon-fill",
    text: "text-group-lagon-on-fill",
  },
  menthe: {
    bg: "bg-group-menthe-fill",
    fill: "fill-group-menthe-fill",
    text: "text-group-menthe-on-fill",
  },
  olive: {
    bg: "bg-group-olive-fill",
    fill: "fill-group-olive-fill",
    text: "text-group-olive-on-fill",
  },
  mimosa: {
    bg: "bg-group-mimosa-fill",
    fill: "fill-group-mimosa-fill",
    text: "text-group-mimosa-on-fill",
  },
  abricot: {
    bg: "bg-group-abricot-fill",
    fill: "fill-group-abricot-fill",
    text: "text-group-abricot-on-fill",
  },
  cacao: {
    bg: "bg-group-cacao-fill",
    fill: "fill-group-cacao-fill",
    text: "text-group-cacao-on-fill",
  },
  pivoine: {
    bg: "bg-group-pivoine-fill",
    fill: "fill-group-pivoine-fill",
    text: "text-group-pivoine-on-fill",
  },
  lilas: {
    bg: "bg-group-lilas-fill",
    fill: "fill-group-lilas-fill",
    text: "text-group-lilas-on-fill",
  },
};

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

  const t = TONES[tone];
  return (
    <div
      ref={ref}
      className={cx("relative isolate", !size && t.bg, t.text, className)}
      style={
        size ? undefined : { borderRadius: pocketRadius({ topRadius, depth }) }
      }
    >
      {size && size.width > 0 && size.height > 0 ? (
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 size-full"
          viewBox={`0 0 ${size.width} ${size.height}`}
        >
          <path
            className={t.fill}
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
