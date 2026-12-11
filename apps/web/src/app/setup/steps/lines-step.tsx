"use client";

import {
  type Cents,
  formatMoney,
  type Group,
  type Line,
  monthWords,
  NBSP,
  spokenMoney,
} from "@pocket/shared";
import { useMemo, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { kindForGroup } from "@/ui/plan/group-style";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { LineRow } from "@/ui/plan/line-row";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

/**
 * The step's pinned margin (setup.md § Step 5, Result strip): the figure in
 * pencil; below zero in words, _311 € de plus que les revenus prévus_, never
 * a minus on money (audit S4), spoken with the amount's _prévus_.
 */
export function marginStrip(
  margin: Cents,
  monthText: string,
): { label: string; amount?: Cents; sentence?: string; spoken?: string } {
  const label = `Marge prévue en ${monthText}`;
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
export function LinesStep(props: StepData) {
  const { current, groups, lines } = props;
  const { busy, advance, router, errorBox } = useSetupNav("lines");
  const [editing, setEditing] = useState<Editing | null>(null);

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
        }),
        showNotStarted: true,
        showOffMonth: true,
      }),
    [current, groups, lines, props.rules, props.overrides],
  );
  const hasIncome = lines.some((l) => l.kind === "income");

  const editor =
    editing === null ? null : editing.kind === "new" ? (
      <LineEditor
        key={`new-${editing.group.id}-${editing.round}`}
        initial={emptyLineForm({
          groupId: editing.group.id,
          kind: kindForGroup(editing.group),
          startMonth: current,
          defaultAccountId: props.defaultAccountId,
        })}
        groups={groups}
        accounts={props.accounts}
        pots={props.pots}
        rules={props.rules}
        month={current}
        current={current}
        saveAndAdd
        autoFocus
        onClose={() => setEditing(null)}
        onSaved={(_line, again) => {
          router.refresh();
          if (again) {
            setEditing({ ...editing, round: editing.round + 1 });
          } else {
            setEditing(null);
          }
        }}
      />
    ) : (
      <LineEditor
        key={`${editing.line.id}-${editing.line.updatedAt}`}
        lineId={editing.line.id}
        initial={lineFormFromLine(editing.line)}
        groups={groups}
        accounts={props.accounts}
        pots={props.pots}
        rules={props.rules}
        month={current}
        current={current}
        onClose={() => setEditing(null)}
        onSaved={() => {
          router.refresh();
          setEditing(null);
        }}
      />
    );

  return (
    <>
      {errorBox}
      <div className="flex flex-col gap-6">
        {stepGroups(view).map(({ group, rows }) => (
          <section key={group.id} aria-labelledby={`group-${group.id}`}>
            <h2
              id={`group-${group.id}`}
              className="flex min-h-12 items-center gap-2 px-4 text-title-small text-on-surface"
            >
              <GroupAvatar color={group.color} icon={group.icon} size="chip" />
              {group.name}
            </h2>
            {rows.length > 0 ? (
              <ul className="flex flex-col">
                {rows.map((row) => (
                  <LineRow
                    key={row.line.id}
                    row={row}
                    group={group}
                    month={current}
                    current={current}
                    as="button"
                    onClick={() => setEditing({ kind: "line", line: row.line })}
                  />
                ))}
              </ul>
            ) : null}
            <Button
              variant="text"
              tone="muted"
              icon="add"
              // The icon on the line names (16 + 32 + 12), or on the group
              // name (16 + 24 + 8) with no lines; 12px padding before it.
              className={rows.length > 0 ? "ms-12" : "ms-9"}
              aria-label={`Ajouter une ligne dans ${group.name}`}
              onClick={() => setEditing({ kind: "new", group, round: 0 })}
            >
              Ajouter une ligne
            </Button>
          </section>
        ))}
      </div>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing === null
            ? ""
            : editing.kind === "new"
              ? "Nouvelle ligne"
              : editing.line.name
        }
        form
      >
        {editor}
      </Dialog>

      <StepButtons
        step="lines"
        busy={busy}
        pinned
        onSkip={() => void advance("skip")}
        onContinue={() => void advance("continue")}
        before={
          <>
            <ResultStrip
              {...marginStrip(
                view.summary.margin,
                monthWords(current, current),
              )}
              kind="planned"
            />
            {hasIncome ? null : (
              <p className="pb-1 text-body-medium text-on-surface-variant">
                Sans revenu prévu, le reste à dépenser sera négatif.
              </p>
            )}
          </>
        }
      />
    </>
  );
}
