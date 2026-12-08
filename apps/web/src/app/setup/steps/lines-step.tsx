"use client";

import { type Group, type Line, monthWords } from "@pocket/shared";
import { useMemo, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { kindForGroup } from "@/ui/plan/group-style";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { LineRow } from "@/ui/plan/line-row";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

/**
 * Step 5, _Lignes_: the groups with their lines, _Ajouter une ligne_ opening
 * the quick line form; the margin of the current month underneath, updating
 * as lines go in. Optional, but without income the note says what follows.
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
        {view.groups.map(({ group, rows }) => (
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
        onSkip={() => void advance("skip")}
        onContinue={() => void advance("continue")}
        before={
          <div
            aria-live="polite"
            className="sticky bottom-0 -mx-4 flex flex-col gap-1 border-t border-divider bg-surface px-4 py-3"
          >
            <p className="flex items-baseline justify-between gap-4 text-body-large text-on-surface">
              <span>{`Marge prévue en ${monthWords(current, current)}`}</span>
              <MoneyText
                cents={view.summary.margin}
                style="pencil"
                size="title"
              />
            </p>
            {hasIncome ? null : (
              <p className="text-body-medium text-on-surface-variant">
                Sans revenu prévu, le reste à dépenser sera négatif.
              </p>
            )}
          </div>
        }
      />
    </>
  );
}
