"use client";

import {
  type Cents,
  HOME_COPY,
  type Id,
  type IsoDate,
  type Line,
  type MonthInput,
  type MonthKey,
  moveSheetView,
  newId,
} from "@pocket/shared";
import { useId, useMemo, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { monthKindOf, sourcesFor } from "./month-actions";

/** What the form sends; `id` is the opening's, so the money moves once. */
export type Move = { id: Id; from: Line; amount: Cents };

export type MoveAsk = { line: Line; over: Cents };

type MoveSheetProps = {
  ask: MoveAsk | null;
  input: MonthInput;
  current: MonthKey;
  today: IsoDate;
  onClose: () => void;
  /** Throws on a refusal: the form says it and keeps its values (R13). */
  onMove: (to: Line, move: Move) => Promise<void>;
};

const viewOf = (
  { ask, input, current, today }: MoveSheetProps & { ask: MoveAsk },
  form: { selected: Id | null; amount: Cents | null },
) =>
  moveSheetView({
    kind: monthKindOf(input.month, current),
    month: input.month,
    target: ask.line,
    over: ask.over,
    sources: sourcesFor(input, today, ask.line.id),
    lines: input.lines,
    ...form,
  });

/**
 * _Prendre sur une autre ligne_ from a line in Plan (pocket-components § Move
 * money sheet): an amount first, what is missing when the line is over, then
 * the lines with room, and a button that says the whole move.
 */
export function MoveSheet(props: MoveSheetProps) {
  const { ask, onClose } = props;
  return (
    <Dialog
      open={ask !== null}
      onClose={onClose}
      title={
        ask
          ? viewOf({ ...props, ask }, { selected: null, amount: null }).title
          : ""
      }
      form
    >
      {ask ? <MoveForm key={ask.line.id} {...props} ask={ask} /> : null}
    </Dialog>
  );
}

function MoveForm(props: MoveSheetProps & { ask: MoveAsk }) {
  const { ask, input, onClose, onMove } = props;
  const uid = useId();
  const amountId = `${uid}-amount`;
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const [id] = useState(newId);
  const start = ask.over > 0 ? ask.over : null;
  const [amount, setAmount] = useState<Cents | null>(start);
  const [unread, setUnread] = useState<string | null>(null);
  const [selected, setSelected] = useState<Id | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const view = useMemo(
    () => viewOf(props, { selected, amount }),
    [props, selected, amount],
  );
  const dirty = amount !== start || unread !== null || selected !== null;
  const close = () => (dirty ? setConfirmLeave(true) : onClose());
  useLeaveGuard(dirty && !saving);
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const save = async () => {
    if (saving) return;
    setFormError(null);
    if (view.amount === null) {
      setError(unread ?? HOME_COPY.amountRequired);
      invalid.report([amountId]);
      return;
    }
    const from = input.lines.find((l) => l.id === view.selected);
    if (!from) return;
    setSaving(true);
    try {
      await onMove(ask.line, { id, from, amount: view.amount });
    } catch (problem) {
      setFormError(apiErrorMessage(problem));
      setSaving(false);
    }
  };

  if (view.note)
    return (
      <div className="flex flex-col gap-4 text-on-surface">
        <p className="text-body-large text-on-surface-variant">{view.note}</p>
        <Button variant="text" className="self-end" onClick={onClose}>
          Fermer
        </Button>
      </div>
    );
  return (
    <form
      ref={formRef}
      noValidate
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <MoneyField
        id={amountId}
        label={HOME_COPY.amount}
        value={amount}
        autoFocus
        readOnly={saving}
        errorText={error}
        supportingText={view.helper}
        onValueChange={(cents, problem) => {
          setAmount(cents);
          setUnread(problem);
          setError(null);
        }}
      />
      <p className="text-body-medium text-on-surface-variant">
        {view.subtitle}
      </p>
      {[view.spending, view.savings].map((section) =>
        section ? (
          <RadioGroup<Id>
            key={section.title}
            name={`${uid}-from`}
            legend={section.title}
            value={view.selected}
            options={section.rows.map((row) => ({
              value: row.lineId,
              label: row.name,
              description: row.text,
              disabled: saving,
            }))}
            onChange={setSelected}
          />
        ) : null,
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={close}>
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          {view.button ?? HOME_COPY.move}
        </Button>
      </div>
      <DiscardDialog
        open={confirmLeave}
        onContinue={() => setConfirmLeave(false)}
        onDiscard={onClose}
      />
    </form>
  );
}
