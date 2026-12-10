"use client";

import {
  addDays,
  budgetMonthOf,
  capitalize,
  createApiClient,
  EXPENSE_NAME_MAX,
  type Id,
  type IsoDate,
  type MonthKey,
  monthName,
  newId,
  parseMonthKey,
  planFor,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { api, apiErrorMessage, trackedFetch } from "@/lib/api";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { FormError } from "@/ui/plan/form-feedback";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DateField } from "@/ui/system/date-field";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import {
  SegmentedButtons,
  type SegmentedOptions,
} from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import {
  type AddData,
  addContext,
  addTitle,
  leaveBy,
  likelyByMode,
  lineChips,
  parseSide,
  planContextOf,
  plannedByLine,
  prefillFor,
  savedMessage,
  savingsLineFor,
  sideOptions,
  sideValue,
} from "./add-view";
import {
  amountLabel,
  displayAmount,
  type Key,
  MAX_HELPER,
  pressKey,
  rawFromCents,
  typeAmount,
} from "./amount";
import {
  type AddDraft,
  type AddErrors,
  type AddField,
  type AddParams,
  type AddType,
  countsForChoices,
  countsForOf,
  countsForShown,
  draftChanged,
  draftFromTransaction,
  editLimits,
  fromSide,
  lineFits,
  modeOf,
  nameShown,
  newDraft,
  pickAccount,
  potChoices,
  potLine,
  potLocked,
  selectLine,
  setAmountText,
  setCountsFor,
  setDate,
  setDescription,
  setEmoji,
  setFrom,
  setName,
  setPaidFromPot,
  setRefund,
  setTags,
  setTo,
  setType,
  toSide,
  usableAccounts,
  validateDraft,
} from "./draft";
import { EmojiPicker } from "./emoji-picker";
import { Keypad } from "./keypad";
import { LineChips, LinePickerDialog } from "./line-picker";
import { PotOption } from "./pot-option";
import { TagsField } from "./tags-field";

const TYPE_OPTIONS = {
  expense: { value: "expense", label: "Dépense" },
  income: { value: "income", label: "Revenu" },
  transfer: { value: "transfer", label: "Virement" },
} as const;

/** 09-content § Offline and sync (web): the reason _Enregistrer_ is disabled. */
const OFFLINE_NOTE =
  "Pas de connexion. Les modifications ne sont pas enregistrées.";

/**
 * A save the server doesn't answer gives up after 15 s: the form becomes
 * editable again with _Le serveur ne répond pas…_ (patterns § Saving states;
 * the aborted fetch is the client's `network` error). A retry sends the
 * same id: the PUT is an idempotent upsert.
 */
const SAVE_TIMEOUT_MS = 15_000;
const saveApi = createApiClient({
  baseUrl: "",
  fetch: trackedFetch((url, init) =>
    fetch(url, { ...init, signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) }),
  ),
});

/** The fields in the form's order, for focus after an invalid save. */
const FIELD_ORDER: readonly AddField[] = [
  "amount",
  "name",
  "date",
  "to",
  "description",
  "tags",
];

/** The keypad shows at compact width and with a coarse pointer (patterns § Web differences). */
const KEYPAD_QUERY = "(max-width: 599.98px), (pointer: coarse)";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Compact windows (< 600px): Add is a full page there (add.md § Web layout). */
const COMPACT_QUERY = "(max-width: 599.98px)";

/** The cap's helper shows once per session (pocket-components § Keypad). */
let maxHelperShown = false;

export type AddScreenProps = {
  data: AddData;
  params: AddParams;
  /** `dialog`: over the current page (soft navigation); `page`: direct load. */
  container: "dialog" | "page";
};

/**
 * Add (add.md): new expense, income, refund or transfer, and edit mode
 * (`?edit=<id>`). Medium and up: a 560px dialog over the page, the amount a
 * real input focused on open; compact: a full-screen dialog with the
 * keypad. Saving closes Add; a new operation shows its snackbar with
 * _Annuler_ (which deletes it), an edit shows nothing (R3).
 */
export function AddScreen(props: AddScreenProps) {
  // Add once it has left stays mounted, hidden in its route's <Activity>
  // (cacheComponents). Shown again (browser Forward), it starts afresh:
  // never the old draft, its id, or a second leave.
  const [fresh, setFresh] = useState(0);
  return (
    <AddForm key={fresh} {...props} onStale={() => setFresh((n) => n + 1)} />
  );
}

function AddForm({
  data,
  params,
  container,
  onStale,
}: AddScreenProps & { onStale: () => void }) {
  const router = useRouter();
  const snackbar = useSnackbar();
  const online = useOnline();
  const keypad = useMedia(KEYPAD_QUERY);
  const compact = useMedia(COMPACT_QUERY);
  const uid = useId();
  const fieldId = (field: AddField) => `${uid}-${field}`;
  const amountRef = useRef<HTMLInputElement>(null);

  const edit: Transaction | null = data.edit ?? null;
  const limits = edit ? editLimits(edit) : null;
  const ctx = useMemo(() => addContext(data), [data]);
  // Computed once when Add opens and frozen while it's open (patterns § Likely lines).
  const [frozen] = useState(() => ({
    likely: likelyByMode(data),
    planned: plannedByLine(data),
    dueDates: dueDatesOf(data),
  }));
  const [start] = useState<AddDraft>(() =>
    edit ? draftFromTransaction(edit, ctx) : newDraft(ctx, params),
  );
  const [draft, setDraft] = useState<AddDraft>(start);
  const [id] = useState<Id>(() => edit?.id ?? newId());
  // The pot payment's pending transfer, named once per form: a retry after a
  // lost answer names the same row (an edit keeps its stored one).
  const [pendingTransferId] = useState<Id>(newId);
  const [errors, setErrors] = useState<AddErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [helper, setHelper] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [moreOptions, setMoreOptions] = useState(false);
  // A pot set when Add opens (`?pot=`, an edit) shows among the set extras,
  // after the date; otherwise the option waits in _Plus d’options_.
  const [potInline] = useState(() => start.paidFromPotId !== null);
  // A day typed past today stays in the date field, refused: no saving then.
  const [dateRefused, setDateRefused] = useState(false);
  const [customDate, setCustomDate] = useState(
    () => start.date !== data.today && start.date !== addDays(data.today, -1),
  );
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [closing, setClosing] = useState<null | (() => void)>(null);

  const amountOnly = limits?.fields === "amountAndLine";
  const dirty = draftChanged(start, draft) && closing === null;
  useLeaveGuard(dirty);
  // Escape, or Android's back gesture (CloseWatcher), fires `cancel` on
  // Add's dialog: with changes it asks first (patterns § Leaving unsaved
  // changes). A prop on the <dialog> rather than useDialogGuard: on a compact
  // direct load the dialog only mounts after hydration (useMedia's server
  // snapshot is not compact), after a mount-time effect has looked for it.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    // React bubbles `cancel` up the component tree: Escape on a dialog
    // inside Add (the discard dialog, the line picker) is theirs.
    if (event.target !== event.currentTarget) return;
    // Read-only while saving (patterns § Saving states): Escape waits too,
    // or the snackbar and its _Annuler_ would be lost.
    if (saving) {
      event.preventDefault();
      return;
    }
    if (!dirty) return;
    event.preventDefault();
    setConfirmLeave(true);
  };

  const mode = modeOf(draft);
  const selectedLine = data.lines.find((l) => l.id === draft.lineId) ?? null;
  const transferLine =
    draft.type === "transfer" && draft.toPotId
      ? savingsLineFor(data, draft.toPotId)
      : null;
  const chips =
    mode === "transfer"
      ? transferLine
        ? lineChips({
            likely: [transferLine],
            selected: null,
            offerUnplanned: false,
            planned: frozen.planned,
          })
        : []
      : lineChips({
          likely: frozen.likely[mode],
          selected: selectedLine,
          offerUnplanned: Boolean(edit?.lineId),
          planned: frozen.planned,
        });
  const prefill = prefillFor(draft, chips, frozen.planned);
  const title = addTitle(draft, edit !== null);

  // Leaving: after the guard has seen `dirty` go false (effects run in order),
  // once: effects run again when <Activity> shows Add again.
  const left = useRef(false);
  useEffect(() => {
    if (!closing || left.current) return;
    left.current = true;
    closing();
  }, [closing]);
  const stale = useRef(onStale);
  stale.current = onStale;
  // Runs on mount and each time <Activity> shows Add again.
  useLayoutEffect(() => {
    if (left.current) stale.current();
  }, []);

  const leave = (after?: () => void) => {
    setClosing(() => () => {
      goBack(router, container, edit);
      after?.();
    });
  };

  const update = (next: AddDraft) => {
    if (saving) return;
    setDraft(next);
    if (submitted) {
      const result = validateDraft(next, ctx, {
        prefill: prefillFor(next, chips, frozen.planned),
        original: edit ?? undefined,
        pendingTransferId,
      });
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const onAmountText = (text: string) => {
    const step = typeAmount(text);
    if ("raw" in step) {
      update(setAmountText(draft, step.raw));
      return;
    }
    refused(step.reject);
  };

  const onKey = (key: Key) => {
    const step = pressKey(draft.amountText, key);
    if ("raw" in step) update(setAmountText(draft, step.raw));
    else refused(step.reject);
  };

  const refused = (why: "max" | "format") => {
    if (why !== "max" || maxHelperShown) return;
    maxHelperShown = true;
    setHelper(MAX_HELPER);
    setTimeout(() => setHelper(null), 3000);
  };

  const save = async () => {
    if (saving) return;
    setFormError(null);
    setSubmitted(true);
    if (dateRefused) {
      document.getElementById(fieldId("date"))?.focus();
      return;
    }
    const result = validateDraft(draft, ctx, {
      prefill,
      original: edit ?? undefined,
      pendingTransferId,
    });
    if (!result.ok) {
      setErrors(result.errors);
      const first = FIELD_ORDER.find((f) => result.errors[f]);
      if (first) {
        requestAnimationFrame(() =>
          document.getElementById(fieldId(first))?.focus(),
        );
      }
      return;
    }
    setErrors({});
    // An edit with no changes just closes (patterns § The save button).
    if (edit && !draftChanged(start, draft)) {
      leave();
      return;
    }
    setSaving(true);
    try {
      await saveApi.transactionsUpsert({ params: { id }, body: result.body });
      if (edit) {
        leave();
      } else {
        const message = savedMessage(draft);
        leave(() =>
          snackbar.show(message, {
            label: "Annuler",
            onAction: () => {
              void api
                .transactionsDelete({ params: { id } })
                .then(() => router.refresh())
                .catch(() => router.refresh());
            },
          }),
        );
      }
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const askToLeave = () => {
    if (saving) return;
    if (dirty) setConfirmLeave(true);
    else leave();
  };

  const typeOptions = (limits?.types ?? ["expense", "income", "transfer"]).map(
    (t) => TYPE_OPTIONS[t],
  );
  const accounts = usableAccounts(data);
  const accountOptions = withCurrent(
    accounts.map((a) => ({ value: a.id, label: a.name })),
    draft.accountId,
    data,
  );
  const sides = sideOptions(accounts, data.pots);
  // The select shows exactly the month that will be saved.
  const countsForSelect = (
    <Select
      label="Compte pour"
      options={countsForChoices(draft, ctx).map((m) => ({
        value: m,
        label: monthLabel(m),
      }))}
      value={countsForOf(draft, ctx)}
      readOnly={saving}
      onChange={(event) =>
        update(setCountsFor(draft, event.target.value as MonthKey))
      }
    />
  );
  const pots = potChoices(ctx, edit ?? undefined);
  const potSelect =
    draft.type === "expense" && !draft.refund && pots.length > 0 ? (
      <PotOption
        choices={pots}
        value={draft.paidFromPotId}
        locked={potLocked(ctx, edit ?? undefined)}
        readOnly={saving}
        onChange={(potId) => update(setPaidFromPot(draft, potId))}
      />
    ) : null;
  const pencilLine = potLine(draft, ctx, {
    original: edit ?? undefined,
    prefill,
  });
  const anyLine = data.lines.some(
    (l) => l.archivedAt === null && lineFits(l, mode),
  );

  const amountError = errors.amount;
  const amountBlock = (
    <div className="flex flex-col items-center gap-2 py-4">
      <label htmlFor={fieldId("amount")} className="sr-only">
        {amountLabel(draft.amountText, prefill)}
      </label>
      <span className="flex items-baseline justify-center gap-2">
        <input
          ref={amountRef}
          id={fieldId("amount")}
          type="text"
          inputMode={keypad ? "none" : "decimal"}
          autoComplete="off"
          // biome-ignore lint/a11y/noAutofocus: Add opens on the amount (add.md § Accessibility)
          autoFocus
          // A modal dialog focuses its first control on open: AddDialog
          // moves focus back here.
          data-autofocus
          readOnly={saving}
          value={displayAmount(draft.amountText)}
          placeholder={
            prefill !== null ? displayAmount(rawFromCents(prefill)) : "0"
          }
          aria-invalid={amountError ? true : undefined}
          aria-describedby={
            amountError ? `${fieldId("amount")}-error` : undefined
          }
          onChange={(event) => onAmountText(event.target.value)}
          size={Math.max(
            1,
            displayAmount(
              draft.amountText ||
                (prefill !== null ? rawFromCents(prefill) : "0"),
            ).length,
          )}
          className={cx(
            "min-w-[1ch] max-w-full bg-transparent text-end text-amount-entry text-on-surface caret-primary outline-none [field-sizing:content]",
            "[font-variation-settings:var(--text-amount-entry--font-variation-settings)] tabular",
            "placeholder:text-pencil placeholder:[font-variation-settings:var(--pencil-amount-entry-font-variation-settings)]",
            "rounded-small focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
          )}
        />
        <span
          aria-hidden
          className="text-amount-entry text-on-surface-variant [font-variation-settings:var(--text-amount-entry--font-variation-settings)]"
        >
          €
        </span>
      </span>
      <p
        id={`${fieldId("amount")}-error`}
        aria-live="assertive"
        className={cx(
          "flex min-h-5 items-center gap-1 text-body-medium",
          amountError ? "text-error" : "text-on-surface-variant",
        )}
      >
        {amountError ? (
          <>
            <Icon name="error" size={18} />
            {amountError}
          </>
        ) : (
          helper
        )}
      </p>
      {/* What the pot will cover, live as the amount changes (patterns §
          Paid from a pot): pencil, or the shortfall as information. */}
      <p
        aria-live="polite"
        className={cx(
          "text-center text-body-medium",
          pencilLine?.tone === "pencil"
            ? "num-pencil text-pencil"
            : "text-on-surface-variant",
        )}
      >
        {pencilLine?.text}
      </p>
    </div>
  );

  const body = (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="flex items-center gap-2 pb-2">
        <h1
          id={`${uid}-title`}
          className="min-w-0 flex-1 text-headline-small text-on-surface"
        >
          {title}
        </h1>
        <IconButton icon="close" label="Fermer" onClick={askToLeave} />
      </div>

      <div
        className={cx(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-4",
          keypad ? "-mx-4 px-4" : "-mx-6 px-6",
        )}
      >
        {typeOptions.length > 1 && !amountOnly ? (
          <SegmentedButtons
            label="Type"
            options={typeOptions as unknown as SegmentedOptions<AddType>}
            value={draft.type}
            onChange={(type) => update(setType(draft, type, ctx))}
            className="self-start"
          />
        ) : null}

        <FormError message={formError} onRetry={() => void save()} />

        {amountBlock}

        {draft.type === "transfer" && !amountOnly ? (
          <div className="flex flex-col gap-2">
            <Select
              label="De"
              options={sides}
              value={sideValue(fromSide(draft))}
              readOnly={saving}
              onChange={(event) => {
                const side = parseSide(event.target.value);
                if (side) update(setFrom(draft, side, ctx));
              }}
            />
            <Select
              id={fieldId("to")}
              label="Vers"
              options={[{ value: "", label: "", disabled: true }, ...sides]}
              value={sideValue(toSide(draft))}
              errorText={errors.to}
              readOnly={saving}
              onChange={(event) => {
                const side = parseSide(event.target.value);
                if (side)
                  update(
                    setTo(
                      draft,
                      side,
                      ctx,
                      (potId) => savingsLineFor(data, potId)?.line.id ?? null,
                    ),
                  );
              }}
            />
          </div>
        ) : null}

        {draft.type !== "transfer" || chips.length > 0 ? (
          <LineChips
            chips={chips}
            selectedId={draft.lineId}
            groups={data.groups}
            dueDates={frozen.dueDates}
            today={data.today}
            showCaption={draft.type !== "transfer" && draft.lineId === null}
            empty={draft.type !== "transfer" && !anyLine}
            disabled={saving}
            onSelect={(lineId) => update(selectLine(draft, lineId, ctx))}
            onMore={() => setPicker(true)}
          />
        ) : null}

        {amountOnly ? null : (
          <div className="flex flex-col gap-2">
            {nameShown(draft) ? (
              // An expense with no line: its emoji and its name, both
              // optional (add.md § Web layout, the row _Nom (facultatif)_).
              <div className="flex items-start gap-3">
                {/* Centred on the field's box: a blank line the label's
                    height above it, at any text size. */}
                <span className="flex flex-col">
                  <span
                    aria-hidden
                    className="invisible mb-2 text-label-large font-medium"
                  >
                    Nom
                  </span>
                  <span className="flex min-h-text-field items-center">
                    <EmojiPicker
                      value={draft.emoji}
                      disabled={saving}
                      onChange={(emoji) => update(setEmoji(draft, emoji))}
                    />
                  </span>
                </span>
                <TextField
                  id={fieldId("name")}
                  label="Nom (facultatif)"
                  hint="Ajouter un nom"
                  value={draft.name}
                  maxLength={EXPENSE_NAME_MAX}
                  autoComplete="off"
                  autoCapitalize="sentences"
                  enterKeyHint="done"
                  readOnly={saving}
                  errorText={errors.name}
                  className="min-w-0 flex-1"
                  onChange={(event) =>
                    update(setName(draft, event.target.value))
                  }
                  onKeyDown={(event) => {
                    // Enter saves here too (add.md § Web keyboard), with or
                    // without the keypad's own save key.
                    if (event.key !== "Enter" || event.nativeEvent.isComposing)
                      return;
                    event.preventDefault();
                    void save();
                  }}
                />
              </div>
            ) : null}
            {draft.type !== "transfer" ? (
              <Select
                label="Compte"
                options={accountOptions}
                value={draft.accountId ?? ""}
                readOnly={saving}
                onChange={(event) =>
                  update(pickAccount(draft, event.target.value as Id))
                }
              />
            ) : null}
            {customDate ? (
              <DateField
                id={fieldId("date")}
                label="Date"
                value={draft.date}
                max={data.today}
                readOnly={saving}
                errorText={errors.date}
                onChange={(date) => update(setDate(draft, date, ctx))}
                onInvalidChange={(error) => setDateRefused(error !== null)}
              />
            ) : (
              <Select
                id={fieldId("date")}
                label="Date"
                options={[
                  { value: data.today, label: "Aujourd’hui" },
                  { value: addDays(data.today, -1), label: "Hier" },
                  { value: "other", label: "Autre date…" },
                ]}
                value={draft.date}
                errorText={errors.date}
                readOnly={saving}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "other") {
                    setCustomDate(true);
                    requestAnimationFrame(() =>
                      document.getElementById(fieldId("date"))?.focus(),
                    );
                  } else update(setDate(draft, value as IsoDate, ctx));
                }}
              />
            )}
            {countsForShown(draft, ctx) ? countsForSelect : null}
            {potInline ? potSelect : null}
            <TextField
              id={fieldId("description")}
              label="Description (facultatif)"
              hint="Ajouter une description"
              value={draft.description}
              autoComplete="off"
              readOnly={saving}
              errorText={errors.description}
              onChange={(event) =>
                update(setDescription(draft, event.target.value))
              }
            />
            <TagsField
              id={fieldId("tags")}
              tags={draft.tags}
              recent={data.tags}
              readOnly={saving}
              errorText={errors.tags}
              onChange={(tags) => update(setTags(draft, tags))}
            />
            <Button
              variant="text"
              icon={moreOptions ? "expand_less" : "expand_more"}
              aria-expanded={moreOptions}
              aria-controls={`${uid}-more`}
              className="-ms-3 self-start"
              onClick={() => setMoreOptions((open) => !open)}
            >
              Plus d’options
            </Button>
            <div
              id={`${uid}-more`}
              className={cx("flex flex-col gap-2", !moreOptions && "hidden")}
            >
              {draft.type === "expense" ? (
                <Switch
                  label="Remboursement"
                  checked={draft.refund}
                  onChange={(on) => update(setRefund(draft, on, ctx))}
                />
              ) : null}
              {potInline ? null : potSelect}
              {countsForShown(draft, ctx) ? null : countsForSelect}
            </div>
          </div>
        )}
      </div>

      {online ? null : (
        <p className="flex items-center gap-2 py-2 text-body-medium text-on-surface">
          <Icon name="cloud_off" className="text-on-surface-variant" />
          {OFFLINE_NOTE}
        </p>
      )}

      {keypad ? null : (
        <div className="flex flex-wrap justify-end gap-2 pt-4">
          <Button variant="text" onClick={askToLeave}>
            Annuler
          </Button>
          <Button type="submit" writes loading={saving}>
            Enregistrer
          </Button>
        </div>
      )}
    </form>
  );

  const content = (
    <>
      <div
        className={cx(
          "flex min-h-0 flex-1 flex-col",
          keypad ? "px-4 pt-4" : "p-6",
        )}
      >
        {body}
      </div>
      {keypad ? (
        <Keypad
          onKey={onKey}
          onSave={() => void save()}
          saveLabel={edit ? "Enregistrer les modifications" : "Enregistrer"}
          saveDisabled={!online}
          saving={saving}
        />
      ) : null}
      <LinePickerDialog
        open={picker}
        data={data}
        mode={mode}
        planned={frozen.planned}
        onClose={() => setPicker(false)}
        onPick={(lineId) => {
          setPicker(false);
          update(selectLine(draft, lineId, ctx));
        }}
      />
      <DiscardDialog
        open={confirmLeave}
        onContinue={() => setConfirmLeave(false)}
        onDiscard={() => {
          setConfirmLeave(false);
          leave();
        }}
      />
    </>
  );

  // A direct load is a page from medium up; on compact windows it is the
  // same full-screen modal as from inside the app, over the navigation bar.
  if (container === "page" && !compact) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-var(--spacing-navigation-bar))] w-full max-w-dialog-max-width flex-col medium:min-h-0 medium:pt-10">
        {content}
      </div>
    );
  }
  return (
    <AddDialog
      titleId={`${uid}-title`}
      onCancel={onCancel}
      // Escape with nothing to lose closes the dialog itself; Add then
      // leaves, unless it is already leaving (a save, _Abandonner_).
      onClose={() => {
        if (closing === null) leave();
      }}
    >
      {content}
    </AddDialog>
  );
}

/** Add's container over the page: a native modal dialog, full screen below 600px. */
function AddDialog({
  titleId,
  onCancel,
  onClose,
  children,
}: {
  titleId: string;
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Set while a `close` event Add caused itself is on its way.
  const ownClose = useRef(false);
  // Leaving keeps Add's route in an <Activity> (cacheComponents): hidden, not
  // unmounted. A modal <dialog> left open there would keep the page it went
  // to inert, so it closes as Activity hides it (Next's guide § Preserving
  // UI state, Dialog). That `close` is not the person leaving: ignored.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => {
      if (!dialog?.open) return;
      ownClose.current = true;
      dialog.close();
    };
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // The amount field, not the close button (add.md § Web layout).
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={onCancel}
      onClose={(event) => {
        // `close` arrives a task later: the dialog may be open again by then
        // (Strict Mode's second mount, Activity showing Add again).
        if (ownClose.current) {
          ownClose.current = false;
          return;
        }
        if (!event.currentTarget.open) onClose();
      }}
      className={cx(
        "pocket-dialog m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface p-0 text-on-surface",
        "medium:m-auto medium:h-auto medium:max-h-[calc(100dvh-3rem)] medium:w-[calc(100%-3rem)] medium:max-w-dialog-max-width medium:rounded-extra-large medium:bg-object medium:shadow-level3",
      )}
    >
      <div className="flex h-full flex-col medium:h-auto medium:max-h-[calc(100dvh-3rem)]">
        {children}
      </div>
    </dialog>
  );
}

/** Closes Add: back to the page underneath (dialog), or away from the page. */
function goBack(
  router: ReturnType<typeof useRouter>,
  container: "dialog" | "page",
  edit: Transaction | null,
) {
  const how = leaveBy({
    container,
    referrer: document.referrer,
    origin: window.location.origin,
    canGoBack: canGoBack(),
  });
  if (how === "back") {
    // The page underneath shows the change once it's back.
    const onPop = () => {
      window.removeEventListener("popstate", onPop);
      setTimeout(() => router.refresh(), 0);
    };
    window.addEventListener("popstate", onPop);
    router.back();
    return;
  }
  router.replace(edit ? `/activity?tx=${edit.id}` : "/plan");
}

/** Whether this tab has an entry to go back to (a new tab has none). */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

function monthLabel(m: MonthKey): string {
  return capitalize(monthName(parseMonthKey(m)[1], "long"));
}

/** An archived account the operation is on stays selectable in an edit. */
function withCurrent(
  options: { value: string; label: string }[],
  accountId: Id | null,
  data: AddData,
) {
  if (!accountId || options.some((o) => o.value === accountId)) return options;
  const account = data.accounts.find((a) => a.id === accountId);
  return account
    ? [...options, { value: account.id, label: account.name }]
    : options;
}

/** Each line's due date this month (the chips' spoken state). */
function dueDatesOf(data: AddData): Map<Id, IsoDate | null> {
  const month = budgetMonthOf(data.today, data.rules);
  return new Map(
    planFor(month, planContextOf(data)).map((p) => [p.line.id, p.dueDate]),
  );
}
