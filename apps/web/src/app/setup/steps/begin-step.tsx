"use client";

import {
  beginStrip,
  FIRST_MONTH_COPY as C,
  type Cents,
  type Id,
  type IsoDate,
  type IsoDateTime,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useClockOffset } from "@/local/react";
import { potOptionLabel } from "@/ui/add/draft";
import { useLoadedBundle, useRun } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { MoneyText } from "@/ui/pocket/money-text";
import { noteRestarted } from "@/ui/pocket/restarted";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { TOTAL_AMOUNT, TOTAL_LABEL } from "@/ui/pocket/total-row";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { useDialogGuard, useInvalidSubmit } from "@/ui/system/form-feedback";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import { Reveal } from "@/ui/system/reveal";
import { useValueFade } from "@/ui/system/use-value-motion";
import {
  amountOf,
  type BeginDraft,
  type BeginLine,
  type BeginStep as BeginStepData,
  balanceOf,
  beginBody,
  beginOutcome,
  beginStep,
  EMPTY_DRAFT,
  isTicked,
  leaveDraft,
  lineSpoken,
  lineWhen,
  missingBalance,
  openingTotal,
  signedAmount,
  typeBalance,
  typedBalance,
} from "../first-month";
import { useSetupDraft } from "../setup-draft";
import { StepButtons, useSetupNav } from "./step-frame";

/**
 * The last step, _Ce qui reste à venir ce mois-ci_ (owner round 4, design
 * §1.3; setup.md § Step 6): what is on the accounts today, each balance
 * edited in place; the lines still to come, ticked, each amount its own for
 * this month; in the month's last days, the income of the next one already
 * received; _Reste à dépenser aujourd’hui_ as Home shows it next. `restart`
 * (§1.5): the same step on a first month already under way, its button
 * _Repartir d’aujourd’hui_, what already counts for the next month shown.
 */
export function BeginStep({
  today,
  restart,
}: {
  today: IsoDate;
  restart: boolean;
}) {
  const { busy, advance, errorBox } = useSetupNav("already");
  const run = useRun();
  const uid = useId();
  const invalid = useInvalidSubmit();
  // The store's corrected clock (R4), as the command will have it.
  const offset = useClockOffset();
  // Kept while in setup (_Retour_, then this step again).
  const [kept, setKept] = useSetupDraft("begin", !restart);
  const draft = kept ?? EMPTY_DRAFT;
  const setDraft = (change: (now: BeginDraft) => BeginDraft) =>
    setKept((now) => change(now ?? EMPTY_DRAFT));
  /** The balances whose field is open. */
  const [open, setOpen] = useState<ReadonlySet<Id>>(() => new Set());
  const [missing, setMissing] = useState<Id | null>(null);
  const [editing, setEditing] = useState<BeginLine | null>(null);
  const read = useLoadedBundle(
    (state) => {
      // Read with the records, never kept: a row added since an older `now`
      // is in the balances and would be counted as spent after the start too.
      const now = new Date(Date.now() + offset).toISOString() as IsoDateTime;
      const step = beginStep(state, today, now);
      return { step, result: beginOutcome(state, step, draft, today, now) };
    },
    [today, offset, draft],
  );
  // A step left stays mounted, hidden (`cacheComponents`): its effects are
  // cleaned up then, and run again when it is reopened.
  // It is also what _Réessayer_ sends, which runs the first press's save again:
  // an amount may have been corrected since.
  const latest = useRef<{ step: BeginStepData; draft: typeof draft } | null>(
    null,
  );
  latest.current = read ? { step: read.step, draft } : null;
  useEffect(
    () => () => {
      const left = latest.current?.step;
      if (left) setKept((now) => now && leaveDraft(left, now));
      setMissing(null);
    },
    [setKept],
  );
  if (!read) return null;
  const { step, result } = read;
  const { left, planned, pots } = result;
  // With only what the spending lines still plan, its own row says it.
  const help =
    step.lines.length > 0 ? C.help : planned > 0 ? null : C.nothingLeft;
  const saving = busy !== null;
  const fieldId = (accountId: Id) => `${uid}-balance-${accountId}`;

  const now = { step, draft };
  const confirm = () =>
    void advance("continue", async () => {
      const { step, draft } = latest.current ?? now;
      const empty = missingBalance(step, draft);
      setMissing(empty);
      if (empty !== null) {
        setOpen((o) => new Set(o).add(empty));
        requestAnimationFrame(() => invalid.report([fieldId(empty)]));
        return false;
      }
      // Before the write: the page leaves as soon as it shows.
      if (restart) noteRestarted();
      try {
        await run({ type: "month.begin", body: beginBody(step, draft) });
        setKept(() => null);
      } catch (error) {
        noteRestarted(false);
        throw error;
      }
      return true;
    });

  return (
    <>
      {help ? (
        <p className="mt-2 text-body-medium text-on-surface-variant">{help}</p>
      ) : null}
      <div className="mt-6 flex flex-col gap-8">
        {errorBox}
        {invalid.region}
        <Balances
          step={step}
          draft={draft}
          restart={restart}
          open={open}
          missing={missing}
          saving={saving}
          fieldId={fieldId}
          onOpen={setOpen}
          onChange={(id, cents) => {
            setDraft((d) => typeBalance(d, id, cents));
            if (cents !== null && missing === id) setMissing(null);
          }}
        />

        {step.lines.length > 0 || planned > 0 ? (
          <ul className="-mx-4 flex flex-col">
            {step.lines.map((line) => {
              const ticked = isTicked(line, draft);
              return (
                <li key={line.lineId}>
                  <LineBox
                    line={line}
                    amount={amountOf(line, draft)}
                    signed={signedAmount(line.kind, amountOf(line, draft))}
                    checked={ticked}
                    note={line.dueToday && !ticked ? C.dueToday : null}
                    disabled={saving}
                    onChange={(value) =>
                      setDraft((d) => ({
                        ...d,
                        ticks: new Map(d.ticks).set(line.lineId, value),
                      }))
                    }
                    action={
                      <IconButton
                        icon="edit"
                        label={C.editAmount(line.name)}
                        aria-haspopup="dialog"
                        disabled={saving}
                        onClick={() => setEditing(line)}
                      />
                    }
                  />
                </li>
              );
            })}
            {/* Not lines to tick: what Home counts too, so the rows add up to
                the pinned figure. */}
            {pots.map((pot) => (
              <CountedRow
                key={pot.id}
                name={potOptionLabel(pot.name)}
                cents={pot.amount}
              />
            ))}
            {planned > 0 ? (
              <CountedRow name={C.stillPlanned} cents={-planned} />
            ) : null}
          </ul>
        ) : null}

        {step.early.length > 0 ? (
          <section aria-labelledby={`${uid}-early`}>
            <h2
              id={`${uid}-early`}
              className="mb-2 text-title-medium text-on-surface"
            >
              {C.early(step.nextMonth)}
            </h2>
            <ul className="-mx-4 flex flex-col">
              {step.early.map((line) => (
                <li key={line.lineId}>
                  <LineBox
                    line={line}
                    amount={line.amount}
                    signed={signedAmount("income", line.amount)}
                    checked={draft.early.has(line.lineId)}
                    note={null}
                    disabled={saving}
                    onChange={(value) =>
                      setDraft((d) => {
                        const early = new Set(d.early);
                        if (value) early.add(line.lineId);
                        else early.delete(line.lineId);
                        return { ...d, early };
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <AmountDialog
        line={editing}
        amount={editing ? amountOf(editing, draft) : null}
        onClose={() => setEditing(null)}
        onSave={(line, cents) => {
          setDraft((d) => ({
            ...d,
            amounts: new Map(d.amounts).set(line.lineId, cents),
          }));
          setEditing(null);
        }}
      />

      {/* A Result strip pinned with the buttons: ink, `amount.display`, the
          hero it announces (audit S1). */}
      <StepButtons
        step="already"
        busy={busy}
        pinned
        onContinue={confirm}
        continueLabel={restart ? C.restart : C.begin}
        backHref={restart ? "/" : undefined}
        before={
          <ResultStrip {...beginStrip(left)} kind="real" size="display" />
        }
      />
    </>
  );
}

/** _Sur tes comptes aujourd’hui_: the total, then each balance, edited in place. */
function Balances({
  step,
  draft,
  restart,
  open,
  missing,
  saving,
  fieldId,
  onOpen,
  onChange,
}: {
  step: BeginStepData;
  draft: BeginDraft;
  restart: boolean;
  open: ReadonlySet<Id>;
  missing: Id | null;
  saving: boolean;
  fieldId: (accountId: Id) => string;
  onOpen: (open: ReadonlySet<Id>) => void;
  onChange: (accountId: Id, cents: Cents | null) => void;
}) {
  const id = useId();
  const total = openingTotal(step, draft);
  const totalRef = useValueFade<HTMLSpanElement>(total);
  const toggle = (accountId: Id) => {
    const next = new Set(open);
    if (!next.delete(accountId)) {
      next.add(accountId);
      requestAnimationFrame(() =>
        document.getElementById(fieldId(accountId))?.focus(),
      );
    }
    onOpen(next);
  };
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4">
        <h2 id={id} className={TOTAL_LABEL}>
          {C.balances}
        </h2>
        <span ref={totalRef} className="ms-auto flex pe-11">
          <MoneyText cents={total} className={TOTAL_AMOUNT} />
        </span>
      </div>
      <ul className="flex flex-col">
        {step.accounts.map((account) => {
          const editing = open.has(account.id);
          return (
            <li key={account.id} className="flex flex-col ps-4">
              <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-0">
                <span className="min-w-0 flex-1 max-narrow:basis-full text-body-large text-on-surface">
                  {account.name}
                </span>
                <span className="ms-auto flex items-center gap-1">
                  <MoneyText cents={balanceOf(account, draft)} />
                  <IconButton
                    icon="edit"
                    label={C.editBalance(account.name)}
                    aria-expanded={editing}
                    aria-controls={editing ? fieldId(account.id) : undefined}
                    disabled={saving}
                    onClick={() => toggle(account.id)}
                  />
                </span>
              </div>
              <Reveal show={editing}>
                <div className="pb-2">
                  <MoneyField
                    id={fieldId(account.id)}
                    label={account.name}
                    value={
                      typedBalance(account, draft) === null
                        ? null
                        : balanceOf(account, draft)
                    }
                    allowZero
                    allowNegative
                    readOnly={saving}
                    errorText={
                      missing === account.id
                        ? SCHEMA_MESSAGES.amountMissing
                        : null
                    }
                    onValueChange={(cents) => onChange(account.id, cents)}
                  />
                </div>
              </Reveal>
            </li>
          );
        })}
        {restart && step.alreadyCounted !== 0 ? (
          <li className="flex min-h-12 flex-wrap items-center gap-x-4 ps-4 pe-11">
            <span className="min-w-0 flex-1 max-narrow:basis-full text-body-large text-on-surface-variant">
              {C.alreadyCounted(step.nextMonth)}
            </span>
            <MoneyText
              cents={-step.alreadyCounted}
              sign="ledger"
              className="ms-auto"
            />
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/** A planned amount the figure counts that no tick changes: pencil, signed, no `✎`. */
function CountedRow({ name, cents }: { name: string; cents: Cents }) {
  return (
    <li className="flex min-h-list-one-line flex-wrap items-center gap-x-4 py-2 ps-4 pe-15">
      <span className="min-w-0 flex-1 max-narrow:basis-full text-body-large text-on-surface">
        {name}
      </span>
      <MoneyText
        cents={cents}
        sign="ledger"
        centsMode="hideZero"
        style="pencil"
        className="ms-auto"
        inRow
      />
    </li>
  );
}

/** _[✓] Téléphone, le 20 − 16 € ✎_: the amount is a plan's, in pencil. */
function LineBox({
  line,
  amount,
  signed,
  checked,
  note,
  disabled,
  onChange,
  action = null,
}: {
  line: { name: string; dueDate: IsoDate };
  amount: Cents;
  signed: Cents;
  checked: boolean;
  /** Under the name: a line due today, unticked. */
  note: string | null;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  action?: ReactNode;
}) {
  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      label={
        <>
          <span className="sr-only">{lineSpoken(line, amount)}</span>
          <span aria-hidden>{`${line.name}, ${lineWhen(line)}`}</span>
          <Reveal as="span" show={note !== null}>
            <span className="block text-body-medium text-on-surface-variant">
              <span className="sr-only">. </span>
              {note}
            </span>
          </Reveal>
        </>
      }
      trailing={
        <span
          className={cx(
            "flex items-center gap-1 max-narrow:ms-auto",
            action ? "pe-4" : "pe-15",
          )}
        >
          <MoneyText
            cents={signed}
            sign="ledger"
            centsMode="hideZero"
            style="pencil"
            inRow
          />
          {action}
        </span>
      }
    />
  );
}

/** _[ligne], ce mois-ci_: the line's amount for this month only. */
function AmountDialog({
  line,
  amount,
  onClose,
  onSave,
}: {
  line: BeginLine | null;
  amount: Cents | null;
  onClose: () => void;
  onSave: (line: BeginLine, amount: Cents) => void;
}) {
  return (
    <Dialog
      open={line !== null}
      onClose={onClose}
      title={line ? C.amountTitle(line.name) : ""}
      form
    >
      {line ? (
        <AmountForm
          key={line.lineId}
          initial={amount}
          onClose={onClose}
          onSave={(cents) => onSave(line, cents)}
        />
      ) : null}
    </Dialog>
  );
}

function AmountForm({
  initial,
  onClose,
  onSave,
}: {
  initial: Cents | null;
  onClose: () => void;
  onSave: (amount: Cents) => void;
}) {
  const id = useId();
  const invalid = useInvalidSubmit();
  const [amount, setAmount] = useState(initial);
  const [parseError, setParseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  // Something typed, even unreadable: closing asks first.
  const dirty = amount !== initial || parseError !== null;
  useLeaveGuard(dirty);
  useDialogGuard(form, dirty, () => setAsking(true));
  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-2 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        if (amount !== null) {
          onSave(amount);
          return;
        }
        setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
        invalid.report([id]);
      }}
    >
      {invalid.region}
      <MoneyField
        id={id}
        label="Montant"
        value={amount}
        allowZero
        main
        errorText={error}
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setError(null);
        }}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button
          variant="text"
          onClick={() => (dirty ? setAsking(true) : onClose())}
        >
          Annuler
        </Button>
        <Button type="submit">Enregistrer</Button>
      </div>
      <DiscardDialog
        open={asking}
        onContinue={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          onClose();
        }}
      />
    </form>
  );
}
