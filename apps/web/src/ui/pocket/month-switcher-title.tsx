"use client";

import type { MonthKey } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { type CSSProperties, useId, useState } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { useConfirmLeave } from "./leave-guard";
import { MonthList } from "./month-list";
import type { MonthListRow } from "./month-list-logic";
import { HIGHLIGHTED, StatusDot } from "./month-parts";

export type MonthSwitcherTitleProps = {
  title: string;
  /** _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._ */
  spoken: string;
  isCurrent: boolean;
  closed: boolean;
  rows: MonthListRow[];
  /** Links: each month's URL (strings, so a Server Component can pass them). */
  hrefs?: Partial<Record<MonthKey, string>>;
  onChange?: (month: MonthKey) => void;
  /** The current month, for _Revenir à ce mois-ci_ when another one is shown. */
  current: MonthKey;
};

/**
 * The month switcher's title button (name, status dot, `expand_more`) and the
 * month list it opens (pocket-components § Month switcher).
 */
export function MonthSwitcherTitle({
  title,
  spoken,
  isCurrent,
  closed,
  rows,
  hrefs,
  onChange,
  current,
}: MonthSwitcherTitleProps) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const confirmLeave = useConfirmLeave();
  const anchor = `--month${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // Unsaved changes on the page ask first (patterns § Leaving unsaved changes).
  const go = (month: MonthKey) =>
    confirmLeave(() => {
      const href = hrefs?.[month];
      if (href) router.push(href);
      else onChange?.(month);
    });

  return (
    <>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={spoken}
        onClick={() => setOpen(true)}
        className="state-layer touch-target flex items-center gap-2 rounded-small px-1"
        style={{ anchorName: anchor } as CSSProperties}
      >
        {/* The current month is marked with the highlighter (rebrand § Surligneur; D21: a text-box fill). */}
        <span className={cx(isCurrent && HIGHLIGHTED)}>{title}</span>
        <StatusDot closed={closed} />
        <Icon name="expand_more" className="text-on-surface-variant" />
      </button>
      <MonthList
        open={open}
        onClose={() => setOpen(false)}
        title="Choisir un mois"
        rows={rows}
        onSelect={go}
        onBack={isCurrent ? undefined : () => go(current)}
        anchor={anchor}
      />
    </>
  );
}
