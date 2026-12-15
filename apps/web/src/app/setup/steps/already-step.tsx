"use client";

import type { Cents, Id } from "@pocket/shared";
import { useId, useMemo, useState } from "react";
import { useRun } from "@/ui/plan/local-data";
import { planContext } from "@/ui/plan/plan-view";
import { MoneyInText, MoneyText } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import {
  type AlreadyRow,
  alreadyRows,
  beforePocketBody,
  dayToDayLines,
  plannedHint,
  preChecked,
  rowLabel,
  splitSentence,
} from "../already";
import { alreadyPreview } from "../preview";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/**
 * Step 6, _Avant Pocket_ (setup.md § Step 6): the dated lines due so far
 * this month, those due before today checked, each amount editable (ink once
 * checked, pencil otherwise); the day-to-day total, detailed per line on
 * demand, what is left to share out counting down (the rest counts hors plan); _Reste à dépenser aujourd’hui_ as Home
 * will show it. _Commencer_ records them as before-Pocket entries and
 * finishes setup on Home; _Passer_ finishes without.
 */
export function AlreadyStep(props: StepData) {
  const { today } = props;
  const { busy, advance, errorBox } = useSetupNav("already");
  const run = useRun();
  const uid = useId();

  const ctx = useMemo(
    () =>
      planContext({
        rules: props.rules,
        groups: props.groups,
        lines: props.lines,
        overrides: props.overrides,
        accounts: props.accounts,
      }),
    [props.rules, props.groups, props.lines, props.overrides, props.accounts],
  );
  const rows = useMemo(() => alreadyRows(today, ctx), [today, ctx]);
  const spending = useMemo(() => dayToDayLines(today, ctx), [today, ctx]);

  const [checked, setChecked] = useState<ReadonlySet<Id>>(
    () =>
      new Set(rows.filter((r) => preChecked(r, today)).map((r) => r.line.id)),
  );
  const [amounts, setAmounts] = useState<ReadonlyMap<Id, Cents | null>>(
    () => new Map(),
  );
  const [editing, setEditing] = useState<ReadonlySet<Id>>(() => new Set());
  const [errors, setErrors] = useState<ReadonlyMap<Id, string>>(
    () => new Map(),
  );
  const [total, setTotal] = useState<Cents | null>(null);
  const [detail, setDetail] = useState(false);
  const [byLine, setByLine] = useState<ReadonlyMap<Id, Cents | null>>(
    () => new Map(),
  );
  const saving = busy !== null;
  // What Home will show once setup is done, as the step stands.
  const preview = alreadyPreview(
    rows,
    { checked, amounts, total, detail, byLine },
    { ...ctx, pots: props.pots, accounts: props.accounts },
    today,
  );
  const split = splitSentence(total, byLine);
  const fieldId = (lineId: Id) => `${uid}-amount-${lineId}`;

  const toggle = <T,>(set: ReadonlySet<T>, value: T, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
  };
  const amountOf = (row: AlreadyRow): Cents | null =>
    amounts.has(row.line.id) ? (amounts.get(row.line.id) ?? null) : row.planned;

  const start = () =>
    void advance("continue", async () => {
      const result = beforePocketBody(rows, {
        checked,
        amounts,
        total,
        detail,
        byLine,
      });
      if (!result.ok) {
        setErrors(result.errors);
        setEditing((open) => new Set([...open, ...result.errors.keys()]));
        const first = rows.find((r) => result.errors.has(r.line.id));
        if (first) {
          requestAnimationFrame(() =>
            document.getElementById(fieldId(first.line.id))?.focus(),
          );
        }
        return false;
      }
      setErrors(new Map());
      await run({ type: "beforePocket.set", body: result.body });
      return true;
    });

  return (
    <div className="flex flex-col gap-8">
      {errorBox}
      {rows.length > 0 ? (
        <section aria-labelledby={`${uid}-dated`} className="flex flex-col">
          <h2
            id={`${uid}-dated`}
            className="mb-2 text-title-medium text-on-surface"
          >
            Revenus et dépenses à date fixe
          </h2>
          <ul className="-mx-4 flex flex-col">
            {rows.map((row) => {
              const id = row.line.id;
              const on = checked.has(id);
              const amount = amountOf(row);
              const open = editing.has(id);
              return (
                <li key={id} className="flex flex-col">
                  <Checkbox
                    checked={on}
                    disabled={saving}
                    error={errors.has(id)}
                    onChange={(value) =>
                      setChecked((s) => toggle(s, id, value))
                    }
                    label={
                      <>
                        <span aria-hidden>{row.line.name}</span>
                        <span className="sr-only">{rowLabel(row)}</span>
                      </>
                    }
                    trailing={
                      <span className="flex items-center gap-1 pe-1 max-[18.75rem]:ms-auto">
                        {amount !== null ? (
                          <MoneyText
                            cents={amount}
                            style={on ? "plain" : "pencil"}
                            inRow
                            className="text-body-large"
                          />
                        ) : null}
                        <IconButton
                          icon="edit"
                          label="Modifier le montant"
                          aria-expanded={open}
                          aria-controls={open ? fieldId(id) : undefined}
                          disabled={saving}
                          onClick={() =>
                            setEditing((s) => toggle(s, id, !s.has(id)))
                          }
                        />
                      </span>
                    }
                  />
                  {open ? (
                    <div className="ps-14 pe-4 pb-2">
                      <MoneyField
                        id={fieldId(id)}
                        label={row.line.name}
                        value={amount}
                        readOnly={saving}
                        errorText={errors.get(id) ?? null}
                        onValueChange={(cents) => {
                          setAmounts((m) => new Map(m).set(id, cents));
                          if (errors.has(id)) {
                            setErrors((e) => {
                              const next = new Map(e);
                              next.delete(id);
                              return next;
                            });
                          }
                        }}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <MoneyField
          label="Déjà dépensé au quotidien"
          value={total}
          allowZero
          readOnly={saving}
          onValueChange={(cents) => setTotal(cents)}
        />
        {spending.length > 0 ? (
          <>
            <Button
              variant="text"
              icon={detail ? "expand_less" : "expand_more"}
              aria-expanded={detail}
              aria-controls={`${uid}-detail`}
              className="-ms-3 self-start"
              onClick={() => setDetail((d) => !d)}
            >
              Détailler par ligne
            </Button>
            <div
              id={`${uid}-detail`}
              className={detail ? "flex flex-col gap-4" : "hidden"}
            >
              {split ? (
                <p className="text-body-medium text-on-surface-variant">
                  <MoneyInText text={split} />
                </p>
              ) : null}
              {spending.map(({ line, planned }) => (
                <MoneyField
                  key={line.id}
                  label={line.name}
                  hint={planned > 0 ? plannedHint(planned) : undefined}
                  hintAtRest
                  value={byLine.get(line.id) ?? null}
                  allowZero
                  readOnly={saving}
                  onValueChange={(cents) =>
                    setByLine((m) => new Map(m).set(line.id, cents))
                  }
                />
              ))}
            </div>
          </>
        ) : null}
      </section>

      {/* _Reste à dépenser aujourd’hui_ as Home will show it: a Result
          strip pinned with the buttons, ink amount.display (setup.md § Step
          6, audit S1). */}
      <StepButtons
        step="already"
        busy={busy}
        pinned
        onSkip={() => void advance("skip")}
        onContinue={start}
        before={
          <ResultStrip
            label="Reste à dépenser aujourd’hui"
            amount={preview}
            kind="real"
            size="display"
          />
        }
      />
    </div>
  );
}
