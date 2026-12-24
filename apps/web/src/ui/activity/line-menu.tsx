"use client";
// The ⋮ of Activité filtered by a line (activity.md § Filtered by a line).
// Its items are the shared `lineActivityMenu`; the two sheets come on press
// (`line-sheets.tsx`), Plan's own.
import {
  type Id,
  type IsoDate,
  type LineActivityItem,
  lineActivityMenu,
  type MonthKey,
} from "@pocket/shared";
import { lazy, Suspense, useState } from "react";
import { useBundle } from "@/local/react";
import { addHref } from "@/ui/add/add-href";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { lineEditHref } from "./action-links";

export const loadLineSheets = () =>
  import("./line-sheets").then(({ LineSheets }) => ({ default: LineSheets }));
const LineSheets = lazy(loadLineSheets);

const ICONS: Record<LineActivityItem["action"]["kind"], IconName> = {
  add: "add",
  edit: "edit",
  overrideMonth: "edit_calendar",
  move: "swap_horiz",
};

export type LineSheetAsk = Extract<
  LineActivityItem["action"],
  { kind: "overrideMonth" | "move" }
>;

export function LineMenu({
  lineId,
  month,
  today,
}: {
  lineId: Id;
  month: MonthKey;
  today: IsoDate;
}) {
  const menu = useBundle(
    (state) => lineActivityMenu(state, { lineId, month, today }),
    [lineId, month, today],
  );
  // Asked once, the sheets stay: they keep what they show while they leave.
  const [ask, setAsk] = useState<LineSheetAsk | null>(null);
  const [asked, setAsked] = useState(false);
  if (!menu) return null;
  const items = menu.items.map(({ label, action }): MenuItem => {
    const base = { label, icon: ICONS[action.kind] };
    switch (action.kind) {
      case "add":
        return {
          ...base,
          href: addHref({ type: action.type, line: lineId, date: action.date }),
        };
      case "edit":
        return { ...base, href: lineEditHref(lineId, month) };
      default:
        return {
          ...base,
          onSelect: () => {
            setAsked(true);
            setAsk(action);
          },
        };
    }
  });
  return (
    <>
      <Menu items={items} />
      {asked ? (
        <Suspense fallback={null}>
          <LineSheets
            ask={ask}
            line={menu.line}
            month={month}
            today={today}
            onClose={() => setAsk(null)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
