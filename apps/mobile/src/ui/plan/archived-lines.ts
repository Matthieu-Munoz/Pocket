// _Lignes archivées_ (plan.md § Archive and delete; patterns § Archive
// versus delete): the archived lines in Plan's group order, each with its
// group's avatar, the meta _Archivée_ and _Désarchiver_. A line of an
// archived group brings its group back first, as the web does.
import {
  type Group,
  type Id,
  type Line,
  lineIcon,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import type { EndedLine } from "./ended-lines";
import { PLAN_MENU_COPY } from "./plan-menu-copy";

export const ARCHIVED_LINES_COPY = {
  title: "Lignes archivées",
  empty: "Aucune ligne archivée.",
  meta: "Archivée",
  unarchive: "Désarchiver",
} as const;

export type ArchivedLineItem = {
  line: Line;
  group: Group | null;
  /** The tile: the line's own icon, else its group's (D14.6), on the group's colour. */
  avatar: Pick<Group, "icon" | "color"> | null;
  meta: string;
  spoken: string;
  /** _Désarchiver Box_: the button's label for the screen reader. */
  unarchiveLabel: string;
};

export function archivedLineItems(
  lines: readonly Line[],
  groups: readonly Group[],
): ArchivedLineItem[] {
  // Plan's group order (plan-data.ts): by sortOrder, whatever the cache's.
  const order = new Map(
    [...groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id as string, i]),
  );
  const byId = new Map(groups.map((g) => [g.id as string, g]));
  return lines
    .map((line, i) => ({ line, i }))
    .filter(({ line }) => line.archivedAt !== null)
    .sort(
      (a, b) =>
        (order.get(a.line.groupId) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(b.line.groupId) ?? Number.MAX_SAFE_INTEGER) || a.i - b.i,
    )
    .map(({ line }) => {
      const group = byId.get(line.groupId) ?? null;
      return { line, group };
    })
    .map(({ line, group }) => ({
      line,
      group,
      avatar: group
        ? { icon: lineIcon(line, group), color: group.color }
        : null,
      meta: ARCHIVED_LINES_COPY.meta,
      spoken: `${line.name}, ${ARCHIVED_LINES_COPY.meta.toLocaleLowerCase("fr-FR")}.`,
      unarchiveLabel: `${ARCHIVED_LINES_COPY.unarchive} ${line.name}`,
    }));
}

export type EndedLineItem = Pick<
  ArchivedLineItem,
  "line" | "avatar" | "meta" | "spoken"
>;

/** The lines that ended: _Terminé en juin_, the row opens the editor. */
export function endedLineItems(
  ended: readonly EndedLine[],
  groups: readonly Group[],
  current: MonthKey,
): EndedLineItem[] {
  return ended.map(({ line, last }) => {
    const group = groups.find((g) => g.id === line.groupId);
    const meta = PLAN_MENU_COPY.endedIn(last, current);
    return {
      line,
      avatar: group
        ? { icon: lineIcon(line, group), color: group.color }
        : null,
      meta,
      spoken: `${line.name}, ${meta.toLocaleLowerCase("fr-FR")}.`,
    };
  });
}

/**
 * The month _Voir les opérations_ opens on: an archived line's latest one
 * with an operation (this month has none); null without any.
 */
export function lastOperationMonth(
  transactions: readonly Pick<
    Transaction,
    "lineId" | "deletedAt" | "countsFor"
  >[],
  lineId: Id,
): MonthKey | null {
  return (
    transactions
      .flatMap((t) =>
        t.lineId === lineId && t.deletedAt === null && t.countsFor
          ? [t.countsFor]
          : [],
      )
      .sort()
      .at(-1) ?? null
  );
}
