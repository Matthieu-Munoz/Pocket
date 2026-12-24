// What Plan's write flows need besides the API calls themselves (plan.md §
// Archive and delete, § Group editor): the delete dialog's operation count,
// the body that undoes a delete, the group editor's draft rules, and the
// line's menu that the editor and a one-line group's row share. Pure.
import {
  type Group,
  type GroupColor,
  type Id,
  type Line,
  SCHEMA_MESSAGES,
  type Transaction,
} from "@pocket/shared";
import type { MenuSection } from "../system/OverflowMenu";
import { ARCHIVED_LINES_COPY } from "./archived-lines";
import { PLAN_COPY as C } from "./copy";
import { type GroupLook, nextGroupColor } from "./group-style";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";

/**
 * How many operations a line has, every month included (the local store
 * holds them all): _Ses 46 opérations passeront hors plan._
 */
export function countLineOperations(
  transactions: readonly Pick<Transaction, "lineId" | "deletedAt">[],
  lineId: Id,
): number {
  return transactions.filter((t) => t.lineId === lineId && t.deletedAt === null)
    .length;
}

/** The create body that puts a deleted line back, same id (_Annuler_). */
export function recreateLineBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

/** _Nouveau groupe_: no name yet, the next unused color (02-color § Group colors). */
export function newGroupLook(groups: readonly Group[]): GroupLook {
  const used: GroupColor[] = groups
    .filter((g) => g.archivedAt === null)
    .map((g) => g.color);
  return { name: "", icon: "cottage", color: nextGroupColor(used) };
}

/**
 * The look the group sheet opened on, kept for as long as it is open
 * (ledger Y11): a sync that adds a group (the next color moves) or renames
 * this one elsewhere neither resets what is typed nor makes an untouched
 * sheet look changed. `opened` is what the sheet started with, null at first.
 */
export function groupSheetStart(
  opened: GroupLook | null,
  group: Pick<Group, "name" | "icon" | "color"> | null,
  groups: readonly Group[],
): GroupLook {
  if (opened) return opened;
  return group
    ? { name: group.name, icon: group.icon, color: group.color }
    : newGroupLook(groups);
}

/** _Donne un nom à ce groupe_ when the name is blank. */
export function groupNameError(name: string): string | null {
  return name.trim() === "" ? SCHEMA_MESSAGES.groupName : null;
}

export function groupLookChanged(start: GroupLook, now: GroupLook): boolean {
  return (
    start.name !== now.name ||
    start.icon !== now.icon ||
    start.color !== now.color
  );
}

/** A new group's body: the trimmed name, last in the plan's order. */
export function groupWriteBody(look: GroupLook, groups: readonly Group[]) {
  return {
    name: look.name.trim(),
    icon: look.icon,
    color: look.color,
    sortOrder: groups.length,
  };
}

/** A group can be deleted only when it has no lines, archived ones included. */
export function groupDeletable(groupId: Id, lines: readonly Line[]): boolean {
  return !lines.some((l) => l.groupId === groupId);
}

/**
 * _Archiver le groupe_: the confirm dialog's subject when the group has
 * active lines (_Archiver « Sorties » et ses 2 lignes ?_); null when it has
 * none, archived directly (plan.md § Group editor).
 */
export function groupArchiveAsk(
  group: Group,
  lines: readonly Line[],
): { group: Group; lines: number } | null {
  const active = lines.filter(
    (l) => l.groupId === group.id && l.archivedAt === null,
  ).length;
  return active > 0 ? { group, lines: active } : null;
}

type Action = (() => void) | null;

/**
 * The line's `more_vert` menu (plan.md § Line editor): what the line does
 * this month, then the line itself, _Archiver la ligne_ last (_Désarchiver_
 * once it is); when its group has no header, whose menu would be nowhere
 * else, the group's actions in a section headed _Groupe_;
 * then after a divider _Supprimer la ligne_, last, in `error`. The editor's
 * `more_vert` and the row's long-press on Plan open this same menu (audit
 * P4). An action the screen doesn't give, or that can't be used now (null),
 * is left out.
 */
export function lineMenu({
  archiveLine,
  deleteLine,
  group,
  ...a
}: {
  /** The line's operations in the month shown. */
  operations?: Action;
  /** Add with the line set: a spending line, in the current month. */
  addExpense?: Action;
  takeFrom?: Action;
  skip?: Action;
  /** _Déplacer en janvier_: a purchase with no date, not made yet. */
  postpone?: { label: string; onPress: () => void } | null;
  /** The pot or the loan the line pays, in Comptes. */
  places?: readonly { name: string; open: () => void }[];
  rename?: Action;
  duplicate?: Action;
  /** Null at the edge of the lines drawn beside it. */
  moveUp?: Action;
  moveDown?: Action;
  /** Null for a line already archived, which has the next one instead. */
  archiveLine: Action;
  unarchiveLine?: Action;
  deleteLine: () => void;
  /** The group has no header of its own in the month: too few rows to fold. */
  group: {
    edit: () => void;
    addLine?: Action;
    /** Null for the only group of its band: nothing to change places with. */
    move: (() => void) | null;
    archive: () => void;
  } | null;
}): MenuSection[] {
  const item = (label: string, onPress: Action | undefined) =>
    onPress ? [{ label, onPress }] : [];
  const month = [
    ...item(M.operations, a.operations),
    ...item(M.addExpense, a.addExpense),
    ...item(M.takeFrom, a.takeFrom),
    ...(a.postpone ? [a.postpone] : []),
    ...item(M.skip, a.skip),
    ...(a.places ?? []).flatMap(({ name, open }) => item(M.see(name), open)),
  ];
  return [
    ...(month.length > 0 ? [{ items: month }] : []),
    {
      items: [
        ...item(M.rename, a.rename),
        ...item(M.duplicate, a.duplicate),
        ...item(C.moveUp, a.moveUp),
        ...item(C.moveDown, a.moveDown),
        ...item(C.archiveLine, archiveLine),
        ...item(ARCHIVED_LINES_COPY.unarchive, a.unarchiveLine),
      ],
    },
    ...(group
      ? [
          {
            title: C.group,
            items: [
              ...item(C.editGroup, group.edit),
              ...item(C.addLine, group.addLine),
              ...item(C.move, group.move),
              ...item(C.archiveGroup, group.archive),
            ],
          },
        ]
      : []),
    { items: [{ label: C.deleteLine, danger: true, onPress: deleteLine }] },
  ];
}
