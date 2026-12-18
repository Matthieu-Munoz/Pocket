"use client";

import { formatMoney, type Group, type Id, type Line } from "@pocket/shared";
import { useState } from "react";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { GroupAvatar } from "./group-avatar";
import { lineIcon } from "./line-icon";

/**
 * _Lignes archivées_ (`/plan?archived=1`), each with _Désarchiver_. The
 * title says they are archived, so a row says its group and its last
 * planned amount in pencil (WP-17). The way back is the compact row's
 * arrow; from medium the title stands alone and the rail leads back (RC3).
 */
export function ArchivedLines({
  groups,
  lines,
  onUnarchive,
}: {
  groups: Group[];
  lines: Line[];
  onUnarchive: (line: Line) => Promise<void>;
}) {
  const [busy, setBusy] = useState<Id | null>(null);
  return (
    <div className={MONTH_COLUMN}>
      <TopAppBar
        title="Lignes archivées"
        back={{ label: "Retour", href: "/plan" }}
      />
      {lines.length === 0 ? (
        <EmptyState variant="section" title="Aucune ligne archivée." />
      ) : (
        <ul className="flex flex-col">
          {lines.map((line) => {
            const group = groups.find((g) => g.id === line.groupId);
            const meta = [group?.name, formatMoney(line.amount)]
              .filter(Boolean)
              .join(" · ");
            return (
              <li
                key={line.id}
                className="flex min-h-14 items-center gap-3 py-2"
              >
                {group ? (
                  <GroupAvatar
                    color={group.color}
                    icon={lineIcon(line, group)}
                    size="dense"
                  />
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-large text-on-surface max-compact-small:whitespace-normal">
                    {line.name}
                  </span>
                  <span className="text-body-medium text-pencil">{meta}</span>
                </span>
                <Button
                  variant="text"
                  loading={busy === line.id}
                  aria-label={`Désarchiver ${line.name}`}
                  onClick={async () => {
                    setBusy(line.id);
                    await onUnarchive(line);
                    setBusy(null);
                  }}
                >
                  Désarchiver
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
