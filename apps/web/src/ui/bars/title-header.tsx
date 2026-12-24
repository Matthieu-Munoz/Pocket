"use client";

import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { SyncSegment } from "./sync-segment";
import { useRangeSync } from "./use-range-sync";

/**
 * A title with a line under it and no month (bars spec § Header, Comptes):
 * one 66px row, the title in headlineSmall (headlineLarge from 600px) with
 * _Soldes au 10 déc._ under it, then the range line's sync segment
 * (_· hors ligne_, _· envoi…_; `useRangeSync`).
 */
export function TitleHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  const status = useRangeSync();
  return (
    <header
      className={cx(
        "flex min-h-month-header items-center gap-1.5 ps-4 pe-1 max-narrow:flex-wrap medium:px-0 medium:pt-10 medium:pb-6",
        "-mx-4 medium:mx-0",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col max-narrow:flex-auto">
        <h1 className="truncate max-compact-small:whitespace-normal text-headline-small text-on-surface medium:text-headline-large">
          {title}
        </h1>
        <p className="flex whitespace-nowrap max-compact-small:flex-wrap max-compact-small:whitespace-normal text-body-small text-on-surface-variant medium:text-body-medium">
          <span className="min-w-0 truncate max-compact-small:whitespace-normal">
            {subtitle}
          </span>
          <Reveal
            as="span"
            fade
            show={status !== null}
            swap={status ?? ""}
            className="shrink-0 whitespace-pre"
          >
            {" · "}
            <SyncSegment>{status}</SyncSegment>
          </Reveal>
        </p>
      </div>
      {actions ? (
        <div className={cx("flex shrink-0 items-center", TOOLTIPS_END)}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
