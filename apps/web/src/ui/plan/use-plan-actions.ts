"use client";
// Plan's writes on groups and lines, and the menus that start them (WP-19:
// out of app/(app)/plan/plan-screen.tsx, unchanged). The screen keeps the
// routing; `PlanDialogs` draws the asks this holds.
import {
  type Group,
  type Id,
  type Line,
  type LineKind,
  type LineOverride,
  newId,
} from "@pocket/shared";
import { type RefObject, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import type { IconName } from "@/ui/system/icon-names";
import type { MenuItem, MenuSection } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  bandNeighbour as bandNeighbourOf,
  groupMovePatches,
} from "./group-moves";
import { type GroupLook, nextGroupColor } from "./group-style";
import { neighbourAfterRemoval } from "./list-nav";
import { useStoreWriter } from "./local-data";
import type { PlanView } from "./plan-view";
import { saveGroup as saveGroupLook } from "./plan-writes";

/** The two panes share the page from large, below that the editor replaces the list. */
export const LARGE = "(min-width: 75rem)";
export const isLarge = () =>
  typeof window !== "undefined" && window.matchMedia(LARGE).matches;

/** The line's create body, for undoing a delete (same id, same place). */
function recreateBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

export type GroupEditorState = {
  group: Group | null;
  /** The group's id; a new group's is chosen when the editor opens, so a retry reuses it. */
  id: Id;
  look: GroupLook;
} | null;

export type PlanActions = ReturnType<typeof usePlanActions>;

export function usePlanActions(ctx: {
  view: PlanView;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  archivedLines: Line[];
  overrides: LineOverride[];
  /** A line's live operations (a row's menu asks before deleting). */
  countOperations: (lineId: Id) => number;
  /** The list's rows, in reading order. */
  rowIds: readonly string[];
  href: (extra?: Record<string, string | undefined>) => string;
  /** In-app navigation that asks first with unsaved changes. */
  navigate: (to: string) => boolean;
  /** Navigation after a write. */
  go: (to: string) => void;
  dirty: RefObject<boolean>;
}) {
  const { view, groups, lines, rowIds, href, navigate, go, dirty } = ctx;
  const snackbar = useSnackbar();
  const writer = useStoreWriter();
  const { run } = writer;
  const [groupEditor, setGroupEditor] = useState<GroupEditorState>(null);
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);

  const fail = (error: unknown) => {
    snackbar.show(apiErrorMessage(error));
  };

  // ---- groups ----

  const allGroups = [...groups, ...ctx.archivedGroups];
  /** The other live groups, whose colors the editor marks. */
  const otherGroups = groups.filter((g) => g.id !== groupEditor?.id);
  const linesOf = (groupId: string) => [
    ...lines.filter((l) => l.groupId === groupId),
    ...ctx.archivedLines.filter((l) => l.groupId === groupId),
  ];

  /** Throws on failure: the dialog shows the message with _Réessayer_ (R13). */
  const saveGroup = async (look: GroupLook) => {
    if (!groupEditor) return;
    await saveGroupLook(writer, {
      groupId: groupEditor.group?.id ?? null,
      id: groupEditor.id,
      look,
    });
    setGroupEditor(null);
  };

  // A group moves among its band's groups only (plan.md, `group-moves`).
  const bandOf = new Map<string, LineKind>(
    view.bands.flatMap((b) => b.groups.map((g) => [g.group.id, b.kind])),
  );
  const bandNeighbour = (group: Group, by: -1 | 1) =>
    bandNeighbourOf(groups, bandOf, group, by);

  const moveGroup = async (group: Group, by: -1 | 1) => {
    const patches = groupMovePatches(groups, bandOf, group, by);
    if (patches.length === 0) return;
    try {
      for (const { id, sortOrder } of patches) {
        await run({ type: "group.patch", id, body: { sortOrder } });
      }
    } catch (error) {
      fail(error);
    }
  };

  const archiveGroup = async (group: Group) => {
    try {
      await run({ type: "group.archive", id: group.id });
    } catch (error) {
      fail(error);
    }
  };

  const deleteGroup = async (group: Group) => {
    if (linesOf(group.id).length > 0) {
      snackbar.show("Déplace ou supprime ses lignes d’abord.");
      return;
    }
    try {
      await run({ type: "group.delete", id: group.id });
      snackbar.show("Groupe supprimé", {
        label: "Annuler",
        onAction: () => {
          run({
            type: "group.create",
            body: {
              id: group.id,
              name: group.name,
              icon: group.icon,
              color: group.color,
              sortOrder: group.sortOrder,
            },
          }).catch(fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  const editGroup = (group: Group) =>
    setGroupEditor({
      group,
      id: group.id,
      look: {
        name: group.name,
        icon: group.icon as IconName,
        color: group.color,
      },
    });

  /** _Monter_ / _Descendre_ inside the group's band, left out at its edges. */
  const groupMoves = (group: Group): MenuItem[] => [
    ...(bandNeighbour(group, -1)
      ? [
          {
            label: "Monter",
            icon: "expand_less",
            onSelect: () => void moveGroup(group, -1),
          } satisfies MenuItem,
        ]
      : []),
    ...(bandNeighbour(group, 1)
      ? [
          {
            label: "Descendre",
            icon: "expand_more",
            onSelect: () => void moveGroup(group, 1),
          } satisfies MenuItem,
        ]
      : []),
  ];

  const archiveGroupItem = (group: Group): MenuItem => {
    const activeLines = lines.filter((l) => l.groupId === group.id).length;
    return {
      label: "Archiver le groupe",
      icon: "inventory_2",
      onSelect: () =>
        activeLines > 0
          ? setArchiveAsk({ group, lines: activeLines })
          : void archiveGroup(group),
    };
  };

  const groupMenu = (group: Group): MenuItem[] => [
    {
      label: "Modifier le groupe",
      icon: "edit",
      onSelect: () => editGroup(group),
    },
    {
      label: "Ajouter une ligne",
      icon: "add",
      onSelect: () => navigate(href({ line: "new", group: group.id })),
    },
    ...groupMoves(group),
    archiveGroupItem(group),
    {
      label: "Supprimer",
      icon: "delete",
      destructive: true,
      onSelect: () => void deleteGroup(group),
    },
  ];

  const newGroup = () =>
    setGroupEditor({
      group: null,
      id: newId(),
      look: {
        name: "",
        icon: "cottage",
        color: nextGroupColor(allGroups.map((g) => g.color)),
      },
    });

  // ---- lines ----

  const moveLine = async (line: Line, by: -1 | 1) => {
    const siblings = lines
      .filter((l) => l.groupId === line.groupId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const i = siblings.findIndex((l) => l.id === line.id);
    const j = i + by;
    const other = siblings[j];
    if (i < 0 || !other) return;
    siblings[i] = other;
    siblings[j] = line;
    try {
      for (const [index, l] of siblings.entries()) {
        if (l.sortOrder !== index) {
          await run({
            type: "line.patch",
            id: l.id,
            body: { sortOrder: index },
          });
        }
      }
    } catch (error) {
      fail(error);
    }
  };

  /**
   * Where the selection goes once `line` leaves the list: the next row (or
   * the previous at the end) from large; the list itself below (patterns §
   * List-detail, Rules).
   */
  const afterRemoval = (line: Line) => {
    const next = isLarge() ? neighbourAfterRemoval(rowIds, line.id) : null;
    return href({ line: next ?? undefined });
  };

  const archiveLine = async (line: Line) => {
    try {
      await run({ type: "line.archive", id: line.id });
      dirty.current = false;
      go(afterRemoval(line));
      snackbar.show("Ligne archivée", {
        label: "Annuler",
        onAction: () => {
          run({ type: "line.unarchive", id: line.id }).then(() => {
            go(isLarge() ? href({ line: line.id }) : href());
          }, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  /**
   * Deletes the line. Without history it offers undo; after the
   * confirmation dialog (history) it doesn't: never confirm then also offer
   * undo (patterns § Dialog rules), and undo couldn't put the operations back
   * on the line anyway.
   */
  const deleteLine = async (line: Line, withUndo: boolean) => {
    const saved = ctx.overrides.filter((o) => o.lineId === line.id);
    try {
      await run({ type: "line.delete", id: line.id });
      dirty.current = false;
      go(afterRemoval(line));
      if (!withUndo) return;
      snackbar.show("Ligne supprimée", {
        label: "Annuler",
        onAction: () => {
          (async () => {
            await run({ type: "line.create", body: recreateBody(line) });
            for (const o of saved) {
              await run({
                type: "lineOverride.put",
                lineId: line.id,
                month: o.month,
                body: { amount: o.amount },
              });
            }
          })().then(() => {
            go(isLarge() ? href({ line: line.id }) : href());
          }, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  /** The group a line is the only row of this month (P4), or null. */
  const oneLineGroupOf = (line: Line): Group | null => {
    const shown = view.groups.find((g) => g.group.id === line.groupId);
    return shown && shown.rows.length === 1 && !shown.group.archivedAt
      ? shown.group
      : null;
  };

  /**
   * The editor's `more_vert` menu (plan.md § Line editor): _Archiver la
   * ligne_, then for a one-line group a _Groupe_ section with the group's
   * actions (P4), then _Supprimer la ligne_ after a divider. A one-line
   * group's row opens it on right-click.
   */
  const lineMenu = (line: Line, count: number | null): MenuSection[] => {
    const alone = oneLineGroupOf(line);
    const sections: MenuSection[] = [{ items: lineItems(line, count, !alone) }];
    if (alone) {
      sections.push({
        title: "Groupe",
        items: [
          {
            label: "Modifier le groupe",
            icon: "edit",
            onSelect: () => editGroup(alone),
          },
          ...groupMoves(alone),
          archiveGroupItem(alone),
        ],
      });
    }
    return sections;
  };

  /** With operations, the dialog; without, deleted with undo (plan.md § Archive and delete). */
  const askDelete = async (line: Line, known: number | null) => {
    try {
      const count = known ?? ctx.countOperations(line.id as Id);
      if (count > 0) setDeleteAsk({ line, count });
      else await deleteLine(line, true);
    } catch (error) {
      fail(error);
    }
  };

  const lineItems = (
    line: Line,
    /** The line's operations, null when not known yet (a row's menu). */
    count: number | null,
    movable: boolean,
  ): MenuItem[] => [
    ...(movable
      ? [
          {
            label: "Monter",
            icon: "expand_less",
            onSelect: () => void moveLine(line, -1),
          } satisfies MenuItem,
          {
            label: "Descendre",
            icon: "expand_more",
            onSelect: () => void moveLine(line, 1),
          } satisfies MenuItem,
        ]
      : []),
    {
      label: "Archiver la ligne",
      icon: "inventory_2",
      onSelect: () => void archiveLine(line),
    },
    {
      label: "Supprimer la ligne",
      icon: "delete",
      destructive: true,
      onSelect: () => void askDelete(line, count),
    },
  ];

  /** An archived line back, its group too when that was archived. */
  const unarchiveLine = async (line: Line) => {
    const group = allGroups.find((g) => g.id === line.groupId);
    try {
      if (group?.archivedAt) {
        await run({ type: "group.unarchive", id: group.id });
      }
      await run({ type: "line.unarchive", id: line.id });
    } catch (error) {
      fail(error);
    }
  };

  return {
    otherGroups,
    allGroups,
    groupEditor,
    setGroupEditor,
    archiveAsk,
    setArchiveAsk,
    deleteAsk,
    setDeleteAsk,
    saveGroup,
    newGroup,
    groupMenu,
    archiveGroup,
    archiveLine,
    deleteLine,
    lineMenu,
    unarchiveLine,
  };
}
