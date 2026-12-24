"use client";

import {
  addClosedNote,
  addDays,
  addedToPlanMessage,
  budgetMonthOf,
  type Cents,
  COMPTES_COPY,
  capitalize,
  countsForMonths,
  formatMoney,
  formatMonth,
  type Id,
  type IsoDate,
  type LikelyLine,
  type MonthKey,
  NBSP,
  newId,
  newLineStart,
  planAheadStart,
  recentEmojis,
  spendFromPot,
  type Transaction,
  type TransactionUpsert,
  UNDATED_COPY,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { apiErrorMessage } from "@/lib/api";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { ObjectSheet } from "@/ui/objects/sheet";
import { useRun } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { useOwnApi } from "@/ui/pocket/own-change";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { Chip } from "@/ui/system/chip";
import { cx } from "@/ui/system/cx";
import { DateField, stepDate } from "@/ui/system/date-field";
import { useModalDialog, useShortDialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { Chevron, DisclosurePanel } from "@/ui/system/disclosure";
import { FormError } from "@/ui/system/form-feedback";
import { ICON_END } from "@/ui/system/header-end";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Reveal } from "@/ui/system/reveal";
import {
  SegmentedButtons,
  type SegmentedOptions,
} from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { sharedAxis } from "@/ui/system/shared-axis";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { useKept } from "@/ui/system/use-kept";
import { useSheet } from "@/ui/system/use-sheet";
import { leaveCopy } from "../system/leave-copy";
import { SumTotal, useSumTotal } from "../system/money-field-total";
import { useValueFade } from "../system/use-value-motion";
import {
  type AddData,
  addContext,
  addTitle,
  leaveBy,
  leftAfterSave,
  likelyByMode,
  parseSide,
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
  preventJoinedAmounts,
  rawCents,
  rawFromCents,
  readAddAmount,
  refusalMessage,
  settledAmount,
  type TypingStep,
  typeAmount,
  typeInField,
  wasLeft,
} from "./amount";
import { AmountLayer, amountEdit, figureClass } from "./amount-motion";
import { ChoiceButton } from "./choice-row";
import {
  type AddDraft,
  type AddErrors,
  type AddField,
  type AddParams,
  type AddType,
  applyWhat,
  beforeNote,
  countsForChoices,
  countsForOf,
  countsForShown,
  draftChanged,
  draftFromTransaction,
  editLimits,
  fromSide,
  lineFits,
  modeOf,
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
  setPaidFromPot,
  setRefund,
  setTags,
  setTo,
  setType,
  toSide,
  turnSides,
  usableAccounts,
  validateDraft,
  type WhatPick,
} from "./draft";
import { type EntrySheet, entryChips, sheetOfField } from "./entry-options";
import { Keypad } from "./keypad";
import { leaveDialog } from "./leave-dialog";
import { LinePickerDialog } from "./line-picker";
import { PotOption } from "./pot-option";
import { TagsField } from "./tags-field";
import { useNewLine } from "./use-new-line";
import { oneAtATime, WhatList } from "./what-list";
import {
  editRowFor,
  emojiKeyOf,
  fitFirst,
  keyOf,
  linesForNewNameFor,
  type WhatRow,
  whatRows,
  whatSuggestionsFor,
} from "./what-rows";

// Full screen (under 600px), a long amount steps down to fit beside its
// unit and the no-break space before it, never cut (200 % zoom, 390 and up).
const ADD_FIT =
  "max-medium:text-[length:min(var(--text-amount-entry),calc((100vw-3rem)/((var(--amount-chars)+2.5)*0.62)))]";

const TYPE_OPTIONS = {
  expense: { value: "expense", label: "Dépense" },
  income: { value: "income", label: "Revenu" },
  transfer: { value: "transfer", label: "Virement" },
} as const;

/**
 * 09-content § Snackbars, _Saved offline_ (web, after local-first): the save
 * is in this browser's store and goes to the relay when the network is back.
 */
export const SAVED_OFFLINE =
  "Enregistrée dans ce navigateur. Envoi dès que possible.";

/** The fields in the form's order, for focus after an invalid save. */
const FIELD_ORDER: readonly AddField[] = [
  "amount",
  "date",
  "to",
  "description",
  "tags",
];

/**
 * The keypad shows at compact width and with a coarse pointer (patterns §
 * Web differences); Add is then in two steps, the amount then _C’était
 * quoi ?_, like the phone (quick add § Web).
 */
// React dispatches `close` and `cancel` up the component tree, portals
// included: a phone's option sheet keeps its own from Add's dialog.
const stopClose = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
  onCancel: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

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

type Step = "amount" | "what";

/** What the line sheet answers for: a name's row, or the operation alone. */
type LineAsk = { kind: "all" } | { kind: "row"; row: WhatRow };

export type AddScreenProps = {
  data: AddData;
  params: AddParams;
  /** `dialog`: over the current page (soft navigation); `page`: direct load. */
  container: "dialog" | "page";
};

/**
 * Add (add.md): new expense, income, refund or transfer, and edit mode
 * (`#edit=<id>`). Medium and up with a fine pointer: one 560px dialog, the
 * amount a real input focused on open, then _C’était quoi ?_ under it.
 * With the keypad (compact, or a coarse pointer): two steps, the amount
 * then _C’était quoi ?_. A row of _C’était quoi ?_ saves (new operations)
 * or selects (edit mode, or a line or pot known on opening). Saving closes
 * Add; a new operation shows its snackbar with _Annuler_ (which deletes
 * it), saying where it went; an edit shows nothing (R3).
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
  const local = useOwnApi();
  const run = useRun();
  const snackbar = useSnackbar();
  const online = useOnline();
  const keypad = useMedia(KEYPAD_QUERY);
  const compact = useMedia(COMPACT_QUERY);
  const uid = useId();
  const fieldId = (field: AddField) => `${uid}-${field}`;
  const amountRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The keypad's two steps, one leaving as the other comes in.
  const amountPane = useRef<HTMLDivElement>(null);
  const whatPane = useRef<HTMLDivElement>(null);

  const edit: Transaction | null = data.edit ?? null;
  const ctx = useMemo(() => addContext(data), [data]);
  const limits = edit ? editLimits(edit, ctx) : null;
  // The emoji picker's _Récents_ (add.md § The sheet Émoji).
  const recent = useMemo(
    () => recentEmojis(data.transactions),
    [data.transactions],
  );
  // Computed once when Add opens and frozen while it's open (patterns § Likely lines).
  const [frozen] = useState(() => ({
    likely: likelyByMode(data),
    planned: plannedByLine(data),
  }));
  const [start] = useState<AddDraft>(() =>
    edit ? draftFromTransaction(edit, ctx) : newDraft(ctx, params, data.refund),
  );
  const [draft, setDraft] = useState<AddDraft>(start);
  const [id] = useState<Id>(() => edit?.id ?? newId());
  // The pot payment's pending transfer, named once per form: a retry after a
  // lost answer names the same row (an edit keeps its stored one).
  const [pendingTransferId] = useState<Id>(newId);
  const [errors, setErrors] = useState<AddErrors>({});
  // Why the amount on screen can't be saved, until its next key. `text`:
  // what was typed, whole, where the amount itself is refused; a paste
  // refused leaves the amount that was there.
  const [rejected, setRejected] = useState<{
    message: string;
    text: string | null;
  } | null>(null);
  const rejectedAmount = rejected?.message ?? null;
  // The amount's comma was typed as a dot (`Typing`).
  const dotTyped = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [helper, setHelper] = useState<string | null>(null);
  const [moreOptions, setMoreOptions] = useState(false);
  // The sheet a phone's option chip opened (WT3).
  const [sheet, setSheet] = useState<EntrySheet | null>(null);
  const [focusTags, setFocusTags] = useState(false);
  // The invalid field a sheet opened by a refused save focuses.
  const sheetFocus = useRef<AddField | null>(null);
  useEffect(() => {
    const field = sheetFocus.current;
    if (sheet === null || field === null) return;
    sheetFocus.current = null;
    requestAnimationFrame(() =>
      document.getElementById(`${uid}-${field}`)?.focus(),
    );
  }, [sheet, uid]);
  // The date row's own input (from medium): a refused day stays in it with
  // its error, as DateField keeps it (`stepDate`).
  const [dateDraft, setDateDraft] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  // A pot set when Add opens (`#pot=`, an edit) shows among the set extras,
  // after the date; otherwise the option waits in _Plus d’options_.
  const [potInline] = useState(() => start.paidFromPotId !== null);
  // A day typed past today stays in the date field, refused: no saving then.
  const [dateRefused, setDateRefused] = useState(false);
  const [customDate, setCustomDate] = useState(
    () => start.date !== data.today && start.date !== addDays(data.today, -1),
  );
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [closing, setClosing] = useState<
    null | ((elsewhere?: boolean) => void)
  >(null);

  // ---- C’était quoi ? (quick add § Screen 2) ----
  /** A line or a pot known on opening: the tall key saves from screen 1. */
  const refunding = edit === null && Boolean(data.refund);
  const known =
    edit === null &&
    (refunding || start.lineId !== null || start.paidFromPotId !== null);
  /** Rows select rather than save: an edit, or a known line or pot. */
  const selecting = edit !== null || known;
  const twoStep = keypad;
  // An edit and a refund open on what they already know, the amount above it.
  const onWhatFirst = edit !== null || refunding;
  const [step, setStep] = useState<Step>(onWhatFirst ? "what" : "amount");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // Emojis chosen before saving, by row key.
  const [emojis, setEmojis] = useState<ReadonlyMap<string, string | null>>(
    () => new Map(),
  );
  // Selecting: the draft's own choice first, then lines picked in the sheet.
  const [firstPicks, setFirstPicks] = useState<WhatPick[]>(() =>
    selecting ? [editRowFor(start)] : [],
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(() =>
    selecting ? keyOf(editRowFor(start)) : null,
  );
  /** The line sheet: _Toutes les lignes_, or _Ligne…_ for a name. */
  const picker = useSheet<LineAsk>();

  const amountOnly = limits?.fields === "amountAndLine";
  const dirty =
    closing === null &&
    (edit
      ? draftChanged(start, draft)
      : // A new operation asks only once something was typed (quick add §
        // Screen 1): an amount, a note, tags. A refund's comes with it.
        draft.amountText !== start.amountText ||
        draft.description.trim() !== "" ||
        draft.tags.length > 0);
  useLeaveGuard(dirty);

  const [ink, setInk] = useState<ReturnType<typeof amountEdit>>(null);
  const goTo = (next: Step) => {
    setInk(null);
    setStep(next);
  };
  // The new step slides in from the side it lies on; not on opening, which is
  // the dialog's.
  const drawn = useRef(step);
  useLayoutEffect(() => {
    if (drawn.current === step) return;
    drawn.current = step;
    const pane = step === "what" ? whatPane.current : amountPane.current;
    if (pane) return sharedAxis(pane, step === "what" ? 1 : -1, false);
  }, [step]);
  // Focus follows the step (not on opening: the dialog focuses its own):
  // the amount on screen 1, the back button on screen 2 (its search is not
  // focused on arrival, quick add § Screen 2).
  const stepped = useRef(false);
  useEffect(() => {
    if (!stepped.current) {
      stepped.current = true;
      return;
    }
    if (!twoStep) return;
    const target =
      step === "amount"
        ? amountRef.current
        : document.getElementById(`${uid}-back`);
    target?.focus();
  }, [step, twoStep, uid]);

  // Escape, or Android's back gesture (CloseWatcher), fires `cancel` on
  // Add's dialog: on screen 2 it goes back to the amount; with changes it
  // asks first (patterns § Leaving unsaved changes). A prop on the <dialog>
  // rather than useDialogGuard: on a compact direct load the dialog only
  // mounts after hydration (useMedia's server snapshot is not compact),
  // after a mount-time effect has looked for it.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    // React bubbles `cancel` up the component tree: Escape on a dialog
    // inside Add (the discard dialog, the line picker) is theirs.
    if (event.target !== event.currentTarget) return;
    // On its way out already: it ends its exit.
    if (closing) {
      event.preventDefault();
      return;
    }
    // Read-only while saving (patterns § Saving states): Escape waits too,
    // or the snackbar and its _Annuler_ would be lost.
    if (saving) {
      event.preventDefault();
      return;
    }
    if (twoStep && step === "what" && !onWhatFirst) {
      event.preventDefault();
      goTo("amount");
      return;
    }
    if (!dirty) return;
    event.preventDefault();
    setConfirmLeave(true);
  };

  const mode = modeOf(draft);
  const likely: readonly LikelyLine[] =
    mode === "transfer" ? [] : frozen.likely[mode];
  const transferLine =
    draft.type === "transfer" && draft.toPotId
      ? savingsLineFor(data, draft.toPotId)
      : null;
  const prefill = prefillFor(draft, likely, frozen.planned);
  const title = addTitle(draft, edit !== null);

  const suggestions = useMemo(
    () => (mode === "transfer" ? [] : whatSuggestionsFor(data, mode, query)),
    [data, mode, query],
  );
  const others = useMemo(
    () => (mode === "transfer" ? [] : linesForNewNameFor(data, mode, query)),
    [data, mode, query],
  );
  // Rows are drawn against the draft as it stands before a pick (the
  // account the options show); a pick that would save on another account
  // says so in its subtitle.
  const rows: WhatRow[] =
    mode === "transfer"
      ? []
      : whatRows({
          data,
          draft,
          mode,
          query,
          suggestions,
          others,
          action: selecting ? "select" : "save",
          first: firstPicks.flatMap((p) => fitFirst(p, mode, data.lines) ?? []),
          current: selecting ? editRowFor(draft) : undefined,
          emojis,
        }).filter(
          // A before-Pocket entry changes its amount and line only.
          (r) =>
            !amountOnly || r.pick.kind === "line" || r.pick.kind === "none",
        );

  // Leaving: after the guard has seen `dirty` go false (effects run in order),
  // once: effects run again when <Activity> shows Add again.
  const left = useRef(false);
  useEffect(() => {
    if (!closing || left.current) return;
    left.current = true;
    // Over a page, Add leaves whole before the page takes its URL back.
    const dialog = container === "dialog" ? dialogRef.current : null;
    if (!dialog) {
      closing();
      return;
    }
    leaveDialog(dialog, closing);
  }, [closing, container]);
  const stale = useRef(onStale);
  stale.current = onStale;
  // Runs on mount and each time <Activity> shows Add again.
  useLayoutEffect(() => {
    if (left.current) stale.current();
  }, []);

  const leave = (after?: () => void) => {
    setClosing(() => (elsewhere = false) => {
      // Gone already (browser Back as it left): one step back, not two.
      if (
        container === "page" ||
        (!elsewhere && window.location.pathname === "/add")
      )
        goBack(router, container, edit);
      after?.();
    });
  };

  const update = (next: AddDraft) => {
    if (saving) return;
    setDraft(next);
    if (submitted) {
      const result = validateDraft(next, ctx, {
        prefill: prefillFor(next, likelyOf(next), frozen.planned),
        original: edit ?? undefined,
        pendingTransferId,
      });
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const likelyOf = (d: AddDraft): readonly LikelyLine[] => {
    const m = modeOf(d);
    return m === "transfer" ? [] : frozen.likely[m];
  };

  const amountAccepted = () => {
    setRejected(null);
    setErrors(({ amount: _, ...rest }) => rest);
  };

  const onAmountText = (step: TypingStep, inputType: string) => {
    if ("raw" in step) {
      dotTyped.current = step.dot;
      amountAccepted();
      setInk(amountEdit(draft.amountText, step.raw, inputType));
      update(setAmountText(draft, step.raw));
      return;
    }
    // One digit too many is refused as on the keypad; any other key stays on
    // screen, or the ones around it would join into another amount.
    const digit = step.reject === "max" && !step.text.includes("+");
    setRejected({
      message: refusalMessage(step.text),
      text: step.whole || digit ? (rejected?.text ?? null) : step.text,
    });
    setInk(null);
    refused(step.reject);
  };

  /** The amount is left, or Enter goes on with it: a sum becomes its total. */
  const settleAmount = (left: boolean) => {
    const total = settledAmount(draft.amountText);
    if (rejected) return;
    if (total !== draft.amountText) {
      setInk(null);
      update(setAmountText(draft, total));
    } else if (left && draft.amountText !== "" && rawCents(total) === null)
      setRejected({ message: refusalMessage(total), text: null });
  };

  const onKey = (key: Key) => {
    if (rejected?.text != null) {
      // Text that is no amount: only _Effacer_ mends it.
      if (key !== "back" && key !== "clear") return;
      const left = key === "clear" ? "" : rejected.text.slice(0, -1);
      const step = typeAmount(left);
      if ("raw" in step) {
        amountAccepted();
        update(setAmountText(draft, step.raw));
      } else setRejected({ message: refusalMessage(left), text: left });
      return;
    }
    const step = pressKey(draft.amountText, key);
    if ("raw" in step) {
      amountAccepted();
      setInk(amountEdit(draft.amountText, step.raw));
      update(setAmountText(draft, step.raw));
    } else refused(step.reject);
  };

  const refused = (why: "max" | "format") => {
    if (why !== "max" || maxHelperShown) return;
    maxHelperShown = true;
    setHelper(MAX_HELPER);
    setTimeout(() => setHelper(null), 3000);
  };

  /** What the snackbar says once `body` is saved (quick add § Screen 2). */
  const messageFor = (next: AddDraft, body: TransactionUpsert): string => {
    const line = data.lines.find((l) => l.id === body.lineId) ?? null;
    const progress = line
      ? data.progress.find((p) => p.lineId === line.id)
      : undefined;
    let fromPot: Cents = 0;
    if (body.paidFromPotId) {
      const choice = potChoices(ctx).find(
        (c) => c.pot.id === body.paidFromPotId,
      );
      if (choice) fromPot = spendFromPot(choice.available, body.amount).fromPot;
    }
    const left = progress ? leftAfterSave(progress, body, fromPot) : null;
    // A line still due before this save is confirmed by it (add.md § States).
    const due =
      edit === null &&
      line !== null &&
      likelyOf(next).some((l) => l.due && l.line.id === line.id);
    return savedMessage(next, { line, left, due, amount: body.amount });
  };

  // Set once a save went through: Add is leaving, nothing saves again.
  const saved = useRef(false);
  const commit = async (next: AddDraft) => {
    if (saved.current) return;
    if (rejectedAmount) {
      amountRef.current?.focus();
      return;
    }
    setFormError(null);
    setSubmitted(true);
    if (dateRefused) {
      document.getElementById(fieldId("date"))?.focus();
      return;
    }
    const result = validateDraft(next, ctx, {
      prefill: prefillFor(next, likelyOf(next), frozen.planned),
      original: edit ?? undefined,
      pendingTransferId,
    });
    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.amount && twoStep) goTo("amount");
      const first = FIELD_ORDER.find((f) => result.errors[f]);
      // On a phone a field in a sheet is only there while it is open: open
      // it, its error shown, the field focused once it is up (WT3).
      const inSheet = first && compact ? sheetOfField(first) : null;
      if (first && inSheet) {
        sheetFocus.current = first;
        setFocusTags(first === "tags");
        setSheet(inSheet);
      } else if (first) {
        requestAnimationFrame(() =>
          document.getElementById(fieldId(first))?.focus(),
        );
      }
      return;
    }
    setErrors({});
    // An edit with no changes just closes (patterns § The save button).
    if (edit && !draftChanged(start, next)) {
      saved.current = true;
      leave();
      return;
    }
    setSaving(true);
    try {
      // Into this browser's store: online or not, the save lands at once
      // and the sync sends it (offline: when the network is back).
      await local.transactionsUpsert({ params: { id }, body: result.body });
      saved.current = true;
      if (edit) {
        leave();
      } else {
        // Offline too the save is here, so its undo is as well (LG-30).
        const message = online ? messageFor(next, result.body) : SAVED_OFFLINE;
        leave(() =>
          snackbar.show(message, {
            label: "Annuler",
            onAction: () => {
              void local
                .transactionsDelete({ params: { id } })
                .catch((error) => snackbar.show(apiErrorMessage(error)));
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
  // One save at a time: a double tap, or a tap while Enter fires, saves once.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const [saveOnce] = useState(() =>
    oneAtATime((next: AddDraft) => commitRef.current(next)),
  );
  const save = () => void saveOnce(draft);

  /**
   * A row (or the line sheet) answered _C’était quoi ?_: save, or select.
   * `moved`: a known name put on another line, so its row shows that one.
   */
  const choose = (pick: WhatPick, key: string, moved = false) => {
    if (saving) return;
    const next = applyWhat(draft, pick, ctx);
    if (selecting) {
      update(next);
      setSelectedKey(key);
      // A pick the list doesn't show as such (a line from the sheet, a new
      // name with its line) joins the rows at the top, selected.
      if (pick.kind === "create" || moved) {
        setFirstPicks((picks) => [
          ...picks.filter((p) => keyOf(p) !== keyOf(pick)),
          pick,
        ]);
      } else if (!rows.some((r) => r.key === key)) {
        setFirstPicks((picks) => [...picks, pick]);
      }
      return;
    }
    setDraft(next);
    void saveOnce(next);
  };

  const onEmoji = (row: WhatRow, emoji: string | null) => {
    setEmojis((map) => new Map(map).set(emojiKeyOf(row.key, query), emoji));
    if (selecting && row.key === selectedKey) update(setEmoji(draft, emoji));
  };

  /** _Suivant_ (or _Enregistrer_ with the line known): on to screen 2, or save. */
  const onNext = () => {
    if (rejectedAmount) return;
    if (known && !onWhatFirst) {
      save();
      return;
    }
    const amount = readAddAmount(
      draft.amountText === "" && prefill !== null
        ? rawFromCents(prefill)
        : draft.amountText,
    );
    if ("error" in amount) {
      setErrors((e) => ({ ...e, amount: amount.error }));
      return;
    }
    setErrors(({ amount: _, ...rest }) => rest);
    settleAmount(false);
    if (twoStep) goTo("what");
    else searchRef.current?.focus();
  };

  const askToLeave = () => {
    if (saving) return;
    if (dirty) setConfirmLeave(true);
    else leave();
  };

  // As a page Add has no dialog to hear Escape (WB-45): it leaves as _Fermer_
  // does, unless something over it, or a field, has taken the key.
  const onEscape = useRef(askToLeave);
  onEscape.current = askToLeave;
  const asPage = container === "page" && !compact;
  useEffect(() => {
    if (!asPage) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing)
        return;
      if (document.querySelector("dialog[open], [popover]:popover-open"))
        return;
      event.preventDefault();
      onEscape.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asPage]);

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
  const closedMonths = data.closes
    .filter((c) => c.reopenedAt === null)
    .map((c) => c.month);
  // The select shows exactly the month that will be saved.
  const countsForSelect = (
    <Select
      label="Compte pour"
      options={countsForMonths(
        countsForChoices(draft, ctx),
        edit ? closedMonths : [],
        monthLabel,
      )}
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
  const startNote = beforeNote(draft, edit, ctx, data.transactions);
  // A row from before the start gets no repay: nothing to take back.
  const pencilLine = startNote
    ? null
    : potLine(draft, ctx, { original: edit ?? undefined, prefill });
  const anyLine = data.lines.some(
    (l) => l.archivedAt === null && lineFits(l, mode),
  );
  const saveLabel = edit ? "Enregistrer les modifications" : "Enregistrer";

  const amountError = rejectedAmount ?? errors.amount;
  const amountShown = rejected?.text ?? displayAmount(draft.amountText);
  const sum = useSumTotal(amountShown);
  const sumTotal = amountError || helper ? null : sum;
  const messageRef = useValueFade<HTMLParagraphElement>(
    amountError ?? helper ?? (sumTotal === null ? undefined : "sum"),
  );
  const amountChars = Math.max(
    1,
    (
      amountShown ||
      displayAmount(prefill !== null ? rawFromCents(prefill) : "0")
    ).length,
  );
  const amountBlock = (
    <div className="flex flex-col items-center gap-2 py-4">
      <label htmlFor={fieldId("amount")} className="sr-only">
        {amountLabel(draft.amountText, prefill)}
      </label>
      {/* Under 390px a long amount steps down to fit, never cut. */}
      <span
        className="relative flex max-compact-small:max-w-full items-baseline justify-center"
        style={{ "--amount-chars": amountChars } as CSSProperties}
      >
        <input
          ref={amountRef}
          id={fieldId("amount")}
          type="text"
          inputMode={keypad ? "none" : "decimal"}
          autoComplete="off"
          enterKeyHint={known || edit || mode === "transfer" ? "done" : "next"}
          // biome-ignore lint/a11y/noAutofocus: Add opens on the amount (add.md § Accessibility)
          autoFocus
          // A modal dialog focuses its first control on open: AddDialog
          // moves focus back here.
          data-autofocus
          readOnly={saving}
          value={amountShown}
          placeholder={
            prefill !== null ? displayAmount(rawFromCents(prefill)) : "0"
          }
          aria-invalid={amountError ? true : undefined}
          aria-describedby={
            amountError ? `${fieldId("amount")}-error` : undefined
          }
          {...preventJoinedAmounts(() =>
            setRejected({
              message: "Indique un montant",
              text: rejected?.text ?? null,
            }),
          )}
          onInput={(event) => {
            // The amount still there, put back over itself after a paste
            // refused: no change to React, and it counts again.
            if (
              rejected?.text === null &&
              event.currentTarget.value === amountShown
            )
              amountAccepted();
          }}
          onChange={(event) => {
            const field = event.currentTarget;
            const input = event.nativeEvent as InputEvent;
            onAmountText(
              typeInField(field, input, {
                raw: rejected?.text ?? draft.amountText,
                dot: dotTyped.current,
              }),
              !input.isComposing && field.selectionStart === field.value.length
                ? (input.inputType ?? "")
                : "",
            );
          }}
          onBlur={(event) => {
            if (!saved.current && closing === null && wasLeft(event.target))
              settleAmount(true);
          }}
          onPointerDown={() => setInk(null)}
          onSelect={(event) => {
            if (
              event.currentTarget.selectionStart !==
              event.currentTarget.selectionEnd
            )
              setInk(null);
          }}
          onKeyDown={(event) => {
            // Enter: on to _C’était quoi ?_; it saves where there is
            // nothing to answer there (a transfer, an edit, a known line).
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (selecting || mode === "transfer") save();
            else onNext();
          }}
          size={amountChars}
          className={cx(
            "min-w-[1ch] max-w-full bg-transparent text-end text-on-surface caret-primary [field-sizing:content] tabular",
            figureClass,
            ADD_FIT,
            ink && !ink.leaving && "[-webkit-text-fill-color:transparent]",
            "placeholder:text-pencil placeholder:[font-variation-settings:var(--pencil-amount-entry-font-variation-settings)]",
            // The caret says where it is: no box (D16.9, FH-06).
            "outline-none",
          )}
        />
        <span
          aria-hidden
          className={cx(figureClass, ADD_FIT, "text-on-surface-variant")}
        >
          {NBSP}€
        </span>
        {ink && (
          <AmountLayer
            key={draft.amountText}
            edit={ink}
            fit={ADD_FIT}
            finish={() =>
              setInk((current) => (current === ink ? null : current))
            }
          />
        )}
      </span>
      <p
        ref={messageRef}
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
          (helper ??
          (sumTotal === null ? null : (
            <SumTotal cents={sumTotal} align="center" />
          )))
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
        <Reveal as="span" show={pencilLine !== null}>
          {pencilLine?.text}
        </Reveal>
      </p>
    </div>
  );

  const typeSwitch =
    typeOptions.length > 1 && !amountOnly ? (
      <SegmentedButtons
        label="Type"
        options={typeOptions as unknown as SegmentedOptions<AddType>}
        value={draft.type}
        onChange={(type) => update(setType(draft, type, ctx))}
        className="self-start"
      />
    ) : null;

  const settlesLine = (potId: Id) =>
    savingsLineFor(data, potId)?.line.id ?? null;
  // What the type changes under the switch: one part closes as the other opens.
  const transferFields = (
    <Reveal
      show={draft.type === "transfer" && !amountOnly}
      className="[--reveal-gap:--spacing(4)]"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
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
                if (side) update(setTo(draft, side, ctx, settlesLine));
              }}
            />
          </div>
          <IconButton
            icon="swap_vert"
            label={COMPTES_COPY.turn}
            className={TOOLTIPS_END}
            disabled={saving || toSide(draft) === null}
            onClick={() => update(turnSides(draft, ctx, settlesLine))}
          />
        </div>
        <Reveal
          show={transferLine !== null}
          className="[--reveal-gap:--spacing(2)]"
        >
          {transferLine ? (
            // The pot's savings line, pre-selected: the transfer settles it
            // (add.md § Virement).
            <Chip
              selected={draft.lineId === transferLine.line.id}
              disabled={saving}
              className="self-start"
              onClick={() =>
                update(
                  selectLine(
                    draft,
                    draft.lineId === transferLine.line.id
                      ? null
                      : transferLine.line.id,
                    ctx,
                  ),
                )
              }
            >
              {transferLine.line.name}
            </Chip>
          ) : null}
        </Reveal>
      </div>
    </Reveal>
  );

  const whatList = (
    <Reveal show={mode !== "transfer"} className="[--reveal-gap:--spacing(4)]">
      <WhatList
        id={`${uid}-what`}
        rows={rows}
        query={query}
        onQuery={(q) => {
          setQuery(q);
          setActive(0);
        }}
        active={active}
        onActive={setActive}
        selectedKey={selecting ? selectedKey : null}
        // A line under _Créer_ answers for it, as its _Ligne…_ does.
        onPick={(row) => choose(row.pick, keyOf(row.pick))}
        onEmoji={onEmoji}
        recentEmojis={recent}
        onLine={(row) => picker.show({ kind: "row", row })}
        onAllLines={() => picker.show({ kind: "all" })}
        showAllLines={anyLine}
        disabled={saving}
        inputRef={searchRef}
      />
    </Reveal>
  );

  // The account and the date as Pocket fields: in a phone's sheets.
  const accountField =
    draft.type !== "transfer" ? (
      <Select
        label="Compte"
        options={accountOptions}
        value={draft.accountId ?? ""}
        readOnly={saving}
        onChange={(event) =>
          update(pickAccount(draft, event.target.value as Id))
        }
      />
    ) : null;
  const closeSheet = () => {
    setSheet(null);
    // A refused day leaves with the sheet's DateField: the kept day stands,
    // as its chip says.
    setDateRefused(false);
  };
  const planAhead = useRef(() => {});
  const currentMonth = budgetMonthOf(data.today, data.rules);
  const canPlan =
    edit === null && draft.type === "expense" && !draft.refund && !known;
  const pickDate = (value: string) => {
    if (value === "ahead") planAhead.current();
    else if (value === "other") {
      setCustomDate(true);
      requestAnimationFrame(() =>
        document.getElementById(fieldId("date"))?.focus(),
      );
    } else update(setDate(draft, value as IsoDate, ctx));
  };
  const dateChoices = [
    { value: data.today, label: "Aujourd’hui" },
    { value: addDays(data.today, -1), label: "Hier" },
    { value: "other", label: "Autre date…" },
    ...(canPlan ? [{ value: "ahead", label: UNDATED_COPY.planAhead }] : []),
  ];
  // The day's own field is open: no list to find it in.
  const aheadButton = (
    <Reveal
      show={canPlan && customDate}
      className="[--reveal-gap:--spacing(2)]"
    >
      <Button
        variant="text"
        flush="start"
        disabled={saving}
        onClick={() => planAhead.current()}
      >
        {UNDATED_COPY.planAhead}
      </Button>
    </Reveal>
  );
  const dateField = customDate ? (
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
      options={dateChoices}
      value={draft.date}
      errorText={errors.date}
      readOnly={saving}
      onChange={(event) => pickDate(event.target.value)}
    />
  );
  // A phone's sheet has the three answers as rows (patterns § Pickers): a
  // press on a day is the answer; _Autre date…_ opens the field under them.
  const dateRows = (
    <>
      <fieldset className="flex flex-col">
        <legend className="sr-only">Date</legend>
        {dateChoices.map((o) => (
          <ChoiceButton
            key={o.value}
            selected={
              o.value === "other"
                ? customDate
                : !customDate && draft.date === o.value
            }
            disabled={saving}
            onClick={() => {
              if (o.value === "other") {
                pickDate("other");
                return;
              }
              if (o.value === "ahead") {
                closeSheet();
                pickDate("ahead");
                return;
              }
              setCustomDate(false);
              pickDate(o.value);
              closeSheet();
            }}
          >
            {o.label}
          </ChoiceButton>
        ))}
      </fieldset>
      <Reveal show={customDate}>{customDate ? dateField : null}</Reveal>
    </>
  );
  // The start note takes precedence over a later close.
  const dateNote =
    startNote ??
    addClosedNote(
      data.closes,
      countsForOf(draft, ctx),
      budgetMonthOf(data.today, ctx.rules),
      draft.type !== "transfer" && !draft.paidFromPotId,
    );
  // Its column's gap is inside it, so it opens and closes with the words.
  const startLine = (
    <div aria-live="polite" className="-mt-2">
      <Reveal show={Boolean(dateNote)}>
        <p className="pt-2 text-body-small text-on-surface-variant">
          {dateNote}
        </p>
      </Reveal>
    </div>
  );
  const rowError = (field: AddField, text: string | null | undefined) => (
    <Reveal show={Boolean(text)} className="[--reveal-gap:--spacing(2)]">
      <p id={`${fieldId(field)}-error`} className="text-body-small text-error">
        {text}
      </p>
    </Reveal>
  );
  const invalid = (field: AddField, text: string | null | undefined) =>
    text
      ? {
          "aria-invalid": true as const,
          "aria-describedby": `${fieldId(field)}-error`,
        }
      : {};
  const refundSwitch = (
    <Reveal
      show={draft.type === "expense"}
      className="[--reveal-gap:--spacing(2)]"
    >
      <Switch
        label="Remboursement"
        checked={draft.refund}
        onChange={(on) => update(setRefund(draft, on, ctx))}
      />
    </Reveal>
  );
  const potReveal = (
    <Reveal show={potSelect !== null} className="[--reveal-gap:--spacing(2)]">
      {potSelect}
    </Reveal>
  );
  const countsForReveal = (show: boolean) => (
    <Reveal show={show} className="[--reveal-gap:--spacing(2)]">
      {countsForSelect}
    </Reveal>
  );

  // From medium (add.md § Web layout): labelled one-line rows, the locks'
  // pick rows, then _Plus d’options_ (WT3).
  const optionRows = (
    <div className="flex flex-col gap-2">
      <PickRows>
        <Reveal show={draft.type !== "transfer"}>
          <PickRow label="Compte">
            <select
              // Its name alone, not the chosen option with it.
              aria-label="Compte"
              value={draft.accountId ?? ""}
              aria-readonly={saving || undefined}
              onChange={(event) => {
                if (!saving)
                  update(pickAccount(draft, event.target.value as Id));
              }}
            >
              {accountOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </PickRow>
        </Reveal>
        {customDate ? (
          <PickRow label="Date">
            <input
              id={fieldId("date")}
              aria-label="Date"
              type="date"
              max={data.today}
              value={dateDraft ?? draft.date}
              readOnly={saving}
              {...invalid("date", errors.date ?? dateError)}
              onChange={(event) => {
                const step = stepDate(
                  dateDraft,
                  { type: "input", value: event.target.value },
                  data.today,
                );
                setDateDraft(step.draft);
                if (step.invalid !== undefined) {
                  setDateError(step.invalid);
                  setDateRefused(step.invalid !== null);
                }
                if (step.day) update(setDate(draft, step.day, ctx));
              }}
              onBlur={() =>
                setDateDraft(
                  stepDate(dateDraft, { type: "blur" }, data.today).draft,
                )
              }
            />
          </PickRow>
        ) : (
          <PickRow label="Date">
            <select
              id={fieldId("date")}
              aria-label="Date"
              value={draft.date}
              aria-readonly={saving || undefined}
              {...invalid("date", errors.date)}
              onChange={(event) => {
                if (!saving) pickDate(event.target.value);
              }}
            >
              {dateChoices.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </PickRow>
        )}
        <PickRow label="Note">
          <input
            id={fieldId("description")}
            // The visible name, and that it may stay empty.
            aria-label="Note (facultatif)"
            placeholder="Ajouter une note"
            value={draft.description}
            autoComplete="off"
            readOnly={saving}
            {...invalid("description", errors.description)}
            onChange={(event) =>
              update(setDescription(draft, event.target.value))
            }
          />
        </PickRow>
        <TagsField
          row
          id={fieldId("tags")}
          tags={draft.tags}
          recent={data.tags}
          readOnly={saving}
          errorText={errors.tags}
          onChange={(tags) => update(setTags(draft, tags))}
        />
      </PickRows>
      {rowError("date", errors.date ?? (customDate ? dateError : null))}
      {aheadButton}
      {rowError("description", errors.description)}
      {startLine}
      {countsForReveal(countsForShown(draft, ctx))}
      {potInline ? potReveal : null}
      <Button
        flush="start"
        variant="text"
        aria-expanded={moreOptions}
        aria-controls={`${uid}-more`}
        className="self-start"
        onClick={() => setMoreOptions((open) => !open)}
      >
        <Chevron open={moreOptions} />
        Plus d’options
      </Button>
      {/* The column's gap is inside it, and room for a field's halo. */}
      <DisclosurePanel
        id={`${uid}-more`}
        open={moreOptions}
        className="-mx-1 -mt-2"
      >
        <div className="flex flex-col gap-2 px-1 pt-2">
          {refundSwitch}
          {potInline ? null : potReveal}
          {countsForReveal(!countsForShown(draft, ctx))}
        </div>
      </DisclosurePanel>
    </div>
  );

  // On a phone (add.md § Screen 2): the chip row Android draws; each chip
  // opens its sheet, _Remboursement_ toggles (WT3).
  const chips = entryChips({
    type: draft.type,
    refund: draft.refund,
    description: draft.description,
    tags: draft.tags,
    accountName:
      accountOptions.find((o) => o.value === draft.accountId)?.label ?? null,
    date: draft.date,
    today: data.today,
    countsFor: countsForShown(draft, ctx) ? countsForOf(draft, ctx) : null,
    potName: data.pots.find((p) => p.id === draft.paidFromPotId)?.name ?? null,
  });
  const optionChips = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <Chip
            key={chip.key}
            selected={chip.opens === null ? chip.selected : undefined}
            leading={<Icon name={chip.icon} size={18} />}
            aria-label={chip.spoken}
            aria-haspopup={chip.opens ? "dialog" : undefined}
            disabled={saving}
            onClick={() => {
              if (chip.opens === null)
                update(setRefund(draft, !draft.refund, ctx));
              else {
                setFocusTags(chip.key === "tags");
                setSheet(chip.opens);
              }
            }}
          >
            {chip.iconOnly ? (
              <span className="sr-only">{chip.label}</span>
            ) : (
              chip.label
            )}
          </Chip>
        ))}
      </div>
      {startLine}
      {typeof document !== "undefined"
        ? createPortal(
            <div className="contents" {...stopClose}>
              <ObjectSheet
                open={sheet !== null}
                title={
                  sheet === "account"
                    ? "Compte"
                    : sheet === "date"
                      ? "Date"
                      : "Plus d’options"
                }
                onClose={closeSheet}
              >
                <div className="flex flex-col gap-2 pt-2">
                  {sheet === "account" ? accountField : null}
                  {sheet === "date" ? dateRows : null}
                  {sheet === "more" ? (
                    <>
                      <TextField
                        id={fieldId("description")}
                        label="Note (facultatif)"
                        hint="Ajouter une note"
                        value={draft.description}
                        autoComplete="off"
                        readOnly={saving}
                        errorText={errors.description}
                        data-sheet-focus={focusTags ? undefined : true}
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
                        focusFirst={focusTags}
                        onChange={(tags) => update(setTags(draft, tags))}
                      />
                      {potSelect}
                      {countsForSelect}
                    </>
                  ) : null}
                  {/* A day of the list needs no _OK_: the press was it. */}
                  <Reveal show={sheet !== "date" || customDate}>
                    <div className="pt-2">
                      <Button
                        fullWidth
                        size="medium"
                        onClick={() => {
                          // A refused day stays in its field, with its error.
                          if (sheet === "date" && dateRefused) {
                            document.getElementById(fieldId("date"))?.focus();
                            return;
                          }
                          setSheet(null);
                        }}
                      >
                        OK
                      </Button>
                    </div>
                  </Reveal>
                </div>
              </ObjectSheet>
            </div>,
            document.body,
          )
        : null}
    </div>
  );

  const options = amountOnly ? null : compact ? optionChips : optionRows;

  const closeButton = (
    <IconButton
      icon="close"
      label="Fermer"
      onClick={askToLeave}
      className={ICON_END}
    />
  );
  const titleRow = (
    <div className="flex items-center gap-2 pb-2">
      <h1
        id={`${uid}-title`}
        className="min-w-0 flex-1 text-headline-small text-on-surface"
      >
        {title}
      </h1>
      {closeButton}
    </div>
  );
  // Screen 2's top (add.md § Screen 2): ← and the amount, both back to
  // screen 1; an edit closes from here (it opens here).
  const whatTop = (
    <div className="flex items-center gap-2 pb-2">
      {onWhatFirst ? null : (
        <IconButton
          id={`${uid}-back`}
          icon="arrow_back"
          label="Retour"
          data-autofocus
          onClick={() => goTo("amount")}
        />
      )}
      <h1 id={`${uid}-title`} className="sr-only">
        {title}
      </h1>
      <button
        id={onWhatFirst ? `${uid}-back` : undefined}
        type="button"
        data-autofocus={onWhatFirst ? true : undefined}
        onClick={() => goTo("amount")}
        className="state-layer min-h-touch-target min-w-0 flex-1 rounded-medium px-2 text-start text-headline-small max-narrow:text-[length:min(var(--text-headline-small),7.8vw)] text-on-surface tabular"
      >
        {/* Seen as the figure, said as the amount field's label. */}
        <span aria-hidden>
          {formatMoney(rawCents(draft.amountText) ?? prefill ?? 0, {
            centsMode: "always",
          })}
        </span>
        <span className="sr-only">
          {amountLabel(draft.amountText, prefill)}
        </span>
      </button>
      {onWhatFirst ? closeButton : null}
    </div>
  );

  const scroll = (children: ReactNode) => (
    <div
      data-scroller=""
      className={cx(
        "relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-4",
        // Where the title and the buttons leave no room, the whole dialog
        // scrolls (system-components § Dialogs; `useShortDialog`).
        "in-data-short:flex-none in-data-short:overflow-visible",
        keypad ? "-mx-4 px-4" : "-mx-6 px-6",
      )}
    >
      {children}
    </div>
  );

  const formProps = {
    noValidate: true,
    className: "flex min-h-0 flex-1 flex-col in-data-short:flex-none",
    onSubmit: (event: SyntheticEvent) => {
      event.preventDefault();
      save();
    },
  };

  let body: ReactNode;
  if (!twoStep) {
    // One dialog, two zones (add.md § Web layout): the amount, then Tab to
    // _C’était quoi ?_; option rows under the list.
    body = (
      <form {...formProps}>
        {titleRow}
        {scroll(
          <>
            {typeSwitch}
            <FormError message={formError} onRetry={save} />
            {amountBlock}
            {transferFields}
            {whatList}
            {options}
          </>,
        )}
        <Reveal show={selecting || mode === "transfer"}>
          <div className="flex flex-wrap justify-end gap-2 pt-4">
            <Button variant="text" onClick={askToLeave}>
              Annuler
            </Button>
            <Button type="submit" loading={saving}>
              {saveLabel}
            </Button>
          </div>
        </Reveal>
      </form>
    );
  } else if (step === "amount") {
    body = (
      <form {...formProps}>
        {titleRow}
        {scroll(
          <>
            {typeSwitch}
            <FormError message={formError} onRetry={save} />
            <div className="flex flex-1 flex-col justify-center">
              {amountBlock}
            </div>
          </>,
        )}
      </form>
    );
  } else {
    body = (
      <form {...formProps}>
        {whatTop}
        {scroll(
          <>
            <FormError message={formError} onRetry={save} />
            <Reveal
              show={pencilLine !== null}
              className="[--reveal-gap:--spacing(4)]"
            >
              <p className="text-body-medium text-on-surface-variant">
                {pencilLine?.text}
              </p>
            </Reveal>
            {transferFields}
            {whatList}
            {options}
          </>,
        )}
        {selecting || mode === "transfer" ? (
          <div className="pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Button type="submit" loading={saving} fullWidth size="medium">
              {saveLabel}
            </Button>
          </div>
        ) : null}
      </form>
    );
  }

  /** The line sheet's answer: for the name it was opened on, or on its own. */
  const answerLine = (asked: LineAsk, lineId: Id | null) => {
    if (asked.kind === "row") {
      const { pick, key } = asked.row;
      if (pick.kind === "create") choose({ ...pick, lineId }, key);
      else if (pick.kind === "name")
        choose({ ...pick, memory: { ...pick.memory, lineId } }, key, true);
      return;
    }
    const pick: WhatPick =
      lineId === null
        ? { kind: "none" }
        : {
            kind: "line",
            lineId,
            due: likely.some(
              (l) => l.line.id === lineId && (l.due || l.undone),
            ),
            planned: frozen.planned.get(lineId) ?? 0,
          };
    choose(pick, keyOf(pick));
  };
  // The line just made answers as a pick would.
  const newLine = useNewLine<LineAsk>(data.lines, answerLine);

  // Add takes no day to come: _Pas encore acheté, à prévoir…_ makes a line
  // with no date of what was typed, and Add leaves once it is in the plan.
  const planned = useNewLine<null>(data.lines, (_, id, line) =>
    leave(() =>
      snackbar.show(addedToPlanMessage(line.startMonth, currentMonth), {
        label: "Annuler",
        onAction: () => {
          void run({ type: "line.delete", id }).catch((error) =>
            snackbar.show(apiErrorMessage(error)),
          );
        },
      }),
    ),
  );
  planAhead.current = () =>
    planned.show({
      asked: null,
      start: planAheadStart({
        name: draft.name || query,
        amount: rawCents(settledAmount(draft.amountText)) ?? 0,
        month: currentMonth,
        groups: data.groups,
        lines: data.lines,
      }),
    });

  const asked = picker.shown;
  const askedPick = asked?.kind === "row" ? asked.row.pick : null;
  const lineSheet = asked ? (
    <LinePickerDialog
      key={picker.round}
      open={picker.open}
      data={data}
      mode={mode}
      planned={frozen.planned}
      offerUnplanned={asked.kind === "all"}
      current={
        askedPick?.kind === "name"
          ? askedPick.memory.lineId
          : askedPick === null && selecting
            ? draft.lineId
            : undefined
      }
      onClose={picker.close}
      onPick={(lineId) => {
        picker.close();
        answerLine(asked, lineId);
      }}
      onNew={(name) => {
        if (mode === "transfer") return;
        picker.close();
        const now = budgetMonthOf(data.today, ctx.rules);
        const month = countsForOf(draft, ctx);
        newLine.show({
          asked,
          start: newLineStart({
            mode,
            name,
            date: draft.date,
            // From the operation's month, so the line plans it; a closed or a
            // coming month waits for this one.
            month: month > now || closedMonths.includes(month) ? now : month,
            groups: data.groups,
            lines: data.lines,
          }),
        });
      }}
    />
  ) : null;
  const column = (
    <>
      <div
        className={cx(
          "flex min-h-0 flex-1 flex-col",
          keypad ? "px-4 pt-4" : "p-6",
        )}
      >
        {body}
      </div>
      {twoStep && step === "amount" ? (
        <Keypad
          onKey={onKey}
          onSave={onNext}
          // In an edit, ✓ goes back to screen 2: _OK_, as on the phone.
          saveLabel={onWhatFirst ? "OK" : known ? "Enregistrer" : "Suivant"}
          saveIcon={known || edit ? "check" : "arrow_forward"}
          saving={saving}
        />
      ) : null}
    </>
  );
  const onAmount = twoStep && step === "amount";
  const onWhat = twoStep && step === "what";
  const amountStep = useKept(amountPane, onAmount, onAmount ? column : null);
  const whatStep = useKept(whatPane, onWhat, onWhat ? column : null);
  const pane = (
    ref: RefObject<HTMLDivElement | null>,
    { shown, leaving }: typeof amountStep,
  ) =>
    shown && (
      <div
        ref={ref}
        data-out={leaving || undefined}
        className={cx(
          "flex min-h-0 flex-1 flex-col",
          leaving && "m-fade absolute inset-0",
        )}
      >
        {shown}
      </div>
    );
  const content = (
    <>
      {twoStep ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          {pane(amountPane, amountStep)}
          {pane(whatPane, whatStep)}
        </div>
      ) : (
        column
      )}
      {lineSheet}
      {newLine.dialog}
      {planned.dialog}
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
  if (asPage) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-var(--spacing-navigation-bar))] w-full max-w-dialog-max-width flex-col medium:min-h-0 medium:pt-10">
        {content}
      </div>
    );
  }
  return (
    <AddDialog
      dialog={dialogRef}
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
  dialog: ref,
  titleId,
  onCancel,
  onClose,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  titleId: string;
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  // Set while a `close` event Add caused itself is on its way.
  const ownClose = useRef(false);
  // Leaving keeps Add's route in an <Activity> (cacheComponents): hidden, not
  // unmounted. A modal <dialog> left open there would keep the page it went
  // to inert, so it closes as Activity hides it (Next's guide § Preserving
  // UI state, Dialog; `useModalDialog`'s cleanup). That `close` is not the
  // person leaving: ignored. A layout cleanup runs before that one, while the
  // dialog is still as it was painted: its exit plays on a copy.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog) leaveCopy(dialog);
      if (dialog?.open) ownClose.current = true;
    };
  }, [ref]);
  useModalDialog(ref, true, {
    // Add is a page: Back goes to the one under it.
    backLeaves: true,
    // `close` arrives a task later: the dialog may be open again by then
    // (Strict Mode's second mount, Activity showing Add again); the hook
    // tells only a dialog really closed.
    onClose: () => {
      if (ownClose.current) {
        ownClose.current = false;
        return;
      }
      onClose();
    },
    // The amount field, not the close button (add.md § Web layout).
    onOpen: (dialog) =>
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus(),
  });
  // Escape after focus has left the dialog (Tab past its last control lands
  // on the page's body, WC1): the same `cancel` Add's own Escape fires, so a
  // changed form still asks first. Captured, before the hook's own Escape.
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const page = dialog.ownerDocument;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !dialog.open)
        return;
      const focused = page.activeElement;
      if (focused && dialog.contains(focused)) return;
      const modals = page.querySelectorAll("dialog:modal");
      if (modals[modals.length - 1] !== dialog) return;
      event.preventDefault();
      if (!cancelled(dialog, cancel.current)) dialog.close();
    };
    page.addEventListener("keydown", onKey, true);
    return () => page.removeEventListener("keydown", onKey, true);
  }, [ref]);
  const short = useShortDialog(ref, true);
  return (
    <dialog
      ref={ref}
      data-short={short ? "" : undefined}
      aria-labelledby={titleId}
      onCancel={onCancel}
      className={cx(
        "pocket-dialog m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface p-0 wrap-anywhere text-on-surface data-short:overflow-y-auto",
        "medium:m-auto medium:h-auto medium:max-h-[calc(100dvh-3rem)] medium:w-[calc(100%-3rem)] medium:max-w-dialog-max-width medium:rounded-extra-large medium:bg-object medium:shadow-level3",
      )}
    >
      <div className="flex h-full flex-col medium:h-auto medium:max-h-[calc(100dvh-3rem)] in-data-short:h-auto! in-data-short:max-h-none!">
        {children}
      </div>
    </dialog>
  );
}

/**
 * Runs Add's `cancel` handler as the dialog's own Escape would: true when
 * it kept the dialog open (screen 2 back to the amount, a changed form
 * asking first, a save under way).
 */
function cancelled(
  dialog: HTMLDialogElement,
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void,
): boolean {
  let kept = false;
  onCancel({
    target: dialog,
    currentTarget: dialog,
    preventDefault: () => {
      kept = true;
    },
  } as unknown as SyntheticEvent<HTMLDialogElement>);
  return kept;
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
    // The page underneath reads the store: it already shows the change.
    router.back();
    return;
  }
  router.replace(edit ? `/activity#tx=${edit.id}` : "/plan");
}

/** Whether this tab has an entry to go back to (a new tab has none). */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

function monthLabel(m: MonthKey): string {
  return capitalize(formatMonth(m, "long"));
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
