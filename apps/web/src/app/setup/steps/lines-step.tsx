"use client";

import {
  type Cents,
  type Group,
  type Id,
  type Line,
  type MonthInput,
  newId,
  planBoard,
  SETUP_FLOW_COPY,
  STARTER_GROUPS,
  starterGroupCommands,
  startingKind,
  type UsualLine,
  usualLeft,
  usualOf,
} from "@pocket/shared";
import { useEffect, useMemo, useState } from "react";
import { iconOf } from "@/ui/objects/look";
import { ObjectSheet } from "@/ui/objects/sheet";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { useStoreWriter } from "@/ui/plan/local-data";
import { deleteLineBody, deleteLineTitle, NEW_LINE } from "@/ui/plan/plan-copy";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { createSettler } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { RowFades } from "@/ui/system/row-fades";
import { useValueFade } from "@/ui/system/use-value-motion";
import { marginStrip, planRows } from "../plan-rows";
import { removeLine, runAll } from "../setup-writes";
import { LineBar, lineBarId } from "./line-bar";
import { Pick, Picks } from "./pick";
import { RemoveButton, useRemoval } from "./removal";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";
import { UsualForm } from "./usual-sheet";

export type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

type LinesData = StepData & { input: MonthInput };

/**
 * Step 3's line editor: Plan's locked editor (amount first, its tray) in
 * the step's dialog, which holds the title; a new line's tray adds
 * _Enregistrer et ajouter_, a line already there _Supprimer_ (setup.md §
 * Step 3).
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
 * The pinned margin of a full month, said once the lines are done changing:
 * a sheet's save may write several records.
 */
export function MarginStrip({
  margin,
  hasLines,
}: {
  margin: Cents;
  hasLines: boolean;
}) {
  const { text, spoken } = marginStrip(margin, hasLines);
  const figure = useValueFade<HTMLElement>(text);
  const [said, setSaid] = useState(spoken);
  const [settler] = useState(() => createSettler(spoken, setSaid));
  useEffect(() => {
    settler.push(spoken);
    return settler.cancel;
  }, [settler, spoken]);
  return (
    <div className="px-1 pt-2.5">
      <div
        aria-hidden
        className="flex items-baseline justify-between gap-x-3 max-narrow:flex-wrap text-object-label-loose text-on-surface"
      >
        <span>{SETUP_FLOW_COPY.margin}</span>
        <b
          ref={figure}
          className="num-pencil shrink-0 whitespace-nowrap text-amount-title text-pencil"
        >
          {text}
        </b>
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}

type Short = { usual: UsualLine; line: Line | null };

const usualId = (key: string) => `habituelle-${key}`;
const OTHER = "autre-ligne";

/**
 * Step 3, _Ton plan_ (onboarding design § Setup): the usual lines as buttons
 * whose short sheet asks for an amount, what is planned as flat bars on one
 * scale, and the margin of a full month pinned underneath. A line the short
 * sheet can't say whole opens Plan's editor, and so does _Autre ligne_. The
 * starter groups come with the first line, or at _Continuer_.
 */
export function LinesStep(props: LinesData) {
  const { current, groups, lines, today, input } = props;
  const { busy, advance, attempt, errorBox } = useSetupNav("lines");
  const [groupIds] = useState<readonly Id[]>(() =>
    STARTER_GROUPS.map(() => newId()),
  );
  const [short, setShort] = useState<Short | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  /** The usual line being added: its bar waits, empty, for its sheet to leave. */
  const [adding, setAdding] = useState<Id | null>(null);
  /** _Supprimer_ on a line that already has operations: asked first. */
  const [asked, setAsked] = useState<{ line: Line; count: number } | null>(
    null,
  );
  const store = useStoreWriter();
  const removal = useRemoval();

  const remove = (line: Line, asked = false) => {
    const usual = usualOf(line);
    void removal(
      "Ligne supprimée",
      () => removeLine(store, line),
      usual ? usualId(usual.key) : OTHER,
      asked,
    );
  };
  const askRemove = (line: Line) => {
    setEditing(null);
    setShort(null);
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
  const rows = useMemo(
    () => planRows(view, planBoard(input, today), current),
    [view, input, today, current],
  );

  const starters = () =>
    runAll(store.run, starterGroupCommands(store.state(), groupIds));
  const other = () =>
    void attempt(async () => {
      await starters();
      const group = store
        .state()
        .all("group")
        .filter((g) => g.archivedAt === null)
        .sort((a, b) => a.sortOrder - b.sortOrder)[0];
      if (group) setEditing({ kind: "new", group, round: 0 });
    });

  // The button that opened the sheet has gone: the new bar takes the focus,
  // once the sheet (its effects run first) has closed.
  const [landed, setLanded] = useState<Id | null>(null);
  useEffect(() => {
    if (landed === null) return;
    document.getElementById(lineBarId(landed))?.focus({ preventScroll: true });
    setLanded(null);
  }, [landed]);
  const added = (id: Id) => {
    setShort(null);
    setAdding(null);
    setLanded(id);
  };

  return (
    <>
      {errorBox}
      {/* A usual line's bar draws in its own way; the others open. */}
      <RowFades scope="lines" rows="[data-row]" own={adding === null}>
        <ul className="grid grid-cols-1 gap-spending-bar-gap">
          {rows.map((row) => (
            <li key={row.line.id} data-row="">
              <LineBar
                row={row}
                empty={row.line.id === adding}
                onClick={() => {
                  const usual = usualOf(row.line);
                  if (usual) setShort({ usual, line: row.line });
                  else setEditing({ kind: "line", line: row.line });
                }}
              />
            </li>
          ))}
        </ul>
      </RowFades>
      <Picks>
        {usualLeft(lines).map((usual) => (
          <Pick
            key={usual.key}
            id={usualId(usual.key)}
            icon={iconOf(usual.icon)}
            sheet
            onClick={() => setShort({ usual, line: null })}
          >
            {usual.name}
          </Pick>
        ))}
        <Pick id={OTHER} icon="add" sheet onClick={other}>
          {SETUP_FLOW_COPY.otherLine}
        </Pick>
      </Picks>

      <ObjectSheet
        open={short !== null}
        onClose={() => setShort(null)}
        title={short?.usual.name ?? ""}
      >
        {short ? (
          <UsualForm
            key={short.usual.key}
            {...short}
            pots={props.pots}
            accountId={props.defaultAccountId}
            groupIds={groupIds}
            month={current}
            today={today}
            onSaving={setAdding}
            onSaved={added}
            onRemove={askRemove}
          />
        ) : null}
      </ObjectSheet>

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
        {editing === null ? null : (
          <SetupLineEditor
            {...props}
            editing={editing}
            onClose={() => setEditing(null)}
            onRemove={askRemove}
            onSaved={(_line, again) =>
              setEditing(
                again && editing.kind === "new"
                  ? { ...editing, round: editing.round + 1 }
                  : null,
              )
            }
          />
        )}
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
        busy={busy}
        onContinue={() => void advance(starters)}
        before={
          <MarginStrip
            margin={view.summary.margin}
            hasLines={rows.length > 0}
          />
        }
      />
    </>
  );
}
