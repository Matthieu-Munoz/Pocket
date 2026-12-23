"use client";

import {
  type Cents,
  formatMoney,
  type Group,
  type Line,
  type MonthInput,
  type MonthKey,
  monthName,
  NBSP,
  type PlanBar,
  parseMonthKey,
  planBoard,
  spokenMoney,
  startingKind,
} from "@pocket/shared";
import { useMemo, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { useStoreWriter } from "@/ui/plan/local-data";
import { BudgetBar } from "@/ui/plan/plan-bars";
import { deleteLineBody, deleteLineTitle, NEW_LINE } from "@/ui/plan/plan-copy";
import { buildPlanView, type PlanRow, planContext } from "@/ui/plan/plan-view";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { removeLine } from "../setup-writes";
import { useOwnFlip } from "../step-motion";
import { RemoveButton, useRemoval } from "./removal";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

export type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

type LinesData = StepData & { input: MonthInput };

/**
 * One row of step 5 as Plan's bar (WP-10, RC16): the board's bar for the
 * month (a payment the start balances hold already included, _avant
 * Pocket_), or, counted nowhere, a yearly line not due, outlined with the
 * month it falls in (S3), or one that starts later with its first month.
 */
export function setupBar(
  row: PlanRow,
  bar: PlanBar | undefined,
  month: MonthKey,
): Pick<PlanBar, "amount" | "hint" | "outline" | "ratio" | "spoken"> {
  if (bar) return bar;
  const spoken = (amount: Cents, hint: string) =>
    [row.line.name, spokenMoney(amount, { planned: true }), hint]
      .filter(Boolean)
      .join(", ");
  if (row.notDue) {
    const [, m] = parseMonthKey(row.notDue.dueMonth);
    const hint = `en ${monthName(m, "long")}`;
    return {
      amount: row.notDue.amount,
      hint,
      outline: true,
      ratio: 0,
      spoken: spoken(row.notDue.amount, hint),
    };
  }
  // A line that starts in a later month says when: _dès mars_, a one-off
  // _en mars_ (setup.md § Step 5).
  const { line } = row;
  const start =
    line.frequency === "once"
      ? (line.anchorMonth ?? line.startMonth)
      : line.startMonth;
  const hint =
    start > month
      ? `${line.frequency === "once" ? "en" : "dès"} ${monthName(parseMonthKey(start)[1], "long")}`
      : "";
  return {
    amount: row.amount,
    hint,
    outline: true,
    ratio: 0,
    spoken: spoken(row.amount, hint),
  };
}

/**
 * Step 5's line editor: Plan's locked editor (amount first, its tray) in
 * the step's dialog, which holds the title; a new line's tray adds
 * _Enregistrer et ajouter_, a line already there _Supprimer_ (setup.md §
 * Step 5).
 */
export function SetupLineEditor({
  editing,
  onClose,
  onSaved,
  onRemove,
  ...data
}: LinesData & {
  editing: Editing;
  onClose: () => void;
  onSaved: (line: Line, again: boolean) => void;
  onRemove: (line: Line) => void;
}) {
  const common = {
    groups: data.groups,
    accounts: data.accounts,
    pots: data.pots,
    current: data.current,
    input: data.input,
    today: data.today,
    hosted: true,
    setup: true,
    onClose,
    onSaved,
  };
  return editing.kind === "new" ? (
    <LineEditor
      key={`new-${editing.group.id}-${editing.round}`}
      {...common}
      initial={emptyLineForm({
        groupId: editing.group.id,
        ...startingKind(editing.group),
        startMonth: data.current,
        defaultAccountId: data.defaultAccountId,
      })}
      saveAndAdd
      autoFocus
    />
  ) : (
    <LineEditor
      key={`${editing.line.id}-${editing.line.updatedAt}`}
      {...common}
      lineId={editing.line.id}
      initial={lineFormFromLine(editing.line)}
      title={editing.line.name}
    >
      <RemoveButton onClick={() => onRemove(editing.line)} />
    </LineEditor>
  );
}

/**
 * The step's pinned margin (setup.md § Step 5, Result strip): the figure in
 * pencil; below zero in words, _311 € de plus que les revenus prévus_, never
 * a minus on money (audit S4), spoken with the amount's _prévus_. For a whole
 * month: the first one plans only its share (owner round 4, design §1.3).
 */
export function marginStrip(margin: Cents): {
  label: string;
  amount?: Cents;
  sentence?: string;
  spoken?: string;
} {
  const label = "Marge prévue pour un mois complet";
  if (margin >= 0) return { label, amount: margin };
  const over = -margin;
  return {
    label,
    sentence: `${formatMoney(over)} de plus que les revenus prévus`,
    spoken: `${label}${NBSP}: ${spokenMoney(over, { planned: true })} de plus que les revenus prévus.`,
  };
}

/**
 * The step's groups in the owner's order (sortOrder): setup.md § Step 5
 * draws no band headings, so a group stays where it is when its first line
 * is saved instead of moving to its band's place (`buildPlanView`'s order).
 */
export function stepGroups(
  view: ReturnType<typeof buildPlanView>,
): ReturnType<typeof buildPlanView>["groups"] {
  return [...view.groups].sort((a, b) => a.group.sortOrder - b.group.sortOrder);
}

/**
 * Step 5, _Lignes_: the groups with their lines (the yearly ones not due
 * this month listed with their month, S3), _Ajouter une ligne_ opening the
 * quick line form; the margin of the current month pinned underneath with
 * the buttons, updating as lines go in. Optional, but without income the
 * note says what follows.
 */
export function LinesStep(props: LinesData) {
  const { current, groups, lines } = props;
  const { busy, advance, errorBox } = useSetupNav("lines");
  const [editing, setEditing] = useState<Editing | null>(null);
  /** _Supprimer_ on a line that already has operations: asked first. */
  const [asked, setAsked] = useState<{ line: Line; count: number } | null>(
    null,
  );
  const store = useStoreWriter();
  const removal = useRemoval();
  const remove = (line: Line, asked = false) =>
    void removal(
      "Ligne supprimée",
      () => removeLine(store, line),
      `add-${line.groupId}`,
      asked,
    );
  const askRemove = (line: Line) => {
    setEditing(null);
    const count = store
      .state()
      .all("transaction")
      .filter((t) => t.lineId === line.id && t.deletedAt === null).length;
    if (count > 0) setAsked({ line, count });
    else remove(line);
  };

  const view = useMemo(
    () =>
      buildPlanView({
        month: current,
        current,
        ctx: planContext({
          rules: props.rules,
          groups,
          lines,
          overrides: props.overrides,
          accounts: props.accounts,
        }),
        showNotStarted: true,
        showOffMonth: true,
      }),
    [current, groups, lines, props.rules, props.overrides, props.accounts],
  );
  const hasIncome = lines.some((l) => l.kind === "income");
  const ownIncome = useOwnFlip(hasIncome);

  const bars = useMemo(() => {
    const board = planBoard(props.input, props.today);
    return new Map(
      board.sections.flatMap((section) =>
        section.clusters.flatMap((c) =>
          c.rows.map((bar) => [bar.line.id, bar] as const),
        ),
      ),
    );
  }, [props.input, props.today]);

  const editor =
    editing === null ? null : (
      <SetupLineEditor
        {...props}
        editing={editing}
        onClose={() => setEditing(null)}
        onRemove={askRemove}
        onSaved={(_line, again) => {
          if (again && editing.kind === "new") {
            setEditing({ ...editing, round: editing.round + 1 });
          } else {
            setEditing(null);
          }
        }}
      />
    );

  return (
    <>
      {errorBox}
      <RowFades scope="lines" rows="[data-row]" own>
        <div className="flex flex-col gap-6">
          {stepGroups(view).map(({ group, rows }) => (
            <section key={group.id} aria-labelledby={`group-${group.id}`}>
              <h2
                id={`group-${group.id}`}
                className="flex min-h-12 items-center gap-2 px-4 text-title-small text-on-surface"
              >
                <GroupAvatar
                  color={group.color}
                  icon={group.icon}
                  size="chip"
                />
                {group.name}
              </h2>
              {rows.length > 0 ? (
                <ul className="grid gap-spending-bar-gap">
                  {rows.map((row) => (
                    <li key={row.line.id} data-row="">
                      <BudgetBar
                        group={group}
                        name={row.line.name}
                        {...setupBar(row, bars.get(row.line.id), current)}
                        onClick={() =>
                          setEditing({ kind: "line", line: row.line })
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
              {/* The icon on the line names (16 + 32 + 12), or on the group
                name (16 + 24 + 8) with no lines; 12px padding before it. It
                moves there with the person's own first or last line. */}
              <div
                className={cx(
                  rows.length > 0 ? "ms-12" : "ms-9",
                  ownChangeNow() &&
                    "motion-safe:transition-[margin] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
                )}
              >
                <Button
                  id={`add-${group.id}`}
                  variant="text"
                  tone="muted"
                  icon="add"
                  aria-label={`Ajouter une ligne dans ${group.name}`}
                  onClick={() => setEditing({ kind: "new", group, round: 0 })}
                >
                  Ajouter une ligne
                </Button>
              </div>
            </section>
          ))}
        </div>
      </RowFades>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing === null
            ? ""
            : editing.kind === "new"
              ? NEW_LINE
              : editing.line.name
        }
        form
      >
        {editor}
      </Dialog>

      <Dialog
        open={asked !== null}
        alert
        onClose={() => setAsked(null)}
        title={asked ? deleteLineTitle(asked.line.name) : ""}
        actions={
          <>
            <Button variant="text" autoFocus onClick={() => setAsked(null)}>
              Annuler
            </Button>
            <Button
              variant="text"
              destructive
              onClick={() => {
                setAsked(null);
                if (asked) remove(asked.line, true);
              }}
            >
              Supprimer
            </Button>
          </>
        }
      >
        {asked ? deleteLineBody(asked.count) : null}
      </Dialog>

      <StepButtons
        step="lines"
        busy={busy}
        pinned
        onSkip={() => void advance("skip")}
        onContinue={() => void advance("continue")}
        before={
          <>
            <ResultStrip {...marginStrip(view.summary.margin)} kind="planned" />
            <Reveal show={!hasIncome} fade={!ownIncome}>
              <p className="pb-1 text-body-medium text-on-surface-variant">
                Sans revenu prévu, le reste à dépenser sera négatif.
              </p>
            </Reveal>
          </>
        }
      />
    </>
  );
}
