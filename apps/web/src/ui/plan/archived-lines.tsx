"use client";

import {
  formatMoney,
  type Group,
  type Id,
  type Line,
  lineIcon,
  type MonthKey,
  monthWords,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, type Ref, useState } from "react";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { TopAppBar } from "@/ui/system/top-app-bar";
import type { EndedLine } from "./ended-lines";
import { GroupAvatar } from "./group-avatar";
import { focusAfterRow } from "./list-nav";

/**
 * _Lignes archivées_ (`/plan?archived=1`), each with _Désarchiver_ and its
 * menu; then the lines that ended, which open their editor, and the archived
 * groups. The title says they are archived, so a row says its group and its
 * last planned amount in pencil (WP-17). The way back is the compact row's
 * arrow; from medium the title stands alone and the rail leads back (RC3).
 */
export function ArchivedLines({
  ref,
  groups,
  archivedGroups,
  lines,
  ended,
  current,
  hrefFor,
  menuFor,
  onUnarchive,
  onUnarchiveGroup,
}: {
  ref?: Ref<HTMLDivElement>;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  ended: EndedLine[];
  current: MonthKey;
  hrefFor: (line: Line) => string;
  /** An archived line's menu. */
  menuFor: (line: Line, row: () => HTMLElement | null) => MenuItem[];
  onUnarchive: (line: Line) => Promise<void>;
  onUnarchiveGroup: (group: Group) => Promise<void>;
}) {
  const [busy, setBusy] = useState<Id | null>(null);
  const restore = (id: Id, name: string, work: () => Promise<void>) => (
    <Button
      variant="text"
      loading={busy === id}
      aria-label={`Désarchiver ${name}`}
      onClick={async (event) => {
        const focusNext = focusAfterRow(event.currentTarget);
        setBusy(id);
        await work();
        setBusy(null);
        focusNext();
      }}
    >
      Désarchiver
    </Button>
  );
  const groupOf = (line: Line) => groups.find((g) => g.id === line.groupId);
  const about = (line: Line, meta: (string | undefined)[]) => {
    const group = groupOf(line);
    return (
      <About
        avatar={
          group ? (
            <GroupAvatar
              color={group.color}
              icon={lineIcon(line, group)}
              size="dense"
            />
          ) : null
        }
        name={line.name}
        meta={[group?.name, ...meta].filter(Boolean).join(" · ")}
      />
    );
  };
  return (
    <div
      ref={ref}
      data-plan-archives=""
      data-rows-home=""
      className={MONTH_COLUMN}
    >
      <TopAppBar
        title="Lignes archivées"
        back={{ label: "Retour", href: "/plan" }}
      />
      {lines.length === 0 ? (
        <div data-row="">
          <EmptyState variant="lock" title="Aucune ligne archivée." />
        </div>
      ) : (
        <ul className="flex flex-col">
          {lines.map((line) => (
            <li key={line.id} id={rowId(line)} data-row="" className={ROW}>
              {about(line, [formatMoney(line.amount)])}
              {restore(line.id, line.name, () => onUnarchive(line))}
              <Menu
                label={`Plus d’actions pour ${line.name}`}
                items={menuFor(line, () =>
                  document.getElementById(rowId(line)),
                )}
              />
            </li>
          ))}
        </ul>
      )}
      {ended.length > 0 ? (
        <ul className="mt-6 flex flex-col border-divider border-t pt-2">
          {ended.map(({ line, last }) => (
            <li key={line.id} data-row="">
              <Link
                href={hrefFor(line)}
                className={`${ROW} state-layer rounded-small`}
              >
                {about(line, [`Terminé en ${monthWords(last, current)}`])}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {archivedGroups.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-title-medium text-on-surface">
            Groupes archivés
          </h2>
          <ul className="flex flex-col">
            {archivedGroups.map((group) => (
              <li key={group.id} data-row="" className={ROW}>
                <About
                  avatar={
                    <GroupAvatar
                      color={group.color}
                      icon={group.icon}
                      size="dense"
                    />
                  }
                  name={group.name}
                />
                {restore(group.id, group.name, () => onUnarchiveGroup(group))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

const rowId = (line: Line) => `archive-${line.id}`;
const ROW = "flex min-h-14 items-center gap-3 py-2";

function About({
  avatar,
  name,
  meta,
}: {
  avatar: ReactNode;
  name: string;
  meta?: string;
}) {
  return (
    <>
      {avatar}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-large text-on-surface wrap-break-word">
          {name}
        </span>
        {meta ? (
          <span className="text-body-medium text-pencil">{meta}</span>
        ) : null}
      </span>
    </>
  );
}
