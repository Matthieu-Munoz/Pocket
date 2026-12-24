"use client";
// Plan's writes on groups and lines, and the menus that start them (WP-19:
// out of app/(app)/plan/plan-screen.tsx, unchanged). The screen keeps the
// routing; `PlanDialogs` draws the asks this holds.
import {
  type Account,
  dueSkippedMessage,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type LineKind,
  type LineOverride,
  lineTypeOf,
  type MonthInput,
  type MonthKey,
  movedMessage,
  newId,
  type PlanBoard,
  type Pot,
  UNDATED_COPY,
} from "@pocket/shared";
import { type RefObject, useMemo, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { loanHref, potHref } from "@/ui/accounts/account-href";
import { lineActivityHref } from "@/ui/activity/links";
import type { IconName } from "@/ui/system/icon-names";
import type { MenuItem, MenuSection } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import type { Creations } from "./creations";
import {
  bandNeighbour as bandNeighbourOf,
  groupMovePatches,
} from "./group-moves";
import { type GroupLook, nextGroupColor } from "./group-style";
import { type LineMenuActions, lineMenuSections, moveItems } from "./line-menu";
import { lineMovePatches, lineNeighbour } from "./line-moves";
import { neighbourAfterRemoval } from "./list-nav";
import { useStoreWriter } from "./local-data";
import { monthActions, sourcesFor } from "./month-actions";
import type { Move, MoveAsk } from "./move-sheet";
import type { PlaceAsk } from "./place-dialog";
import type { PlanView } from "./plan-view";
import {
  putBackOverrides,
  saveGroup as saveGroupLook,
  skipMonth,
  type Undo,
  unarchiveCommand,
  undoably,
} from "./plan-writes";
import { useSend } from "./use-send";

/** The two panes share the page from large, below that the editor replaces the list. */
export const LARGE = "(min-width: 75rem)";
export const isLarge = () =>
  typeof window !== "undefined" && window.matchMedia(LARGE).matches;

export type GroupEditorState = {
  group: Group | null;
  /** The group's id; a new group's is chosen when the editor opens, so a retry reuses it. */
  id: Id;
  look: GroupLook;
  /** A new one goes on to the picker or the line that asked for it. */
  then?: (id: Id) => void;
} | null;

/** What takes the focus once `gone` has left the lists. */
export type AfterDelete = { gone: Id; focus: () => void };

export type PlanActions = ReturnType<typeof usePlanActions>;

export function usePlanActions(ctx: {
  view: PlanView;
  board: PlanBoard;
  /** The shown month's figures; a closed board's are the current month's. */
  input: MonthInput;
  month: MonthKey;
  current: MonthKey;
  today: IsoDate;
  accounts: readonly Account[];
  pots: readonly Pot[];
  /** The line whose editor is open. */
  selected: Line | null;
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
  /** Runs `work`, once the open draft is given up if there is one. */
  leaving: (work: () => void) => void;
  /** Navigation after a write. */
  go: (to: string) => void;
  dirty: RefObject<boolean>;
  /** The focus a deleted row leaves behind, taken once it has left. */
  afterDelete?: RefObject<AfterDelete | null>;
  /** That focus for a row of the list: its neighbour. */
  focusNear?: (line: Line) => () => void;
}) {
  const { view, board, groups, lines, rowIds, href, navigate, go, dirty } = ctx;
  const { input, month, current, today } = ctx;
  const snackbar = useSnackbar();
  const writer = useStoreWriter();
  const { run } = writer;
  const send = useSend();
  const [groupEditor, setGroupEditor] = useState<GroupEditorState>(null);
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
    after?: () => void;
  } | null>(null);

  const [moveAsk, setMoveAsk] = useState<MoveAsk | null>(null);
  const [placeAsk, setPlaceAsk] = useState<PlaceAsk | null>(null);

  const fail = (error: unknown) => {
    snackbar.show(apiErrorMessage(error));
  };
  /** The line whose editor is open now: an _Annuler_ may run after it changed. */
  const open = useRef(ctx.selected);
  open.current = ctx.selected;
  const shown = useRef(month);
  shown.current = month;
  /**
   * A write on these lines starts their open editor again, so its draft is
   * asked about first (patterns § Leaving unsaved changes).
   */
  const onLines = (ids: readonly Id[], work: () => void) =>
    open.current && ids.includes(open.current.id) ? ctx.leaving(work) : work();
  /** The same for one month's amount: the form holds the month shown's only. */
  const onAmount = (id: Id, of: MonthKey, work: () => void) =>
    shown.current === of ? onLines([id], work) : work();
  /** Said with its _Annuler_ (patterns § Undo), which writes on `ids`. */
  const done = (message: string, undo: Undo, ids: readonly Id[] = []) =>
    snackbar.show(message, {
      label: "Annuler",
      onAction: () => onLines(ids, () => void undo().catch(fail)),
    });

  const inMonth = useMemo(
    () => monthActions(input, { closed: board.closed, current, today }),
    [input, board.closed, current, today],
  );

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
    const { id, then } = groupEditor;
    setGroupEditor(null);
    then?.(id);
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

  /** `asked`: the dialog confirmed it, so nothing offers to undo it too. */
  const archiveGroup = async (group: Group, asked: boolean) => {
    try {
      await run({ type: "group.archive", id: group.id });
      if (ctx.selected?.groupId === group.id) {
        dirty.current = false;
        go(href());
      }
      if (asked) return;
      done("Groupe archivé", async () => {
        await run({ type: "group.unarchive", id: group.id });
      });
    } catch (error) {
      fail(error);
    }
  };

  /** An archived group back, with the lines archived with it. */
  const unarchiveGroup = async (group: Group) => {
    try {
      done(
        "Modification enregistrée",
        await undoably(
          { ...writer, send },
          { type: "group.unarchive", id: group.id },
        ),
        // One of them may be open by the time Annuler is pressed.
        ctx.archivedLines
          .filter((l) => l.groupId === group.id)
          .map((l) => l.id),
      );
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
      done("Groupe supprimé", async () => {
        const { id, name, icon, color, sortOrder } = group;
        await run({
          type: "group.create",
          body: { id, name, icon, color, sortOrder },
        });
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

  const archiveGroupItem = (group: Group): MenuItem => {
    const activeLines = lines.filter((l) => l.groupId === group.id).length;
    return {
      label: "Archiver le groupe",
      icon: "inventory_2",
      onSelect: () =>
        activeLines > 0
          ? setArchiveAsk({ group, lines: activeLines })
          : void archiveGroup(group, false),
    };
  };

  /** A group's items, in its own menu and under _Groupe_ in a one-line group's. */
  const groupItems = (group: Group): MenuItem[] => {
    const move = (by: -1 | 1) =>
      bandNeighbour(group, by) ? () => void moveGroup(group, by) : null;
    return [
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
      ...moveItems(move(-1), move(1)),
      archiveGroupItem(group),
    ];
  };

  const groupMenu = (group: Group): MenuSection[] => [
    { items: groupItems(group) },
    {
      items: [
        {
          label: "Supprimer",
          icon: "delete",
          destructive: true,
          onSelect: () => void deleteGroup(group),
        },
      ],
    },
  ];

  const newGroup = (then?: (id: Id) => void) =>
    setGroupEditor({
      group: null,
      id: newId(),
      then,
      look: {
        name: "",
        icon: "cottage",
        color: nextGroupColor(allGroups.map((g) => g.color)),
      },
    });

  /** What the forms' pickers can make, over their draft. */
  const creations: Creations = {
    group: newGroup,
    pot: (then) => setPlaceAsk({ kind: "pot", then }),
    account: (then) => setPlaceAsk({ kind: "account", then }),
    savings: (then) => setPlaceAsk({ kind: "savings", then }),
  };

  // ---- lines ----

  /** The lines drawn beside this one: its group's of its kind this month. */
  const drawnWith = (line: Line): Line[] =>
    board.sections
      .flatMap((section) => section.clusters)
      .map((cluster) => cluster.rows.map((row) => row.line))
      .find((drawn) => drawn.some((l) => l.id === line.id)) ?? [];

  const moveLine = (line: Line, by: -1 | 1) => {
    const patches = lineMovePatches(lines, drawnWith(line), line, by);
    const write = async () => {
      for (const { id, sortOrder } of patches) {
        await run({ type: "line.patch", id, body: { sortOrder } });
      }
    };
    onLines(
      patches.map((p) => p.id),
      () => void write().catch(fail),
    );
  };

  /**
   * The move sheet over the plan. Any line it offers may be written, and the
   * sheet can't ask over itself: an open one's draft is asked about before.
   */
  const askMove = (line: Line) => {
    const { spending, savings } = sourcesFor(input, today, line.id);
    onLines([line.id, ...[...spending, ...savings].map((s) => s.lineId)], () =>
      setMoveAsk({ line, over: inMonth.over(line) }),
    );
  };

  /** Asked again after its sheet couldn't load: the line as it is by now. */
  const askMoveAgain = ({ line }: MoveAsk) => {
    const now = lines.find((l) => l.id === line.id);
    if (now) askMove(now);
  };

  const skipLine = async (line: Line, amount: number) => {
    try {
      const undo = await skipMonth(writer, { lineId: line.id, month, amount });
      done(dueSkippedMessage(line.name), undo, [line.id]);
    } catch (error) {
      fail(error);
    }
  };

  /** _Déplacer en janvier_: a purchase with no date, not made this month. */
  const postponeLine = async (line: Line, to: MonthKey) => {
    try {
      const undo = await undoably(
        { ...writer, send },
        { type: "line.postpone", id: line.id, month },
      );
      done(UNDATED_COPY.moved(to), undo, [line.id]);
    } catch (error) {
      fail(error);
    }
  };

  /** Throws on a refusal: the sheet shows the message (R13). */
  const takeFrom = async (to: Line, { id, from, amount }: Move) => {
    const { previous } = await run<"plan.move">({
      type: "plan.move",
      body: { id, month, fromLineId: from.id, toLineId: to.id, amount },
    });
    setMoveAsk(null);
    done(
      movedMessage(amount, from.name, to.name),
      () => putBackOverrides(run, previous),
      previous.map((o) => o.lineId),
    );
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

  /** The list goes on from the line that left, unless another one or a new one's draft is open. */
  const leaveRemoved = (line: Line) => {
    if (ctx.selected ? ctx.selected.id !== line.id : dirty.current) return;
    dirty.current = false;
    go(afterRemoval(line));
  };

  /** The line _Annuler_ brought back, unless another's draft is open by then. */
  const reopen = (line: Line) => {
    if (dirty.current) return;
    go(isLarge() ? href({ line: line.id }) : href());
  };

  const archiveLine = async (line: Line) => {
    try {
      await run({ type: "line.archive", id: line.id });
      leaveRemoved(line);
      const undo = async () => {
        await run({ type: "line.unarchive", id: line.id });
        reopen(line);
      };
      done("Ligne archivée", undo, [line.id]);
    } catch (error) {
      fail(error);
    }
  };

  /**
   * Deletes the line. Without history it offers undo; after the
   * confirmation dialog (history) it doesn't: never confirm then also offer
   * undo (patterns § Dialog rules).
   */
  const deleteLine = async (
    line: Line,
    withUndo: boolean,
    /** Where the focus goes, only once this is done: kept, nothing moves it. */
    focus?: () => void,
  ) => {
    // _Lignes archivées_ keeps its place: only the row leaves.
    const listed = line.archivedAt !== null;
    const { afterDelete } = ctx;
    if (afterDelete)
      afterDelete.current = focus ? { gone: line.id, focus } : null;
    try {
      const undo = await undoably(
        { ...writer, send },
        { type: "line.delete", id: line.id },
      );
      if (!listed) leaveRemoved(line);
      if (!withUndo) return;
      done("Ligne supprimée", async () => {
        await undo();
        if (!listed) reopen(line);
      });
    } catch (error) {
      if (afterDelete) afterDelete.current = null;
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

  /** The pot the line fills or is paid from, and the loan it pays. */
  const placesOf = (line: Line): LineMenuActions["places"] => {
    const pots = ctx.pots.filter(
      (p) => p.id === line.potId || p.id === line.paidFromPotId,
    );
    const loans = ctx.accounts.filter((a) => a.id === line.loanAccountId);
    return [
      ...pots.map(({ id, name }) => ({
        name,
        href: potHref(id),
        icon: "savings" as const,
      })),
      ...loans.map(({ id, name }) => ({
        name,
        href: loanHref(id),
        icon: "request_quote" as const,
      })),
    ];
  };

  /**
   * A line's menu, from its row and from its editor's `more_vert`
   * (`lineMenuSections`); the section _Groupe_ only when the line is its
   * group's one row (P4), whose own menu has nowhere else to open from.
   */
  const lineMenu = (line: Line, count: number | null): MenuSection[] => {
    const alone = oneLineGroupOf(line);
    const drawn = drawnWith(line);
    const move = (by: -1 | 1) =>
      lineNeighbour(drawn, line, by) ? () => moveLine(line, by) : null;
    const skipped = inMonth.skip(line);
    const later = inMonth.postpone(line);
    return lineMenuSections({
      operations: lineActivityHref(line.id, month),
      // Add logs a purchase today: only the month under way counts it.
      addExpense:
        line.kind === "spending" && month === current
          ? `/add#line=${line.id}`
          : null,
      takeFrom: inMonth.takes(line) ? () => askMove(line) : null,
      skip:
        skipped === null
          ? null
          : () => onLines([line.id], () => void skipLine(line, skipped)),
      postpone:
        later === null
          ? null
          : {
              label: UNDATED_COPY.move(later),
              onSelect: () =>
                onLines([line.id], () => void postponeLine(line, later)),
            },
      places: placesOf(line),
      rename: () => navigate(href({ line: line.id, panel: "rename" })),
      duplicate: () =>
        navigate(
          href({
            line: "new",
            kind: lineTypeOf(line),
            group: line.groupId,
            from: line.id,
          }),
        ),
      moveUp: move(-1),
      moveDown: move(1),
      archive: () => void archiveLine(line),
      remove: () =>
        void askDelete(
          line,
          count,
          count === null ? ctx.focusNear?.(line) : undefined,
        ),
      group: alone ? groupItems(alone) : null,
    });
  };

  /** With operations, the dialog; else deleted with undo (plan.md § Archive and delete). */
  const askDelete = async (
    line: Line,
    known: number | null,
    after?: () => void,
  ) => {
    try {
      const count = known ?? ctx.countOperations(line.id as Id);
      if (count > 0) setDeleteAsk({ line, count, after });
      else await deleteLine(line, true, after);
    } catch (error) {
      fail(error);
    }
  };

  const unarchiveLine = async (line: Line) => {
    const group = allGroups.find((g) => g.id === line.groupId);
    try {
      const undo = await undoably(
        { ...writer, send },
        unarchiveCommand(line, group),
      );
      done("Ligne désarchivée", undo, [line.id]);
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
    editGroup,
    archiveGroup,
    archiveLine,
    deleteLine,
    lineMenu,
    askDelete,
    unarchiveLine,
    unarchiveGroup,
    creations,
    moveAsk,
    setMoveAsk,
    askMoveAgain,
    onAmount,
    takeFrom,
    placeAsk,
    setPlaceAsk,
  };
}
