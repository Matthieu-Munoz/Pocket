// What a line's menu does (`lineMenu`), the same from its row on Plan and
// from its editor's `more_vert`: the writes, what each says with its
// _Annuler_, and the dialogs they open.
import {
  budgetMonthOf,
  dueSkippedMessage,
  type Group,
  type IsoDate,
  isUndated,
  type Line,
  lineMovePatches,
  lineNeighbour,
  liveClose,
  type MonthInput,
  type MonthKey,
  monthActions,
  movedMessage,
  type PlanBoard,
  planBoard,
  UNDATED_COPY,
} from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import type { LocalData } from "@/data/view";
import { loanRoute, openPot } from "../accounts/routes";
import { openAddOn } from "../activity/routes";
import { homeContext } from "../home/home-model";
import { openOperations } from "../home/line-routes";
import { writes } from "../home/writes";
import { MoveSheetHost, type SheetMove } from "../pocket/MoveSheet";
import { settle } from "../settle";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { haptic } from "../system/haptics";
import type { MenuSection } from "../system/OverflowMenu";
import { useSnackbar } from "../system/snackbar";
import { unarchiveCommand } from "./archived-writes";
import { PLAN_COPY as C } from "./copy";
import { openGroup, useGroupActions } from "./GroupActions";
import { groupBands, movable } from "./group-order";
import type { Undo } from "./local-api";
import { countLineOperations, lineMenu } from "./plan-actions";
import { deleteLineBody, deleteLineTitle } from "./plan-copy";
import { rulesOrDefault } from "./plan-data";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";
import { localApi as api } from "./pocket-store";
import { usePlanUndo } from "./use-plan-undo";

/** Runs a write that takes the line away: an editor leaves with it. */
export type RunWrite = (work: () => Promise<void>) => Promise<void>;
const inPlace: RunWrite = (work) => work();
const atOnce = (work: () => void) => work();

const openNew = (params: { group: string; from?: string; month?: MonthKey }) =>
  router.push({
    pathname: "/plan/line/[id]",
    params: { id: "new", ...params },
  });

export function useLineActions({
  data,
  today,
  month,
  input,
  board,
  leaving = inPlace,
  unlessDirty = atOnce,
  rename,
}: {
  data: LocalData | null;
  today: IsoDate;
  /** The month shown: what the menu's first actions are about. */
  month: MonthKey;
  /** That month's figures; null while another one is being read. */
  input: MonthInput | null;
  /** That month as Plan draws it; built as the menu opens without it. */
  board?: PlanBoard | null;
  leaving?: RunWrite;
  /** Before a write that an open draft would hide, or that takes the draft
   * away with its line: asks about the draft. */
  unlessDirty?: (work: () => void) => void;
  /** The editor's own name field; Plan's row opens the editor on it. */
  rename?: () => void;
}) {
  const snackbar = useSnackbar();
  const { done, failed } = usePlanUndo();
  const [moving, setMoving] = useState<{ line: Line; over: number } | null>(
    null,
  );
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);
  const run = (work: Promise<void>) => settle(work, { failed });
  const groups = useGroupActions(
    data?.lines ?? [],
    undefined,
    // The line goes with its group.
    leaving,
  );

  /** `asked`: its dialog confirmed it, so the phone says it is done. */
  const archive = async (line: Line, asked = false) => {
    await leaving(async () => {
      await api.linesArchive({ params: { id: line.id } });
      if (asked) haptic("confirm");
    });
    done(C.lineArchived, async () => {
      await api.linesUnarchive({ params: { id: line.id } });
    });
  };
  const unarchive = async (line: Line, group: Group | undefined) =>
    done(
      M.lineUnarchived,
      asking(await api.undoably(unarchiveCommand(line, group))),
    );
  /** Without operations: deleted with Annuler. With: once asked, without. */
  const remove = async (line: Line, asked: boolean) => {
    let undo: Undo | undefined;
    await leaving(async () => {
      undo = await api.undoably({ type: "line.delete", id: line.id });
      if (asked) haptic("confirm");
    });
    if (undo && !asked) done(C.lineDeleted, undo);
  };
  const askDelete = (line: Line) => {
    const count = countLineOperations(data?.transactions ?? [], line.id);
    if (count > 0) setDeleteAsk({ line, count });
    else run(remove(line, false));
  };
  /** An _Annuler_ that writes on a line whose editor may be open: asked too. */
  const asking =
    (undo: Undo): Undo =>
    async () =>
      unlessDirty(() => run(undo()));
  const skip = async (line: Line, amount: number) =>
    done(
      isUndated(line) ? UNDATED_COPY.skipped : dueSkippedMessage(line.name),
      asking(
        await api.undoably({
          type: "lineOverride.put",
          lineId: line.id,
          month,
          body: { amount },
        }),
      ),
    );
  /** _Déplacer en janvier_, on a purchase with no date. */
  const postpone = async (line: Line, to: MonthKey) =>
    done(
      UNDATED_COPY.moved(to),
      asking(await api.undoably({ type: "line.postpone", id: line.id, month })),
    );
  const reorder = async (
    drawn: readonly Line[],
    line: Line,
    by: -1 | 1,
  ): Promise<void> => {
    const patches = lineMovePatches(data?.lines ?? [], drawn, line, by);
    for (const { id, sortOrder } of patches)
      await api.linesPatch({ params: { id }, body: { sortOrder } });
  };
  /** Throws on a refusal: the sheet says it. */
  const take = async (to: Line, move: SheetMove) => {
    const { previous } = await writes.moveMoney({
      ...move,
      month,
      toLineId: to.id,
    });
    const from = data?.lines.find((l) => l.id === move.fromLineId)?.name ?? "";
    done(
      movedMessage(move.amount, from, to.name),
      asking(async () => {
        await writes.undoMove(previous);
      }),
    );
  };

  const menu = (line: Line): MenuSection[] => {
    if (!data) return [];
    const current = budgetMonthOf(today, rulesOrDefault(data.rules, today));
    const cluster = (
      board ?? (input ? planBoard(input, today) : null)
    )?.sections
      .flatMap((s) => s.clusters)
      .find((c) => c.rows.some((r) => r.line.id === line.id));
    const drawn = cluster?.rows.map((r) => r.line) ?? [];
    const can = input
      ? monthActions(input, {
          closed: !!liveClose(data.closes, month),
          current,
          today,
        })
      : null;
    const amount = can?.skip(line) ?? null;
    const moveTo = can?.postpone(line) ?? null;
    const archived = line.archivedAt !== null;
    const step = (by: -1 | 1) =>
      !archived && lineNeighbour(drawn, line, by)
        ? () => run(reorder(drawn, line, by))
        : null;
    const group = data.groups.find((g) => g.id === line.groupId);
    const headless =
      cluster && !cluster.foldable && group?.archivedAt === null ? group : null;
    return lineMenu({
      operations: () => openOperations(line.id, month),
      // Add logs a purchase today: only the month under way counts it.
      addExpense:
        line.kind === "spending" && !archived && month === current
          ? () => openAddOn({ line: line.id })
          : null,
      takeFrom: can?.takes(line)
        ? () => unlessDirty(() => setMoving({ line, over: can.over(line) }))
        : null,
      skip:
        amount === null
          ? null
          : () => unlessDirty(() => run(skip(line, amount))),
      postpone:
        moveTo === null
          ? null
          : {
              label: UNDATED_COPY.move(moveTo),
              onPress: () => unlessDirty(() => run(postpone(line, moveTo))),
            },
      places: [
        ...data.pots
          .filter((p) => p.id === line.potId || p.id === line.paidFromPotId)
          .map((p) => ({ name: p.name, open: () => openPot(p.id) })),
        ...data.accounts
          .filter((a) => a.id === line.loanAccountId)
          .map((a) => ({
            name: a.name,
            open: () => router.navigate(loanRoute(a.id)),
          })),
      ],
      rename:
        rename ??
        (() =>
          router.push({
            pathname: "/plan/line/[id]",
            params: { id: line.id, rename: "1" },
          })),
      duplicate: () => openNew({ from: line.id, group: line.groupId, month }),
      moveUp: step(-1),
      moveDown: step(1),
      archiveLine: archived
        ? null
        : () => unlessDirty(() => run(archive(line))),
      unarchiveLine: archived ? () => run(unarchive(line, group)) : null,
      deleteLine: () => unlessDirty(() => askDelete(line)),
      group: headless && {
        edit: () => openGroup(headless.id),
        addLine: () => openNew({ group: headless.id, month }),
        move: movable(groupBands(data), headless.id)
          ? () => router.push("/plan/groups")
          : null,
        archive: () => unlessDirty(() => groups.archiveGroupAsking(headless)),
      },
    });
  };

  const asked = deleteAsk?.line;
  const dialogs = (
    <>
      {groups.dialog}
      {moving && data ? (
        <MoveSheetHost
          month={month}
          ctx={homeContext(data, today)}
          target={{ lineId: moving.line.id, amount: moving.over }}
          onClose={() => setMoving(null)}
          onMove={(move) => take(moving.line, move)}
          onUncertain={(message) => snackbar.show({ message })}
        />
      ) : null}
      {deleteAsk && asked ? (
        <ConfirmDialog
          title={deleteLineTitle(asked.name)}
          body={
            asked.archivedAt
              ? M.deleteArchived(deleteAsk.count)
              : deleteLineBody(deleteAsk.count)
          }
          alternative={
            asked.archivedAt
              ? undefined
              : {
                  label: C.archive,
                  onPress: () => {
                    setDeleteAsk(null);
                    run(archive(asked, true));
                  },
                }
          }
          confirm={C.remove}
          destructive
          cancel={C.cancel}
          onClose={() => setDeleteAsk(null)}
          onConfirm={() => {
            setDeleteAsk(null);
            run(remove(asked, true));
          }}
        />
      ) : null}
    </>
  );
  return { menu, dialogs };
}
