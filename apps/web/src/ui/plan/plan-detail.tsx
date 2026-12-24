// Plan's detail pane (WP-19: out of app/(app)/plan/plan-screen.tsx,
// unchanged): _Groupes_, the instalment and set-aside forms, a line's editor
// or a new line's. Drawn in place (a function, not a component), so the pane
// keeps the screen's tree and an empty pane shows the months instead.
import {
  type AccountWithBalance,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  type LineType,
  lineTypeOf,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  monthClosedMessage,
  type PlanBoard,
  type PlanPocket,
  type PotWithBalance,
  type savingsLinePrefill,
  startingKind,
  typeFields,
  UNDATED_COPY,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { lineActivityHref } from "@/ui/activity/links";
import { Button } from "@/ui/system/button";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { RowFades } from "@/ui/system/row-fades";
import type { Creations } from "./creations";
import { EditorHeader } from "./editor-parts";
import { GroupAvatar } from "./group-avatar";
import { InstalmentDialog } from "./instalment-dialog";
import type { instalmentViews } from "./instalment-meta";
import { InstalmentProgress } from "./instalment-progress";
import { LineEditor } from "./line-editor";
import {
  duplicateLineForm,
  emptyLineForm,
  lineFormFromLine,
} from "./line-form";
import { OverridesSection } from "./overrides-section";
import { OwnReveal } from "./own-reveal";
import type { PlanView } from "./plan-view";
import { RowMoves } from "./row-moves";
import { SetAsideDialog } from "./set-aside-dialog";
import {
  emptySetAsideForm,
  offersSetAside,
  type SetAsideContext,
  setAsideFromBill,
} from "./set-aside-form";

export type PlanSelection =
  | { kind: "line"; line: Line; transactionCount: number }
  | {
      kind: "new";
      groupId: Id;
      savings?: NonNullable<ReturnType<typeof savingsLinePrefill>>;
      /** _Dupliquer_: the line it starts from. */
      from?: Line;
    }
  | null;

export type PlanDetailInput = {
  month: MonthKey;
  current: MonthKey;
  today: IsoDate;
  panel?: string;
  newKind?: LineType;
  selection: PlanSelection;
  /** Asks before the open draft is given up, over what stays mounted. */
  ask: (leave: () => void) => void;
  /** The pane's key: a new one starts its form again. */
  detailKey: string;
  /** Counts the drafts given up in place: another one starts the form again. */
  dropped: number;
  /** Runs `work`, once the open draft is given up if there is one. */
  leaving: (work: () => void) => void;
  /** The same, if `work` writes the amount the open form holds as it runs. */
  onAmount: (line: Id, month: MonthKey, work: () => void) => void;
  view: PlanView;
  board: PlanBoard;
  input: MonthInput;
  rules: MonthStartRule[];
  closedMonths: readonly MonthKey[];
  groups: Group[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  overrides: LineOverride[];
  defaultAccountId: Id | null;
  instalments: ReturnType<typeof instalmentViews>;
  setAsideCtx: SetAsideContext;
  /** The editor whose first field takes focus, or null. */
  focusDetail: Id | null;
  onPreview: (value: PlanPocket | null) => void;
  onDirtyChange: (value: boolean) => void;
  onSaved: (line: Line) => void;
  closeDetail: (id: Id | null) => void;
  /** Escape in a line's editor. */
  onEscape: (id: Id) => void;
  /** _Mettre de côté chaque mois_. */
  onSetAside: (id: Id) => void;
  newGroup: () => void;
  editGroup: (group: Group) => void;
  /** What the forms' pickers can make. */
  creations: Creations;
  groupMenu: (group: Group) => MenuSection[];
  lineMenu: (line: Line, count: number | null) => MenuSection[];
};

/** The pane's content, or null when there is none (a new line without a group). */
export function planDetail(p: PlanDetailInput): ReactNode {
  const { panel, selection, month, current, detailKey, view, board, groups } =
    p;
  /** A new line's or a provision's: nothing stored to start again from. */
  const newKey = [detailKey, p.dropped].join();
  const previewProps = {
    input: p.input,
    today: p.today,
    onPreview: p.onPreview,
    onDirtyChange: p.onDirtyChange,
    ask: p.ask,
  };
  const editorCommon = {
    ...previewProps,
    groups,
    accounts: p.accounts,
    pots: p.pots,
    current,
    onSaved: p.onSaved,
    create: p.creations,
  };
  if (panel === "groups") {
    return (
      <>
        <EditorHeader title="Groupes" close={() => p.closeDetail(null)} />

        <Button
          className="my-3"
          icon="add"
          variant="tonal"
          onClick={() => p.newGroup()}
        >
          Nouveau groupe
        </Button>
        <RowFades own scope="groups" rows="li">
          <RowMoves rows="li">
            <ul data-moves="" className="divide-y divide-divider">
              {groups.map((group) => (
                <li
                  key={group.id}
                  data-row=""
                  className="flex min-h-14 items-center gap-3"
                >
                  {/* The row opens the editor, as its menu's first item does. */}
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className="state-layer flex min-h-12 min-w-0 flex-1 items-center gap-3 self-stretch rounded-small text-start"
                    onClick={() => p.editGroup(group)}
                  >
                    <GroupAvatar
                      color={group.color}
                      icon={group.icon}
                      size="dense"
                    />
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {group.name}
                    </span>
                  </button>
                  <Menu
                    label={`Plus d’actions pour ${group.name}`}
                    sections={p.groupMenu(group)}
                  />
                </li>
              ))}
            </ul>
          </RowMoves>
        </RowFades>
      </>
    );
  }
  if (panel === "split") {
    return (
      <InstalmentDialog
        key={newKey}
        {...previewProps}
        current={current}
        groups={groups}
        accounts={p.accounts}
        defaultAccountId={p.defaultAccountId}
        create={p.creations}
        onClose={() => p.closeDetail(null)}
        onSaved={p.onSaved}
      />
    );
  }
  if (panel === "provision") {
    return (
      <SetAsideDialog
        key={newKey}
        {...previewProps}
        initial={
          selection?.kind === "line"
            ? setAsideFromBill(selection.line, p.setAsideCtx)
            : emptySetAsideForm(p.setAsideCtx)
        }
        ctx={p.setAsideCtx}
        create={p.creations}
        onClose={() => p.closeDetail(null)}
        onSaved={(made) => p.onSaved(made.bill)}
      />
    );
  }
  if (selection?.kind === "line") {
    const { line, transactionCount } = selection;
    const progress = p.instalments.get(line.id);
    const lineGroup = groups.find((g) => g.id === line.groupId);
    // plan.md § Set-aside: a non-monthly bill not yet paid from a pot, with
    // an occurrence left.
    const canSetAside = offersSetAside(line, current);
    // The row it was opened from: _Rattraper_ prefills from its amount.
    const shownRow = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === line.id && r.occurs && !r.notDue);
    return (
      <LineEditor
        key={detailKey}
        version={[line.updatedAt, shownRow?.override, p.dropped].join()}
        dropped={p.dropped}
        prefillAmount={
          panel === "cover" &&
          shownRow &&
          board.cover.some((r) => r.line.id === line.id)
            ? Math.max(
                0,
                shownRow.amount - shownRow.carried + board.pocket.margin,
              )
            : undefined
        }
        {...editorCommon}
        lineId={line.id}
        initial={lineFormFromLine(line)}
        title={line.name}
        autoFocus={p.focusDetail === line.id}
        renaming={panel === "rename"}
        operationsHref={(m) => lineActivityHref(line.id, m)}
        menu={line.archivedAt ? undefined : p.lineMenu(line, transactionCount)}
        onClose={() => p.closeDetail(line.id)}
        // From large, Escape goes back to the row and keeps the selection.
        onEscape={() => p.onEscape(line.id)}
      >
        <OwnReveal show={p.closedMonths.includes(month)}>
          {/* plan.md § States: editing still changes the months to come. */}
          <p className="mt-4 text-body-medium text-on-surface-variant">
            {monthClosedMessage(month)}
          </p>
        </OwnReveal>
        <OwnReveal show={Boolean(progress && lineGroup)}>
          {progress && lineGroup ? (
            <InstalmentProgress
              view={progress.full}
              color={lineGroup.color}
              className="mt-6"
            />
          ) : null}
        </OwnReveal>
        <OwnReveal show={canSetAside}>
          <Button
            variant="text"
            icon="savings"
            className="mt-4 self-start"
            onClick={() => p.onSetAside(line.id)}
          >
            Mettre de côté chaque mois
          </Button>
        </OwnReveal>
        <OwnReveal
          show={Boolean(
            (line.frequency !== "monthly" && line.frequency !== "weekly") ||
              line.instalmentCount ||
              p.overrides.some((o) => o.lineId === line.id),
          )}
        >
          <OverridesSection
            line={line}
            overrides={p.overrides}
            month={month}
            current={current}
            closedMonths={p.closedMonths}
            today={p.today}
            rules={p.rules}
            leaving={p.leaving}
            onAmount={p.onAmount}
          />
        </OwnReveal>
      </LineEditor>
    );
  }
  if (selection?.kind === "new") {
    const group = groups.find((g) => g.id === selection.groupId) ?? groups[0];
    if (!group) return null;
    const startMonth = [month, current].sort()[1] ?? current;
    const type = selection.from
      ? lineTypeOf(selection.from)
      : (p.newKind ?? startingKind(group).kind);
    return (
      <LineEditor
        key={newKey}
        {...editorCommon}
        initial={
          selection.from
            ? {
                ...duplicateLineForm(selection.from, startMonth),
                groupId: group.id,
              }
            : {
                ...emptyLineForm({
                  groupId: group.id,
                  ...(p.newKind ? typeFields(p.newKind) : startingKind(group)),
                  startMonth,
                  defaultAccountId: p.defaultAccountId,
                }),
                ...selection.savings,
              }
        }
        title={
          {
            income: "Nouveau revenu",
            bill: "Nouvelle dépense à date fixe",
            undated: UNDATED_COPY.newTitle,
            spending: "Nouvelle dépense au fil du mois",
            savings: "Nouvelle épargne",
          }[type]
        }
        autoFocus
        onClose={() => p.closeDetail(null)}
      />
    );
  }
  return null;
}
