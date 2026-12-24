"use client";
import {
  activityEditPreview,
  addBundle,
  addedText,
  type CommandInput,
  countsForMonths,
  createLineLabel,
  DESCRIPTION_MAX,
  type EditorAction,
  EXPENSE_NAME_MAX,
  editorActions,
  formatMoney,
  type Id,
  isUndated,
  lineIcon,
  type MonthKey,
  monthInputWithRules,
  nameSuggestions,
  newId,
  newLineOffer,
  newLineStart,
  onlyTagsChanged,
  retagged,
  SCHEMA_MESSAGES,
  type Transaction,
  UNDATED_COPY,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useBundle, useRecordRevision, useStoreActions } from "@/local/react";
import { runOrThrow } from "@/local/run";
import { accountHref } from "@/ui/accounts/account-href";
import { addHref } from "@/ui/add/add-href";
import { addDataFrom } from "@/ui/add/add-local";
import { plannedByLine } from "@/ui/add/add-view";
import {
  enterSettles,
  preventJoinedAmounts,
  rawCents,
  refusalMessage,
  settledAmount,
  type TypingStep,
  typeInField,
  wasLeft,
} from "@/ui/add/amount";
import {
  type AddDraft,
  countsForChoices,
  countsForOf,
  draftChanged,
  draftFromTransaction,
  editLimits,
  lineFits,
  modeOf,
  potChoices,
  potLocked,
  selectLine,
  setDate,
  setFrom,
  setRefund,
  setTo,
  setType,
  usableAccounts,
  validateDraft,
} from "@/ui/add/draft";
import { EmojiPicker } from "@/ui/add/emoji-picker";
import { LinePickerDialog } from "@/ui/add/line-picker";
import { TagsField } from "@/ui/add/tags-field";
import { useNewLine } from "@/ui/add/use-new-line";
import { AmountEntry, ObjectSheet } from "@/ui/objects";
import { groupVars, iconOf } from "@/ui/objects/look";
import { PickRow } from "@/ui/objects/pick-row";
import { SheetDraft } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { NEW_OPTION } from "@/ui/plan/creations";
import { useConfirmLeave, useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ownChange } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { Chip } from "@/ui/system/chip";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Chevron } from "@/ui/system/disclosure";
import { ICON_END, ICON_END_BELOW_LARGE } from "@/ui/system/header-end";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { SumUnder, useSumTotal } from "@/ui/system/money-field-total";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { useSnackbar } from "@/ui/system/snackbar";
import { useSheet } from "@/ui/system/use-sheet";
import type { ActivityData } from "./activity-local";
import { DatePickRow } from "./date-pick-row";
import { monthTitle } from "./days";
import { PendingTransferNote } from "./pending-transfer";
import { rowView } from "./rows";
import { TransactionDetail } from "./transaction-detail";

type Props = {
  data: ActivityData;
  tx: Transaction;
  onReady: () => void;
  onClose: () => void;
  onSaved: (repeat: boolean) => void;
  onDelete: () => void;
};
/**
 * Under the narrow width (200 % zoom) a row puts its value under its name,
 * as the editor's own rows did, until PickRow stacks by itself (WCAG
 * 1.4.10; contract request to web-objects).
 */
const STACK_ROW =
  "max-narrow:grid-cols-1 max-narrow:h-auto max-narrow:min-h-12 max-narrow:py-1 max-narrow:[&>.obj-pick-icon]:col-start-1 max-narrow:[&>.obj-pick-icon]:justify-self-end";
/** A field's row: the field full width under the name, a select's chevron on it. */
const STACK = `${STACK_ROW} max-narrow:[&>:is(input,select)]:col-span-full max-narrow:[&>:is(input,select)]:row-auto max-narrow:[&>:is(input,select)]:h-10 max-narrow:[&>.obj-pick-icon]:row-start-2`;

const NO_PLAN: ReadonlyMap<Id, number> = new Map();

type Action = Extract<CommandInput, { type: "transaction.activity" }>["action"];
function LineChoices({
  data,
  selected,
  lines,
  choose,
  disabled,
}: {
  data: ActivityData;
  selected?: string | null;
  lines: ActivityData["lines"];
  choose: (lineId: Id | null) => void;
  disabled: boolean;
}) {
  return (
    <div className="mt-3 grid gap-2 slim:grid-cols-2">
      {lines.map((line) => {
        const group = data.groups.find((g) => g.id === line.groupId);
        return (
          <button
            key={line.id}
            type="button"
            disabled={disabled}
            aria-pressed={
              selected === undefined ? undefined : selected === line.id
            }
            className="flex min-h-touch-target items-center gap-x-2 rounded-small bg-(--track) px-3 text-start font-medium wrap-anywhere aria-pressed:outline-3 aria-pressed:outline-primary disabled:opacity-50"
            style={group ? groupVars(group.color) : undefined}
            onClick={() => choose(selected === line.id ? null : line.id)}
          >
            {group ? (
              <Icon name={iconOf(lineIcon(line, group))} size={20} />
            ) : null}
            {line.name}
          </button>
        );
      })}
    </div>
  );
}

export function Editor({
  data,
  tx: live,
  onReady,
  onClose,
  onSaved,
  onDelete,
}: Props) {
  useLayoutEffect(onReady, [onReady]);
  const router = useRouter();
  const store = useStoreActions();
  const revision = useRecordRevision();
  const snackbar = useSnackbar();
  const leave = useConfirmLeave();
  const id = useId();
  const [tx, setOriginal] = useState(live);
  const [pendingTransferId] = useState<Id>(newId);
  const ctx = { ...data, storedCountsFor: tx.countsFor, anyMonth: true };
  const legacy =
    !tx.name &&
    tx.description &&
    tx.description.length <= EXPENSE_NAME_MAX &&
    tx.type !== "transfer" &&
    tx.type !== "adjustment";
  const initial = () =>
    draftFromTransaction(
      legacy ? { ...tx, name: tx.description, description: null } : tx,
      ctx,
    );
  const [start, setStart] = useState(initial);
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [split, setSplit] = useState(false);
  const { raw: part, onRaw: setPart, entry, onKey } = useSheetAmount("");
  const changed = draftChanged(start, draft);
  useLeaveGuard(changed && !busy);
  const update = (patch: Partial<AddDraft>) => setDraft({ ...draft, ...patch });
  // Why the amount can't be read, or what was pasted: until its next edit.
  // Nothing saves until then, whatever stands there (KD3).
  const [amountError, setAmountError] = useState<string | null>(null);
  // The amount's comma was typed as a dot (`Typing`).
  const dotTyped = useRef(false);
  const sum = useSumTotal(amountError ? "" : draft.amountText);
  const onAmount = (step: TypingStep) => {
    if ("raw" in step) {
      dotTyped.current = step.dot;
      setAmountError(null);
      update({ amountText: step.raw });
      return;
    }
    setAmountError(refusalMessage(step.text));
    // A paste refused leaves the amount that was there.
    if (!step.whole) update({ amountText: step.text });
  };
  /** The amount is left, or Enter goes on with it: a sum becomes its total. */
  const settleAmount = (left: boolean) => {
    const { amountText } = draft;
    const total = settledAmount(amountText);
    if (total !== amountText) update({ amountText: total });
    else if (left && amountText !== "" && rawCents(amountText) === null)
      setAmountError(refusalMessage(amountText));
  };
  // The name as typed here, until one of the known ones is taken (LG-61).
  const [typedName, setTypedName] = useState("");
  const names =
    useBundle(
      (state) =>
        typedName.trim() === ""
          ? []
          : nameSuggestions({
              mode: modeOf(draft),
              typed: typedName,
              today: data.today,
              month: data.current,
              ctx: monthInputWithRules(state, data.rules, data.current),
            }),
      [typedName, draft.type, draft.refund, data.today],
    ) ?? [];
  const picker = useSheet<true>();
  const planned =
    useBundle(
      (state) =>
        picker.open
          ? plannedByLine(addDataFrom(addBundle(state, { today: data.today })))
          : null,
      [picker.open, data.today],
    ) ?? NO_PLAN;
  const valid = amountError
    ? { ok: false as const, errors: { amount: amountError } }
    : validateDraft(draft, ctx, { original: tx, pendingTransferId });
  if (valid.ok && legacy && draft.name === start.name && !draft.description) {
    valid.body.name = null;
    valid.body.description = tx.description;
  }
  const preview = useBundle(
    (state) =>
      valid.ok && tx.type !== "adjustment"
        ? activityEditPreview(state, data.today, tx, valid.body)
        : null,
    [draft, tx, data.today, amountError],
  );
  const stale = live.updatedAt !== tx.updatedAt;
  // Its tag renamed beside it: the form goes on, with what was typed.
  if (stale && !busy && onlyTagsChanged(tx, live)) {
    setOriginal(live);
    setStart({ ...start, tags: live.tags });
    setDraft({ ...draft, tags: retagged(draft.tags, tx.tags, live.tags) });
  }
  function reset() {
    const next = draftFromTransaction(
      !live.name &&
        live.description &&
        live.description.length <= EXPENSE_NAME_MAX &&
        live.type !== "transfer"
        ? { ...live, name: live.description, description: null }
        : live,
      data,
    );
    setOriginal(live);
    setAmountError(null);
    setTypedName("");
    setStart(next);
    setDraft(next);
  }
  const line = data.lines.find((l) => l.id === draft.lineId);
  const originalLine = data.lines.find((l) => l.id === tx.lineId);
  const limits = editLimits(tx, data);
  const limited = limits?.fields === "amountAndLine";
  const transfer = tx.type === "transfer";
  const locked = potLocked(data, tx);
  const options = data.lines.filter(
    (l) =>
      (!l.archivedAt || l.id === draft.lineId) && lineFits(l, modeOf(draft)),
  );
  const spending = options.filter((l) => l.kind === "spending");
  const suggest =
    tx.type === "expense" &&
    !tx.lineId &&
    draft.type === "expense" &&
    !draft.refund &&
    !data.closedMonths.includes(countsForOf(start, ctx)) &&
    !limited &&
    spending.length > 0;
  const canMakeLine = newLineOffer({
    mode: modeOf(draft),
    query: "",
    lines: data.lines,
    groups: data.groups,
  });
  const splitLines = data.lines.filter(
    (l) => !l.archivedAt && l.kind === "spending" && l.id !== tx.lineId,
  );
  const month = countsForOf(draft, ctx);
  const closed = data.closedMonths.includes(month);
  // What the line would have left, or which line to choose.
  const note =
    draft.paidFromPotId || closed
      ? null
      : line
        ? preview?.line
          ? "left"
          : null
        : suggest
          ? "which"
          : null;
  const accounts = usableAccounts(data);
  const accountOptions = data.accounts
    .filter(
      (a) =>
        accounts.includes(a) ||
        tx.accountId === a.id ||
        tx.toAccountId === a.id,
    )
    .map((a) => (
      <option key={a.id} value={a.id}>
        {a.name}
      </option>
    ));
  const potOptions = data.pots
    .filter((p) => !p.archivedAt || p.id === tx.potId || p.id === tx.toPotId)
    .map((p) => (
      <option key={p.id} value={`pot:${p.id}`}>
        Poche {p.name}
      </option>
    ));
  const side = (value: string) =>
    value.startsWith("pot:")
      ? { pot: value.slice(4) as Id }
      : { account: value as Id };
  const cents = rawCents(part);
  const ready = cents !== null && cents > 0 && cents < tx.amount;

  const run = (transaction: Transaction, action: Action) =>
    ownChange(
      () =>
        runOrThrow<"transaction.activity">(store, {
          type: "transaction.activity",
          transaction,
          action,
        }),
      revision,
    );
  const submit = async (action: Action, message: string) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      const result = await run(tx, action);
      setSplit(false);
      onSaved(action.kind === "repeat");
      snackbar.show(message, {
        label: "Annuler",
        onAction: async () => {
          try {
            await run(result.transaction, result.undo);
          } catch (error) {
            snackbar.show(apiErrorMessage(error));
          }
        },
      });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const splitTo = (lineId: Id | null) => {
    if (!ready) return;
    const lineName = lineId
      ? data.lines.find((l) => l.id === lineId)?.name
      : undefined;
    void submit(
      { kind: "split", amount: cents, lineId },
      `${formatMoney(cents)} ${lineName ? `dans ${lineName}` : "hors plan"}`,
    );
  };
  const pickLine = (lineId: Id | null) =>
    setDraft((now) => selectLine(now, lineId, data));
  const newLine = useNewLine<null>(data.lines, (_, lineId) => pickLine(lineId));
  const makeLine = (name: string) => {
    const mode = modeOf(draft);
    if (mode === "transfer") return;
    newLine.show({
      asked: null,
      start: newLineStart({
        mode,
        name,
        date: draft.date,
        // From the operation's month; a closed or a coming one, from now.
        month: month > data.current || closed ? data.current : month,
        groups: data.groups,
        lines: data.lines,
      }),
    });
  };
  const does: Record<EditorAction, Omit<MenuItem, "label">> = {
    repeat: {
      icon: "add",
      onSelect: () =>
        leave(
          () =>
            void submit(
              { kind: "repeat" },
              `${rowView(tx, data).primary}, ${formatMoney(tx.amount)} aujourd’hui`,
            ),
        ),
    },
    split: {
      icon: "edit",
      onSelect: () =>
        leave(() => {
          reset();
          setPart("");
          setSplit(true);
        }),
    },
    // Add opens over this page: what was dropped to go there stays dropped.
    refund: {
      icon: "undo",
      onSelect: () =>
        leave(() => {
          reset();
          router.push(addHref({ refund: tx.id }));
        }),
    },
    line: { icon: "edit_note", onSelect: () => picker.show(true) },
  };
  const menu: MenuItem[] = editorActions({
    tx,
    line: originalLine ?? null,
    accountOpen: accounts.some((a) => a.id === tx.accountId),
    potLocked: locked,
    otherLines: splitLines.length > 0,
    lineRow: !suggest,
  }).map(({ key, label }) => ({ label, ...does[key] }));
  menu.push({
    label: "Supprimer",
    icon: "delete",
    destructive: true,
    onSelect: () => leave(onDelete),
  });
  const bar = (
    <div className="sticky top-0 z-(--z-sticky) flex min-h-14 items-center bg-surface large:static large:min-h-12">
      {/* The back glyph on TopAppBar's (its row's 8px, RC19). */}
      <span className="-ms-2 large:hidden">
        <IconButton
          icon="arrow_back"
          label="Retour à l’activité"
          onClick={onClose}
        />
      </span>
      <h2
        hidden={!limits}
        id={limits ? id : undefined}
        className="min-w-0 flex-1 text-title-large wrap-anywhere"
      >
        {rowView(tx, data).primary}
      </h2>
      {/* Nothing to choose while it saves: it stays in its place. */}
      <span inert={busy} className="contents">
        <Menu items={menu} className={ICON_END_BELOW_LARGE} />
      </span>
      <span className={cx(ICON_END, "hidden large:block")}>
        <IconButton icon="close" label="Fermer" onClick={onClose} />
      </span>
    </div>
  );
  if (!limits)
    return (
      <TransactionDetail
        tx={tx}
        world={data}
        headingId={id}
        bar={
          <>
            {bar}
            <Button variant="text" href={accountHref(tx.accountId)}>
              Corriger le solde
            </Button>
          </>
        }
        onEscape={onClose}
      />
    );
  return (
    <article
      tabIndex={-1}
      aria-labelledby={id}
      className="outline-none"
      onKeyDown={(e) => {
        if (
          e.key === "Escape" &&
          !e.defaultPrevented &&
          !split &&
          !document.querySelector("dialog[open],[role=menu]:popover-open")
        ) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      {bar}
      <form
        className="flex min-h-[calc(100dvh-3.5rem)] flex-col large:min-h-[calc(100dvh-12rem)]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid.ok || !changed || busy || stale) return;
          const msg =
            tx.lineId !== draft.lineId &&
            draft.type === "expense" &&
            !draft.refund
              ? line
                ? `Dépense rangée dans ${line.name}`
                : "Dépense hors plan"
              : "Modification enregistrée";
          void submit({ kind: "edit", body: valid.body }, msg);
        }}
      >
        <fieldset disabled={busy} className="min-w-0 pb-8">
          <SumUnder
            align="start"
            cents={sum}
            refused={
              amountError ? (
                <span role="alert" id={`${id}-amount`} className="text-error">
                  {amountError}
                </span>
              ) : null
            }
          >
            {/* The lock's .amtl: 52px, tight, its € 30px, 8px after (FX-08). */}
            <label className="flex items-baseline gap-2 text-amount-pocket-figure [font-feature-settings:var(--text-amount-pocket-figure--font-feature-settings)] [font-variation-settings:var(--text-amount-pocket-figure--font-variation-settings)]">
              <span className="sr-only">Montant en euros</span>
              <input
                {...preventJoinedAmounts(() =>
                  setAmountError(SCHEMA_MESSAGES.amountMissing),
                )}
                aria-invalid={amountError ? true : undefined}
                aria-describedby={amountError ? `${id}-amount` : undefined}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={draft.amountText}
                size={Math.max(1, draft.amountText.length)}
                className="min-w-0 max-w-[85%] [field-sizing:content]"
                onInput={(e) => {
                  // The amount still there, put back over itself after a paste
                  // refused: no change to React, and it counts again.
                  if (amountError && e.currentTarget.value === draft.amountText)
                    setAmountError(null);
                }}
                onChange={(e) =>
                  onAmount(
                    typeInField(e.target, e.nativeEvent as InputEvent, {
                      raw: draft.amountText,
                      dot: dotTyped.current,
                    }),
                  )
                }
                onBlur={(e) => {
                  if (wasLeft(e.target)) settleAmount(true);
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing &&
                    enterSettles(e.currentTarget)
                  )
                    settleAmount(false);
                }}
              />
              <span
                aria-hidden
                className="text-(length:--text-amount-path) tracking-normal"
              >
                €
              </span>
            </label>
          </SumUnder>
          <Reveal show={stale && !busy}>
            <div role="alert">
              Cette opération a changé.{" "}
              <Button variant="text" onClick={reset}>
                Actualiser
              </Button>
            </div>
          </Reveal>
          <Reveal show={closed} swap={month}>
            <p className="mt-3 text-pencil">
              {monthTitle(month, data.today)} est clôturé. La différence sera
              reportée sur {monthTitle(data.current, data.today).toLowerCase()}.
            </p>
          </Reveal>
          {limited ? <p className="mt-3 text-pencil">Avant Pocket</p> : null}
          {transfer ? (
            <p className="mt-3 text-pencil">
              {draft.fromPotId || draft.toPotId
                ? "Un virement avec une poche, ce n’est pas une dépense."
                : "D’un compte à l’autre, ce n’est pas une dépense."}
            </p>
          ) : null}
          <Reveal show={note !== null} swap={note ?? undefined}>
            {note === "left" &&
            line &&
            isUndated(line) &&
            preview?.line?.remaining === 0 ? (
              // One purchase, made by this one: nothing is left of it.
              <p className="mt-3 text-pencil">
                {line.name} : {UNDATED_COPY.made}
              </p>
            ) : note === "left" && line && preview?.line ? (
              <p className="mt-3 text-pencil">
                {line.name} : {preview.line.remaining < 0 ? "" : "il reste "}
                <b className="num-ink text-on-surface">
                  <CrossFade
                    text={formatMoney(Math.abs(preview.line.remaining))}
                    quiet
                  />
                </b>
                {preview.line.remaining < 0 ? " de trop" : ""} sur{" "}
                {formatMoney(preview.line.planned)}
              </p>
            ) : note === "which" ? (
              <p className="mt-3 text-pencil">
                Hors plan. Dans quelle ligne la ranger ?
              </p>
            ) : null}
          </Reveal>
          {suggest ? (
            <LineChoices
              lines={spending}
              selected={draft.lineId}
              choose={(key) => setDraft(selectLine(draft, key, data))}
              data={data}
              disabled={busy}
            />
          ) : null}
          {/* One hairline between every row, the locks' `--rule` (FY-05,
              FL-11). */}
          <div className="mt-4">
            {!limited && !transfer ? (
              <>
                <PickRow label="Nom" className={STACK}>
                  <input
                    type="text"
                    autoComplete="off"
                    maxLength={EXPENSE_NAME_MAX}
                    placeholder="Facultatif"
                    value={draft.name}
                    onChange={(e) => {
                      update({ name: e.target.value });
                      setTypedName(e.target.value);
                    }}
                  />
                </PickRow>
                <Reveal show={names.length > 0}>
                  <RowFades scope="" rows="[data-names] > *">
                    {/* Under the row's value column, as its tags are. */}
                    <div
                      data-names=""
                      className="flex flex-wrap gap-2 pb-3 ps-29 max-slim:ps-25 max-narrow:ps-0"
                    >
                      {names.map((known) => (
                        <Chip
                          key={known.name}
                          pill
                          onClick={() => {
                            update({
                              name: known.name,
                              emoji: draft.emoji ?? known.emoji,
                            });
                            setTypedName("");
                          }}
                        >
                          {known.name}
                        </Chip>
                      ))}
                    </div>
                  </RowFades>
                </Reveal>
              </>
            ) : null}
            {!suggest && !transfer ? (
              <PickRow label="Ligne" className={STACK}>
                <select
                  value={draft.lineId ?? ""}
                  onChange={(e) => {
                    if (e.target.value === NEW_OPTION) makeLine("");
                    else pickLine((e.target.value || null) as Id | null);
                  }}
                >
                  <option value="">Hors plan</option>
                  {options.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                  {canMakeLine ? (
                    <option value={NEW_OPTION}>{createLineLabel("")}</option>
                  ) : null}
                </select>
              </PickRow>
            ) : null}
            {!limited ? (
              <>
                <DatePickRow
                  className={STACK}
                  value={draft.date}
                  max={data.today}
                  today={data.today}
                  onChange={(day) => setDraft(setDate(draft, day, ctx))}
                />
                <PickRow
                  label={transfer ? "Depuis" : "Compte"}
                  className={STACK}
                >
                  <select
                    value={
                      draft.fromPotId
                        ? `pot:${draft.fromPotId}`
                        : (draft.accountId ?? "")
                    }
                    onChange={(e) =>
                      setDraft(setFrom(draft, side(e.target.value), data))
                    }
                  >
                    {accountOptions}
                    {transfer ? potOptions : null}
                  </select>
                </PickRow>
                {transfer ? (
                  <PickRow label="Vers" className={STACK}>
                    <select
                      value={
                        draft.toPotId
                          ? `pot:${draft.toPotId}`
                          : (draft.toAccountId ?? "")
                      }
                      onChange={(e) =>
                        setDraft(setTo(draft, side(e.target.value), data))
                      }
                    >
                      {accountOptions}
                      {potOptions}
                    </select>
                  </PickRow>
                ) : null}
                {/* The summary is the row and draws its own rule; its tags
                    wrap whole, the row as tall as they need (FY-01). */}
                <details className="m-details">
                  <summary
                    className={cx(
                      "obj-pick h-auto min-h-12.5 cursor-pointer list-none py-1 [&::-webkit-details-marker]:hidden",
                      // The chevron beside the name, the tags under it.
                      STACK_ROW,
                      "max-narrow:[&>.obj-pick-icon]:row-start-1",
                    )}
                  >
                    <span>Étiquette</span>
                    <span className="font-medium wrap-anywhere">
                      {draft.tags.join(", ") || "Aucune"}
                    </span>
                    <Chevron className="obj-pick-icon" />
                  </summary>
                  <div>
                    <TagsField
                      id={`${id}tags`}
                      recent={data.tags}
                      tags={draft.tags}
                      onChange={(tags) => update({ tags })}
                    />
                  </div>
                </details>
                <details className="m-details border-t border-rule">
                  <summary className="flex min-h-12 cursor-pointer items-center justify-between font-semibold text-primary">
                    Plus d’options
                    <Chevron />
                  </summary>
                  <div>
                    {!transfer && !locked ? (
                      <PickRow label="Type" className={STACK}>
                        <select
                          value={modeOf(draft)}
                          onChange={(e) => {
                            const type = e.target.value;
                            setDraft(
                              setRefund(
                                setType(
                                  draft,
                                  type === "income" ? "income" : "expense",
                                  data,
                                ),
                                type === "refund",
                                data,
                              ),
                            );
                          }}
                        >
                          <option value="expense">Dépense</option>
                          <option value="refund">Remboursement</option>
                          <option value="income">Revenu</option>
                        </select>
                      </PickRow>
                    ) : null}
                    <PickRow label="Compte pour" className={STACK}>
                      <select
                        value={month}
                        onChange={(e) =>
                          update({ countsFor: e.target.value as MonthKey })
                        }
                      >
                        {countsForMonths(
                          countsForChoices(draft, ctx),
                          data.closedMonths,
                          (m) => monthTitle(m, data.today),
                        ).map((o) => (
                          <option value={o.value} key={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </PickRow>
                    <Reveal show={draft.type === "expense" && !draft.refund}>
                      <PickRow label="Payée avec" className={STACK}>
                        <select
                          disabled={locked}
                          value={draft.paidFromPotId ?? ""}
                          onChange={(e) =>
                            update({
                              paidFromPotId: (e.target.value ||
                                null) as Id | null,
                            })
                          }
                        >
                          <option value="">Le compte</option>
                          {potChoices(data, tx).map((p) => (
                            <option
                              key={p.pot.id}
                              value={p.pot.id}
                              disabled={
                                p.empty && p.pot.id !== tx.paidFromPotId
                              }
                            >
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </PickRow>
                    </Reveal>
                    <PickRow label="Description" className={STACK}>
                      <input
                        type="text"
                        maxLength={DESCRIPTION_MAX}
                        value={draft.description}
                        onChange={(e) =>
                          update({ description: e.target.value })
                        }
                      />
                    </PickRow>
                    {!transfer ? (
                      <div className="flex min-h-12 items-center justify-between text-pencil">
                        Émoji
                        <EmojiPicker
                          value={draft.emoji}
                          onChange={(emoji) => update({ emoji })}
                        />
                      </div>
                    ) : null}
                  </div>
                </details>
              </>
            ) : null}
          </div>
          <PendingTransferNote
            tx={tx}
            pending={data.pendingTransfers}
            world={data}
            today={data.today}
          />
          <p className="mt-5 text-body-medium text-pencil">{addedText(tx)}</p>
        </fieldset>
        {changed ? (
          <div className="sticky bottom-0 z-(--z-dock) -mx-4 mt-auto rounded-t-large bg-surface-container-lowest p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-tray large:mx-0">
            {/* The amount's own is said under it. */}
            <Reveal show={!valid.ok && !amountError}>
              {valid.ok ? null : (
                <p role="alert">{Object.values(valid.errors)[0]}</p>
              )}
            </Reveal>
            {preview && preview.forecast !== preview.previous ? (
              <p
                role="status"
                className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2"
              >
                {preview.forecast < 0 ? "Il manquerait" : "Reste à dépenser"}
                <b className="num-ink text-amount-title">
                  <CrossFade
                    text={formatMoney(Math.abs(preview.forecast), {
                      centsMode: "always",
                    })}
                    quiet
                  />
                </b>
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                className="flex-1 large:flex-none"
                loading={busy}
                disabled={!valid.ok || (stale && !busy)}
              >
                Enregistrer
              </Button>
              <Button
                type="button"
                variant="text"
                disabled={busy}
                onClick={(event) => {
                  reset();
                  event.currentTarget
                    .closest("article")
                    ?.focus({ preventScroll: true });
                }}
              >
                Annuler
              </Button>
            </div>
          </div>
        ) : null}
      </form>
      <LinePickerDialog
        // A new one each time: it opens on the line chosen now.
        key={picker.round}
        open={picker.open}
        data={data}
        mode={modeOf(draft)}
        planned={planned}
        current={draft.lineId}
        onClose={picker.close}
        onPick={(lineId) => {
          picker.close();
          pickLine(lineId);
        }}
        onNew={(name) => {
          picker.close();
          makeLine(name);
        }}
      />
      {newLine.dialog}
      <ObjectSheet
        open={split}
        onClose={() => setSplit(false)}
        title="Séparer une partie"
      >
        <SheetDraft
          typed={split && !busy && (part !== "" || entry.refused !== null)}
        />
        <AmountEntry {...entry} ink />
        <p className="my-3">
          {ready
            ? `${formatMoney(tx.amount - cents)} restent ${originalLine ? `dans ${originalLine.name}` : "hors plan"}.`
            : `Moins de ${formatMoney(tx.amount)} à placer sur une autre ligne.`}
        </p>
        <LineChoices
          data={data}
          lines={splitLines}
          choose={splitTo}
          disabled={!ready || busy}
        />
        {tx.lineId ? (
          <Button
            variant="text"
            disabled={!ready || busy}
            onClick={() => splitTo(null)}
          >
            Hors plan
          </Button>
        ) : null}
        <SheetKeypad onKey={onKey} />
      </ObjectSheet>
    </article>
  );
}
