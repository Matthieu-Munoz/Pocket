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
import { PLAN_COPY as C } from "./copy";
import { type GroupLook, nextGroupColor } from "./group-style";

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

/**
 * The line's `more_vert` menu (plan.md § Line editor): _Archiver la ligne_;
 * when the line is its group's only row, the group's actions in a section
 * headed _Groupe_ (_Modifier le groupe_, _Déplacer_, _Archiver le groupe_);
 * then after a divider _Supprimer la ligne_, last, in `error`. The editor's `more_vert` and a
 * one-line group's long-press on Plan open this same menu (audit P4).
 */
export function lineMenu({
  archiveLine,
  deleteLine,
  group,
}: {
  archiveLine: () => void;
  deleteLine: () => void;
  /** The line is its group's only row in the month: the group has no header. */
  group: {
    edit: () => void;
    /** Null for the only group of its band: nothing to change places with. */
    move: (() => void) | null;
    archive: () => void;
  } | null;
}): MenuSection[] {
  return [
    { items: [{ label: C.archiveLine, onPress: archiveLine }] },
    ...(group
      ? [
          {
            title: C.group,
            items: [
              { label: C.editGroup, onPress: group.edit },
              ...(group.move ? [{ label: C.move, onPress: group.move }] : []),
              { label: C.archiveGroup, onPress: group.archive },
            ],
          },
        ]
      : []),
    { items: [{ label: C.deleteLine, danger: true, onPress: deleteLine }] },
  ];
}
