// Add in two steps (screens/add.md § Android layout; quick add design § The
// flow). Screen 1: close and the type switch at the top, the amount alone in
// the middle, the keypad whose tall key is _Suivant_ (_Enregistrer_ when the
// line or the pot is already known: it saves from here). Screen 2, _C’était
// quoi ?_: the rows (`whatSuggestions`), where a tap is the answer and saves
// a new operation; a transfer shows its ends and _Enregistrer_ instead. An
// edit opens on screen 2: a tap selects, _Enregistrer les modifications_
// saves. The keypad takes input from the first frame, before the local data
// has loaded. Saving writes it into the local store (`writes`, offline too)
// and closes at once; every save from screen 2 shows the snackbar with
// _Annuler_ saying where the money went, Home included. Leaving asks
// _Abandonner les modifications ?_ once an amount is typed (an edit: on any
// change).
import {
  ADD_NONAME_COPY,
  addClosedNote,
  addDays,
  addedToPlanMessage,
  budgetMonthOf,
  createLineLabel,
  formatMoney,
  type Id,
  type IsoDate,
  isUndated,
  type LikelyLine,
  type Line,
  likelyLines,
  lineIcon,
  linesForNewName,
  newId,
  newLineOffer,
  newLineStart,
  planAheadStart,
  recentEmojis,
  refundStart,
  spendFromPot,
  type Transaction,
  type TransactionUpsert,
  type WhatSuggestion,
  whatSuggestions,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import {
  router,
  useFocusEffect,
  useNavigation,
  usePreventRemove,
} from "expo-router";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { accountsFrom } from "@/data/accounts-data";
import { useRelaySync } from "@/data/local-store";
import { correctedNow, deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { TransferEnds } from "../accounts/TransferEnds";
import { textStyle } from "../fonts";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import type { AmountEdit } from "../objects/MovingSuffix";
import { writeErrorMessage } from "../plan/useOnline";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { widenSeparators } from "../pocket/MoneyText";
import { settle } from "../settle";
import { Chip } from "../system/Chip";
import { DiscardDialog } from "../system/ConfirmDialog";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { ScrollPress } from "../system/Pressable";
import { Reveal } from "../system/Reveal";
import { useSheetKeyboard } from "../system/Screen";
import {
  SegmentedButtons,
  type SegmentOptions,
} from "../system/SegmentedButtons";
import { SelectField } from "../system/SelectField";
import { SharedAxis } from "../system/SharedAxis";
import { useSnackbar, useSnackbarHeight } from "../system/snackbar";
import { useSnackbarPanel } from "../system/snackbar/panel";
import { settledAmountText } from "../system/typed-amount";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { AmountEntry } from "./AmountEntry";
import { ADD_COPY } from "./copy";
import { holdAdd, takeShared } from "./deep-link";
import {
  type AddType,
  addNeedsSetup,
  addTitle,
  amountError,
  applyWhat,
  buildSave,
  canEditInAdd,
  closeAsks,
  countsForChoices,
  type Draft,
  type DraftContext,
  dateChoice,
  draftCents,
  draftFromTransaction,
  editTarget,
  editTypes,
  effectiveCountsFor,
  firstStep,
  keyPress,
  monthRules,
  NO_PICK,
  newDraft,
  pickDate,
  type Step,
  selectLine,
  setAccount,
  setCountsFor,
  setDescription,
  setPot,
  setRefund,
  setTags,
  setTransferEnd,
  setType,
  showCountsForChip,
  tallKey,
  turnTransferEnds,
  type WhatPick,
  withSaveDay,
  withShared,
} from "./draft";
import { EmojiSheet } from "./EmojiSheet";
import { Keypad } from "./Keypad";
import { keptDraft, openPocketId } from "./kept-draft-device";
import {
  amountLabel,
  type KeypadKey,
  MAX_HELPER_MS,
  maxHelperOnce,
  readPaste,
} from "./keypad-input";
import { keypadHeight } from "./keypad-size";
import {
  accountOptions,
  chipSpoken,
  endValue,
  likelyChips,
  likelyMode,
  pickerSections,
  readEndValue,
  transferEnds,
} from "./lines";
import { type EntrySheet, entryOptions } from "./OptionsRow";
import { createOfflineNotice } from "./offline-notice";
import { addExit, addOrigin, type NavState } from "./origin";
import { PotAvatar } from "./PotAvatar";
import {
  potChoices,
  potLine,
  potLocked,
  potLookup,
  potTone,
} from "./pot-payment";
import {
  AccountPickerSheet,
  DateSheet,
  LinePickerSheet,
  OptionsSheet,
  PotPickerSheet,
  type PotRowItem,
} from "./sheets";
import { editedRow, startNote } from "./start-note";
import { TYPE_ROW_END, typeRowTop } from "./type-row";
import { undatedPlan } from "./undated";
import { useLatestState } from "./useLatestState";
import { useNewLine } from "./useNewLine";
import { WhatStep } from "./WhatStep";
import {
  choiceKey,
  emojiKeyOf,
  onceAtATime,
  pinnedOf,
  progressNow,
  savedLineLeft,
  savedMessage,
  screenRows,
  type WhatRow,
  withEmoji,
} from "./what-rows";

/** The max helper shows once per app session. */
const SESSION = { shown: false };

type RefusedPaste = Pick<Draft, "amount" | "prefill"> & { message: string };
/** Why the last paste can't replace this draft's amount, or null. */
function refusalOf(draft: Draft, refused: RefusedPaste | "none") {
  return refused !== "none" &&
    refused.amount === draft.amount &&
    refused.prefill === draft.prefill
    ? refused.message
    : null;
}
/** The offline snackbar shows for the first save of an offline period. */
const OFFLINE = createOfflineNotice();

export type AddParams = {
  type?: AddType;
  /** The account it is on (AC-45); a transfer's _De_. */
  from?: Id;
  line?: Id;
  edit?: Id;
  /** _Payer avec cette poche_ (`/add?pot=<id>`): an expense paid from this pot. */
  pot?: Id;
  /** _Rembourser_ (`/add?refund=<id>`): the purchase paid back (LG-57). */
  refund?: Id;
  /** The day it is on (`/add?date=<day>`): a past month's last (LG-45). */
  date?: string;
  /** Opened by the launcher shortcut (`/add?via=shortcut`): leaves to Home, warm start or cold. */
  via?: "shortcut";
  /** A text shared to Pocket (`/add?share=<id>`, deep-link.ts): its amount and its words (SY-76). */
  share?: string;
};

type Sheet =
  /** _Toutes les lignes_: the link (a line), or _Ligne…_ on a name's row. */
  | { kind: "line"; row: WhatRow | null }
  | { kind: "emoji"; row: WhatRow }
  | { kind: EntrySheet }
  | null;

function contextOf(data: LocalData | null, today: IsoDate): DraftContext {
  return {
    lines: data?.lines ?? [],
    accounts: data?.accounts ?? [],
    pots: data?.pots ?? [],
    rules: monthRules(data?.rules ?? [], today),
    defaultAccountId: data?.settings.defaultAccountId ?? null,
    undatedPlan: (line, date) => undatedPlan(data, line, date, today),
  };
}

const TYPE_OPTIONS = [
  { value: "expense", label: ADD_COPY.types.expense },
  { value: "income", label: ADD_COPY.types.income },
  { value: "transfer", label: ADD_COPY.types.transfer },
] as const;

/** Shared axis X between the two screens (add.md § Screen 2). */
const stepSide = (_from: Step, to: Step) => (to === "what" ? 1 : -1);

/** The saved body as a row of the figures (for the snackbar's _reste_). */
function asSaved(id: Id, body: TransactionUpsert): Transaction {
  const now = correctedNow().toISOString();
  return {
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
  } as Transaction;
}

export function AddScreen({ params }: { params: AddParams }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const snackbar = useSnackbar();
  const snackbarRoom = useSnackbarHeight();
  // The keypad, then screen 2's options and save: one registration, so the
  // snackbar of the save before stays up between the two.
  const onPanelLayout = useSnackbarPanel();
  const syncStatus = useRelaySync();
  const reduced = useReducedMotion();
  useEffect(() => {
    OFFLINE.status(syncStatus);
  }, [syncStatus]);
  const [today, setToday] = useState(() => deviceToday());
  const { data: stored } = useStoreData();
  // Setup may not have set a start day yet: months then start on the 1st.
  const data = useMemo(
    () =>
      stored ? { ...stored, rules: monthRules(stored.rules, today) } : null,
    [stored, today],
  );
  const editing = params.edit !== undefined;
  // _Rembourser_: like an edit it opens on what it knows and a row selects;
  // like a new operation it is saved with a new id. A purchase gone meanwhile
  // leaves a plain Add.
  const [refundGone, setRefundGone] = useState(false);
  const refunding = params.refund !== undefined && !editing && !refundGone;
  const selecting = editing || refunding;
  const ctx = useMemo(() => {
    const base = contextOf(data, today);
    if (!editing) return base;
    const stored = data?.transactions.find((t) => t.id === params.edit);
    return { ...base, edit: { today, stored: stored?.countsFor ?? null } };
  }, [data, today, editing, params.edit]);
  const original: Transaction | undefined = useMemo(
    () =>
      editing && data
        ? editedRow(
            data.transactions.find((t) => t.id === params.edit),
            data,
          )
        : undefined,
    [editing, data, params.edit],
  );

  // The draft exists from the first frame; the data fills in its defaults.
  // Handlers read `latestDraft()`, never the render's draft: a key and what is pressed
  // right after it can come before the render (useLatestState).
  const [draft, setDraft, latestDraft] = useLatestState<Draft>(() =>
    newDraft({
      today,
      ctx,
      type: params.type,
      from: params.from,
      lineId: params.line,
      pot: params.pot,
      date: params.date,
    }),
  );
  const [start, setStart] = useState<Draft>(draft);
  const [step, setStepState] = useState<Step>(() =>
    firstStep({ editing, refund: params.refund !== undefined }),
  );
  const stepNow = useRef(step);
  const [amountEdit, setAmountEdit] = useState<AmountEdit | null>(null);
  const finishEdit = useCallback((edit: AmountEdit) => {
    setAmountEdit((current) => (current === edit ? null : current));
  }, []);
  // The keypad's height is known before it is laid out, so the snackbar gets
  // it with Add's first frame: until then it lies over the dock, with
  // _Annuler_ on the Add button (G-34). The time between the route's change
  // and that first frame is the snackbar host's to cover.
  const { height: windowHeight, fontScale } = useWindowDimensions();
  useLayoutEffect(() => {
    if (stepNow.current !== "amount") return;
    onPanelLayout({
      nativeEvent: {
        layout: {
          height: keypadHeight({
            window: windowHeight,
            bottomInset: insets.bottom,
          }),
        },
      },
    });
  }, [onPanelLayout, windowHeight, insets.bottom]);
  const setStep = useCallback((next: Step) => {
    setAmountEdit(null);
    stepNow.current = next;
    setStepState(next);
  }, []);

  // Today is read again when the app comes back to the foreground and when
  // Add gets focus: a draft still on its default date follows the new day
  // (`withSaveDay`; a date picked by hand stays, and an edit keeps its own).
  const latest = useRef({ today, ctx, editing });
  latest.current = { today, ctx, editing };
  const refreshToday = useCallback(() => {
    const { today: before, ctx: c, editing: isEdit } = latest.current;
    const now = deviceToday();
    if (now === before) return;
    latest.current = { ...latest.current, today: now };
    setToday(now);
    if (isEdit) return;
    setDraft((d) => withSaveDay(d, before, now, c));
    setStart((d) => withSaveDay(d, before, now, c));
  }, [setDraft]);
  useFocusEffect(refreshToday);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshToday();
    });
    return () => sub.remove();
  }, [refreshToday]);
  const month = budgetMonthOf(today, ctx.rules);
  // `?edit=` on an adjustment (Correct balance edits it) or on nothing there:
  // Add doesn't open on it, it closes at once.
  const [refused, setRefused] = useState(false);
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || !data) return;
    filled.current = true;
    if (editing && !canEditInAdd(original)) {
      setRefused(true);
      return;
    }
    if (original) {
      const d = draftFromTransaction(original, ctx);
      setDraft(d);
      setStart(d);
      return;
    }
    const refund = params.refund
      ? refundStart(
          data.transactions.find((t) => t.id === params.refund),
          data,
        )
      : null;
    const fresh = newDraft({
      today,
      ctx,
      type: params.type,
      from: params.from,
      lineId: params.line,
      pot: params.pot,
      date: params.date,
      refund,
    });
    setStart(fresh);
    if (refund) {
      setDraft(fresh);
      return;
    }
    if (params.refund) {
      setRefundGone(true);
      setStep("amount");
    }
    // A due line opened from its own _Ajouter_ (an income line too) fills
    // its planned amount in pencil (add.md § Revenu); so does a purchase with
    // no date, in the month of its day.
    const offered = fresh.lineId
      ? likelyLines({
          mode: likelyMode(fresh.type, false),
          month: budgetMonthOf(today, ctx.rules),
          today,
          ctx: data,
        }).find((c) => c.line.id === fresh.lineId)
      : undefined;
    setDraft((d) => {
      const merged: Draft = {
        ...d,
        accountId: d.accountByHand ? d.accountId : fresh.accountId,
        accountByHand: d.accountByHand || fresh.accountByHand,
        lineId: d.lineId ?? fresh.lineId,
        paidFromPotId:
          d.type === "expense" && !d.refund
            ? (d.paidFromPotId ?? fresh.paidFromPotId)
            : null,
      };
      return merged.lineId !== null && merged.lineId === fresh.lineId
        ? selectLine(merged, merged.lineId, ctx, offered ?? NO_PICK)
        : merged;
    });
  }, [
    data,
    editing,
    original,
    ctx,
    today,
    params.type,
    params.from,
    params.line,
    params.pot,
    params.date,
    params.refund,
    setDraft,
    setStep,
  ]);

  const [amountErr, setAmountErr] = useState<string | null>(null);
  // A paste refused over the amount still there, which nothing saves until it
  // is edited or changes (KD3). Its newest, for a key landing before a render.
  const [pasteRefused, setPasteRefused, latestPasteRefused] = useLatestState<
    RefusedPaste | "none"
  >(() => "none");
  const [toError, setToError] = useState<string | null>(null);
  const [whatError, setWhatError] = useState<string | null>(null);
  const [helper, setHelper] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  // Screen 2's search opens the system keyboard: the screen ends above it.
  const keyboard = useSheetKeyboard({ reveal: false });
  const keyboardUp = keyboard.keyboard > 0;
  const [query, setQuery] = useState("");
  const [submits, setSubmits] = useState(0);
  const [lineQuery, setLineQuery] = useState("");
  /** Emojis picked from the sheet, by row: they show and save with the row. */
  const [emojis, setEmojis] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  /** The draft a row of screen 2 was tapped on: its rows stay so as it saves. */
  const [tapped, setTapped] = useState<Draft | null>(null);
  // The same, known at once: while a save runs, nothing changes its draft.
  const savingNow = useRef(false);
  const [discard, setDiscard] = useState<null | (() => void)>(null);
  // Leaving caused by Add itself (save, a confirmed discard): set first, so
  // the leave guard is off when the navigation happens.
  const [leaving, setLeaving] = useState<null | (() => void)>(null);
  useEffect(() => {
    leaving?.();
  }, [leaving]);

  const title = addTitle(draft, editing);
  const announced = useRef(false);
  useEffect(() => {
    if (announced.current) return;
    announced.current = true;
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);
  // Screen 2 announces itself (add.md § Accessibility).
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    if (step === "what" && draft.type !== "transfer")
      AccessibilityInfo.announceForAccessibility(ADD_COPY.what);
  }, [step, draft.type]);

  const asks = closeAsks(draft, start, editing);
  const shortcut = params.via === "shortcut";
  const back = useCallback(() => {
    switch (addExit({ shortcut, canGoBack: router.canGoBack() })) {
      case "back":
        router.back();
        return;
      case "dismissToHome":
        router.dismissTo("/");
        return;
      case "replaceHome":
        router.replace("/");
    }
  }, [shortcut]);
  const close = useCallback(() => setLeaving(() => back), [back]);
  useEffect(() => {
    if (refused) close();
  }, [refused, close]);
  // Before setup there is no account to save on (R8): leave for Home's
  // _Prépare ton premier mois_ instead of a form every save refuses.
  const needsSetup = addNeedsSetup(stored);
  useEffect(() => {
    if (needsSetup) close();
  }, [needsSetup, close]);

  // What is typed is kept while the app is in the background: Android may
  // close it there (AN-40). A plain Add takes it back, unless something was
  // typed before the data came.
  const keeps = useRef(false);
  const forget = useCallback(() => {
    if (!keeps.current) return;
    keeps.current = false;
    void keptDraft.clear();
  }, []);
  const plain =
    !params.type &&
    !params.from &&
    !params.line &&
    !params.edit &&
    !params.pot &&
    !params.date &&
    !params.refund &&
    !params.share;
  const typed = useRef<() => boolean>(() => false);
  typed.current = () =>
    leaving === null &&
    !savingNow.current &&
    closeAsks(latestDraft(), start, editing);
  useEffect(() => holdAdd(() => typed.current()), []);
  // Shared from another app: a start to check, never saved by itself.
  const { share } = params;
  useEffect(() => {
    const text = share ? takeShared(share) : null;
    if (text !== null) setDraft((d) => withShared(d, text));
  }, [share, setDraft]);
  const loaded = data !== null;
  useEffect(() => {
    if (!plain || !loaded) return;
    const pocket = openPocketId();
    if (pocket === null) return;
    let here = true;
    void keptDraft.read(pocket).then((kept) => {
      if (!here || kept === null || typed.current()) return;
      const { today: now, ctx: c } = latest.current;
      keeps.current = true;
      setDraft(withSaveDay(kept.draft, kept.today, now, c));
    });
    return () => {
      here = false;
    };
  }, [plain, loaded, setDraft]);
  useEffect(() => {
    if (editing) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      const pocketId = openPocketId();
      if (pocketId === null || !typed.current()) {
        forget();
        return;
      }
      keeps.current = true;
      void keptDraft.keep({
        pocketId,
        today: latest.current.today,
        draft: latestDraft(),
      });
    });
    return () => sub.remove();
  }, [editing, forget, latestDraft]);
  // Saved, or abandoned: nothing to bring back.
  useEffect(() => {
    if (leaving !== null) forget();
  }, [leaving, forget]);

  /** _Pas encore acheté, à prévoir…_: what was typed, as a line to come. */
  const toPlan = () => {
    if (!data || savingNow.current) return;
    const typed = latestDraft();
    const start = planAheadStart({
      name: typed.name || query,
      amount: draftCents(typed) ?? 0,
      month,
      groups: data.groups,
      lines: data.lines,
    });
    const accountId = typed.accountByHand
      ? typed.accountId
      : data.settings.defaultAccountId;
    planned.show({ asked: null, start: { ...start, accountId } });
  };
  // Over Add, as on the web: cancelled, what was typed is still there; made,
  // Add leaves and Plan's own words say it.
  const planned = useNewLine<null>(data, month, (_, id) => {
    const line = data?.lines.find((l) => l.id === id);
    setLeaving(() => back);
    if (line)
      snackbar.show({
        message: addedToPlanMessage(line.startMonth, month),
        action: {
          label: ADD_COPY.undo,
          onPress: () => {
            writes
              .run<"line.delete">({ type: "line.delete", id })
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
  });
  const leave = () => {
    if (closeAsks(latestDraft(), start, editing)) setDiscard(() => back);
    else close();
  };

  // Leaving with changes asks once (patterns § Leaving unsaved changes).
  usePreventRemove(asks && leaving === null, ({ data: event }) => {
    setDiscard(() => () => navigation.dispatch(event.action));
  });
  // System back: screen 2 → screen 1 (an edit: screen 1 → screen 2), the
  // amount kept; else leaving. Opened by the shortcut, back lands on Home,
  // whatever is under Add.
  const backState = useRef({
    start,
    editing,
    selecting,
    leaving: leaving !== null,
  });
  backState.current = {
    start,
    editing,
    selecting,
    leaving: leaving !== null,
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const s = backState.current;
      if (!s.selecting && stepNow.current === "what") {
        setStep("amount");
        return true;
      }
      if (s.selecting && stepNow.current === "amount") {
        setStep("what");
        return true;
      }
      // Already leaving, or a save under way: the screen goes by itself.
      if (savingNow.current || s.leaving) return true;
      // Asked here, not only by `usePreventRemove`: its answer is the last
      // render's, and a key can come just before the back (G-31).
      if (closeAsks(latestDraft(), s.start, s.editing)) {
        setDiscard(() => back);
        return true;
      }
      if (router.canGoBack() && !shortcut) return false;
      close();
      return true;
    });
    return () => sub.remove();
  }, [close, back, shortcut, setStep, latestDraft]);

  const onKey = (key: KeypadKey) => {
    // _Suivant_ closes the amount: a digit still on its way isn't part of it.
    if (savingNow.current || stepNow.current !== "amount") return;
    const before = latestDraft();
    setPasteRefused("none");
    const r = keyPress(before, key);
    if (r.outcome === "ok") {
      if (key === "clear") haptic("longPress");
      const from = before.amount;
      const to = r.draft.amount;
      setAmountEdit(from === to ? null : { from, to });
      setDraft(r.draft);
      setAmountErr(null);
      return;
    }
    haptic("reject");
    setAmountErr(null);
    if (r.outcome === "max" && maxHelperOnce(SESSION)) {
      setHelper(ADD_COPY.maxHelper);
      setTimeout(() => setHelper(null), MAX_HELPER_MS);
    }
  };

  const onPaste = (copied: string) => {
    if (savingNow.current || stepNow.current !== "amount") return;
    const read = readPaste(copied);
    if ("error" in read) {
      haptic("reject");
      const { amount, prefill } = latestDraft();
      setPasteRefused({ amount, prefill, message: read.error });
      return;
    }
    setPasteRefused("none");
    setAmountEdit(null);
    setDraft((d) => ({ ...d, amount: read.text, prefill: null }));
    setAmountErr(null);
  };

  const groupOf = (groupId: Id) => data?.groups.find((g) => g.id === groupId);
  /** A line's tile: its own icon, else its group's (D14.6), on the group's colour. */
  const lookOf = (line: LikelyLine["line"]) => {
    const group = groupOf(line.groupId);
    return group ? { ...group, icon: lineIcon(line, group) } : undefined;
  };

  /** Saves `toSave`; whether it did (the gate stays shut once it has). */
  const doSave = async (toSave0: Draft, from: Step): Promise<boolean> => {
    // Today is read now: a save after midnight is dated the new day.
    const now = deviceToday();
    const toSave = editing ? toSave0 : withSaveDay(toSave0, today, now, ctx);
    // An edit whose original disappeared meanwhile is refused, never saved new.
    const target = editTarget(params.edit, original);
    if (!target.ok) {
      haptic("reject");
      if (from === "what") setWhatError(target.message);
      else setAmountErr(target.message);
      return false;
    }
    const r = buildSave(toSave, ctx, original);
    if (!r.ok) {
      haptic("reject");
      if (r.field === "to") setToError(r.message);
      else if (r.field === "amount") {
        setAmountErr(r.message);
        if (from === "what") setStep("amount");
      } else if (from === "what") setWhatError(r.message);
      else setAmountErr(r.message);
      return false;
    }
    savingNow.current = true;
    setSaving(true);
    const id = target.id ?? newId();
    const origin = addOrigin(navigation.getState() as NavState | undefined, {
      shortcut,
    });
    // Where the money went, read before the save moves the figures.
    const saved = asSaved(id, r.body);
    // Paid from a pot: the pot covers part of it, the line the rest.
    const pot = r.body.paidFromPotId
      ? potItems.find((c) => c.id === r.body.paidFromPotId)
      : undefined;
    const fromPot = pot
      ? spendFromPot(pot.available, r.body.amount).fromPot
      : 0;
    // A line still due before this save is confirmed by it (add.md § States).
    const due =
      !editing &&
      data != null &&
      saved.lineId !== null &&
      toSave.type !== "transfer" &&
      likelyLines({
        mode: likelyMode(toSave.type, toSave.refund),
        month: budgetMonthOf(now, ctx.rules),
        today: now,
        ctx: data,
      }).some((c) => c.due && !isUndated(c.line) && c.line.id === saved.lineId);
    const line = data?.lines.find((l) => l.id === saved.lineId);
    const message = savedMessage({
      tx: saved,
      lineName: line?.name ?? null,
      made: line !== undefined && isUndated(line) && saved.type === "expense",
      left: data ? savedLineLeft(data, saved, now, fromPot) : null,
      due,
    });
    let queuedOffline: boolean;
    try {
      ({ queuedOffline } = await writes.saveTransaction(id, r.body));
    } catch (e) {
      haptic("reject");
      savingNow.current = false;
      setSaving(false);
      const text = e instanceof Error ? e.message : String(e);
      if (from === "what") setWhatError(text);
      else setAmountErr(text);
      return false;
    }
    // Once the write is accepted, never before: one answer per save.
    haptic("confirm");
    close();
    // R3: an edit has no snackbar and no undo; nor does it use up the
    // offline notice, which the next new operation then shows.
    if (editing) return true;
    const undo = {
      label: ADD_COPY.undo,
      onPress: () => settle(writes.deleteTransaction(id)),
    };
    // Offline the save is on the phone, so its undo is too (LG-30).
    if (OFFLINE.saved(queuedOffline))
      snackbar.show({ message: ADD_COPY.savedOffline, action: undo });
    else if (queuedOffline)
      return true; // Later saves while offline are silent.
    else if (from === "what" || origin === "other") {
      // A tap on screen 2 saves: always the snackbar and its undo, Home
      // included (quick add § The flow, K2).
      snackbar.show({
        message,
        action: undo,
      });
    }
    return true;
  };
  // One save at a time (Review focus 3): a double tap, or a row and the
  // keyboard's action key together, save once.
  const saveRef = useRef(doSave);
  saveRef.current = doSave;
  const gate = useRef(
    onceAtATime((d: Draft, from: Step) => saveRef.current(d, from)),
  ).current;
  /** From the screen still shown: a tap late by a back saves nothing. */
  const save = (d: Draft, from: Step) => {
    if (stepNow.current === from) void gate(d, from);
  };

  const tallKeyOf = (d: Draft) =>
    tallKey({
      editing: selecting,
      line: params.line !== undefined && d.lineId !== null,
      pot:
        params.pot !== undefined &&
        d.type === "expense" &&
        d.paidFromPotId !== null,
    });
  const key = tallKeyOf(draft);
  const onTallKey = () => {
    const typed = latestDraft();
    if (refusalOf(typed, latestPasteRefused())) {
      haptic("reject");
      return;
    }
    if (tallKeyOf(typed) === "save") {
      save(typed, "amount");
      return;
    }
    const err = amountError(typed);
    if (err) {
      haptic("reject");
      setAmountErr(err);
      return;
    }
    setAmountErr(null);
    setWhatError(null);
    // Left for the next step, a sum gives way to its total.
    setAmountEdit(null);
    setDraft((d) => ({ ...d, amount: settledAmountText(d.amount) }));
    setStep("what");
  };

  /** A row's answer: a new operation saves; an edit, a refund select. */
  const answer = (pick: WhatPick) => {
    if (savingNow.current || stepNow.current !== "what") return;
    setWhatError(null);
    const before = latestDraft();
    const next = applyWhat(before, pick, ctx);
    setDraft(next);
    if (!selecting) {
      setTapped(before);
      save(next, "what");
    }
    // The emoji's own choice ticked already (EmojiSheet).
    else if (next.lineId !== before.lineId || next.name !== before.name)
      haptic("segmentTick");
  };

  // Paying from a pot: what each pot can still cover (with the queue), the
  // line under the amount, and an edit's pot locked once its repay is done.
  const accountsData = useMemo(() => accountsFrom(stored, true), [stored]);
  const pending = data?.pendingTransfers ?? [];
  const potItems: PotRowItem[] = potChoices(
    accountsData.pots,
    pending,
    original?.id,
  ).map((c) => ({
    ...c,
    tone: potTone(c.id, data?.lines ?? [], data?.groups ?? []),
  }));
  const pots = potLookup(accountsData.pots, pending, original?.id);
  const locked = potLocked(original, pending);
  const chosenPot =
    draft.paidFromPotId === null
      ? undefined
      : (potItems.find((p) => p.id === draft.paidFromPotId) ??
        data?.pots.find((p) => p.id === draft.paidFromPotId));
  const potPayment =
    draft.type === "expense" && !draft.refund && !locked
      ? potLine(pots, draft.paidFromPotId, draftCents(draft))
      : null;
  const offersPot =
    draft.type === "expense" && !draft.refund && potItems.length > 0;

  // Type switch: edits keep to the types they may change between; a pot
  // payment already paid back stays an expense.
  const allowed = original
    ? locked
      ? (["expense"] as AddType[])
      : editTypes(original)
    : (["expense", "income", "transfer"] as AddType[]);
  const typeOptions = TYPE_OPTIONS.filter((o) => allowed.includes(o.value));
  const beforePocket = original?.beforePocket === true;

  // An edit on an archived account or pot still names it, and offers it.
  const own = original
    ? [
        original.accountId,
        original.toAccountId,
        original.potId,
        original.toPotId,
      ]
    : [];
  const accounts = accountOptions(data?.accounts ?? [], own);
  const account = accounts.find((a) => a.id === draft.accountId);
  const date = dateChoice(draft.date, today);
  const countsFor = effectiveCountsFor(draft, ctx);
  const ends = transferEnds(data?.accounts ?? [], data?.pots ?? [], own);

  // A toggle flips the newest draft: two taps before a render undo each other.
  const toggleRefund = () => setDraft((d) => setRefund(d, !d.refund, ctx));
  const optionChips = entryOptions({
    draft,
    beforePocket,
    account,
    date,
    countsFor: showCountsForChip(draft, ctx) ? countsFor : null,
    pot: chosenPot,
    locked,
    open: (kind) => setSheet({ kind }),
    onRefund: toggleRefund,
  });

  // Screen 2's rows: computed per mode and search once the data is there,
  // then frozen, so nothing moves under the thumb while Add is open.
  // The tap that saves moves the draft to its line's account: the rows name
  // theirs against the draft it was tapped on.
  const mode = likelyMode(draft.type, draft.refund);
  const frozen = useRef(
    new Map<string, { suggestions: WhatSuggestion[]; others: Line[] }>(),
  );
  let suggestions: WhatSuggestion[] = [];
  // The other lines, under _Créer_ (WB-59).
  let others: Line[] = [];
  if (data && draft.type !== "transfer") {
    const k = `${mode}\n${query.trim()}`;
    let read = frozen.current.get(k);
    if (!read) {
      const input = { mode, month, today, ctx: data, query };
      const found = whatSuggestions(input);
      const rest = linesForNewName(input).map((s) => s.line);
      read = { suggestions: found, others: rest };
      frozen.current.set(k, read);
    }
    ({ suggestions, others } = read);
  }
  if (beforePocket) suggestions = suggestions.filter((s) => s.kind === "line");
  const progress = useMemo(() => progressNow(data, today), [data, today]);
  const pinned = selecting
    ? pinnedOf(
        original ??
          (refunding
            ? { ...start, type: "refund", accountId: start.accountId as Id }
            : null),
        draft,
        data?.lines ?? [],
      )
    : undefined;
  const asked = saving && tapped ? tapped : draft;
  const rows = screenRows({
    suggestions,
    others,
    query: beforePocket ? "" : query,
    progress,
    groups: data?.groups ?? [],
    opts: {
      lines: data?.lines ?? [],
      accounts: data?.accounts ?? [],
      accountId: asked.accountId,
      // The same call a tap makes (`answer`), so the subtitle names the
      // account the save lands on.
      savesOn: (pick) => applyWhat(asked, pick, ctx).accountId,
      refund: asked.type === "expense" && asked.refund,
      editing: selecting,
    },
    pinned,
    current: selecting
      ? {
          name: draft.name,
          emoji: draft.emoji,
          lineId: draft.lineId,
          accountId: draft.accountId,
        }
      : undefined,
    selectedKey: selecting
      ? choiceKey({
          name: draft.name,
          emoji: draft.emoji,
          lineId: draft.lineId,
          accountId: draft.accountId,
        })
      : null,
  }).map((row) => {
    // A line under _Créer_ saves the new name, so its emoji too.
    const k = emojiKeyOf(
      row.pick.kind === "create" ? "create" : row.key,
      query,
    );
    return k in emojis ? withEmoji(row, emojis[k] ?? null) : row;
  });

  // The keyboard's action key picks the first row of what is typed: after
  // the render its last letter asked for, not on the rows before it.
  const answerFirst = useRef(() => {});
  answerFirst.current = () => {
    const first = rows[0];
    if (first) answer(first.pick);
  };
  useEffect(() => {
    if (submits > 0) answerFirst.current();
  }, [submits]);

  const sectionsInput = {
    type: draft.type,
    refund: draft.refund,
    month,
    today,
    toPotId: draft.toPotId,
  };
  const sections = data
    ? pickerSections({ ...sectionsInput, ctx: data, query: lineQuery })
    : [];
  const anyLine = data
    ? pickerSections({ ...sectionsInput, ctx: data, query: "" }).length > 0
    : false;

  const openLines = (row: WhatRow | null) => {
    setLineQuery("");
    setSheet({ kind: "line", row });
  };
  /** The line sheet's answer: for the name it was opened on, or on its own. */
  const answerLine = (
    row: WhatRow | null,
    lineId: Id | null,
    chip: { due: boolean; planned: number },
  ) => {
    if (row?.pick.kind === "create") answer({ ...row.pick, lineId });
    else if (row?.pick.kind === "name")
      answer({ ...row.pick, memory: { ...row.pick.memory, lineId } });
    else
      answer(
        lineId === null
          ? { kind: "none" }
          : { kind: "line", lineId, due: chip.due, planned: chip.planned },
      );
  };
  const closedMonths = (data?.closes ?? [])
    .filter((c) => c.reopenedAt === null)
    .map((c) => c.month);
  const canMakeLine =
    data !== null &&
    newLineOffer({
      mode,
      query: lineQuery,
      lines: data.lines,
      groups: data.groups,
    });
  const newLine = useNewLine<WhatRow | null>(data, month, (row, lineId) =>
    answerLine(row, lineId, { due: false, planned: 0 }),
  );
  const makeLine = (row: WhatRow | null, name: string) => {
    if (!data || mode === "transfer") return;
    newLine.show({
      asked: row,
      start: newLineStart({
        mode,
        name,
        date: draft.date,
        // From the operation's month, so the line plans it; a closed or a
        // coming month waits for this one.
        month:
          countsFor > month || closedMonths.includes(countsFor)
            ? month
            : countsFor,
        groups: data.groups,
        lines: data.lines,
      }),
    });
  };

  // Transfer to a pot: its open savings line is offered pre-selected.
  const transferChip: LikelyLine | undefined =
    data && draft.type === "transfer"
      ? likelyChips({ ...sectionsInput, ctx: data })[0]
      : undefined;
  const offered = useRef<Id | null>(null);
  useEffect(() => {
    const id = transferChip?.line.id ?? null;
    if (id === offered.current) return;
    offered.current = id;
    if (transferChip && !editing) {
      setDraft((d) =>
        d.lineId === null
          ? selectLine(d, transferChip.line.id, ctx, transferChip)
          : d,
      );
    }
  }, [transferChip, editing, ctx, setDraft]);

  const recent = useMemo(
    () => recentEmojis(data?.transactions ?? []),
    [data?.transactions],
  );

  const cents = draftCents(draft) ?? 0;
  // A date before the first month's start: said on the date's change too.
  const beforeStart = data
    ? startNote(
        {
          date: draft.date,
          lineId: draft.lineId,
          countsFor,
        },
        original,
        data,
      )
    : null;
  // Such a row gets no repay: nothing to take back from the pot.
  const potInfo =
    potPayment && !beforeStart ? (
      <View
        accessible
        accessibilityLabel={potPayment.spoken}
        accessibilityLiveRegion="polite"
        style={styles.potLine}
      >
        {chosenPot ? (
          <PotAvatar
            tone={potTone(chosenPot.id, data?.lines ?? [], data?.groups ?? [])}
            size="chip"
          />
        ) : null}
        {potPayment.tone === "info" ? (
          <Icon
            name="info"
            size={size.iconInline}
            color={theme.colors.onSurfaceVariant}
          />
        ) : null}
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.potLineText,
            {
              color:
                potPayment.tone === "pencil"
                  ? theme.pocket.pencil
                  : theme.colors.onSurfaceVariant,
            },
          ]}
        >
          {widenSeparators(potPayment.text, textStyle("bodyMedium"))}
        </Text>
      </View>
    ) : null;

  const transferEndsView =
    draft.type === "transfer" && !beforePocket ? (
      <>
        <TransferEnds
          gap={space[2]}
          disabled={saving || !draft.accountId || !draft.toAccountId}
          onTurn={() => {
            setToError(null);
            setDraft(turnTransferEnds);
          }}
        >
          <SelectField
            label={ADD_COPY.from}
            value={
              draft.accountId
                ? endValue(draft.accountId, draft.fromPotId)
                : null
            }
            options={ends.map((e) => ({ value: e.value, label: e.label }))}
            onChange={(v) =>
              setDraft((d) => setTransferEnd(d, "from", readEndValue(v)))
            }
          />
          <SelectField
            label={ADD_COPY.to}
            value={
              draft.toAccountId
                ? endValue(draft.toAccountId, draft.toPotId)
                : null
            }
            options={ends.map((e) => ({ value: e.value, label: e.label }))}
            errorText={toError}
            onChange={(v) => {
              setToError(null);
              setDraft((d) =>
                setTransferEnd({ ...d, lineId: null }, "to", readEndValue(v)),
              );
            }}
          />
        </TransferEnds>
        <Reveal open={transferChip !== undefined} gap={space[2]}>
          {transferChip ? (
            <TransferLineChip
              chip={transferChip}
              selected={draft.lineId === transferChip.line.id}
              group={lookOf(transferChip.line)}
              onPress={() =>
                setDraft((d) =>
                  d.lineId === transferChip.line.id
                    ? selectLine(d, null, ctx, { due: false, planned: 0 })
                    : selectLine(d, transferChip.line.id, ctx, transferChip),
                )
              }
            />
          ) : null}
        </Reveal>
      </>
    ) : null;

  const dateNote =
    beforeStart ??
    (data &&
      addClosedNote(
        data.closes,
        countsFor,
        month,
        draft.type !== "transfer" && !draft.paidFromPotId,
      ));
  const whatInfo = (
    <>
      <Reveal open={potInfo !== null}>{potInfo}</Reveal>
      <Reveal open={Boolean(dateNote)}>
        <View
          accessible
          accessibilityLabel={dateNote ?? undefined}
          accessibilityLiveRegion="polite"
          style={styles.potLine}
        >
          <Icon
            name="info"
            size={size.iconInline}
            color={theme.colors.onSurfaceVariant}
          />
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.potLineText,
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {dateNote}
          </Text>
        </View>
      </Reveal>
      <Reveal open={Boolean(whatError)}>
        <Text
          accessibilityLiveRegion="assertive"
          style={[
            textStyle("bodyMedium"),
            styles.error,
            { color: theme.colors.error },
          ]}
        >
          {whatError}
        </Text>
      </Reveal>
    </>
  );

  const bottomInset = keyboardUp ? 0 : insets.bottom;
  const stepView =
    step === "amount" ? (
      <>
        <View style={[styles.top, { paddingTop: typeRowTop(fontScale) }]}>
          <IconButton icon="close" label={ADD_COPY.close} onPress={leave} />
          {typeOptions.length >= 2 && !beforePocket ? (
            <View style={styles.types}>
              <SegmentedButtons
                label={ADD_COPY.typeGroup}
                options={typeOptions as unknown as SegmentOptions<AddType>}
                value={draft.type}
                onChange={(t) => {
                  setDraft((d) => setType(d, t, ctx));
                  setToError(null);
                }}
              />
            </View>
          ) : null}
        </View>
        {/* At large text sizes (stacked types) the middle outgrows the
            space above the keypad: it scrolls, still centered when it fits. */}
        <ScrollPress>
          <ScrollView
            style={styles.middle}
            contentContainerStyle={styles.middleContent}
          >
            <AmountEntry
              text={draft.amount}
              edit={amountEdit}
              reduced={reduced}
              onSettled={finishEdit}
              prefill={draft.prefill}
              error={refusalOf(draft, pasteRefused) ?? amountErr}
              helper={helper}
              onPaste={onPaste}
              onKey={onKey}
              onEnter={onTallKey}
            />
            <Reveal open={key === "save" && potInfo !== null}>{potInfo}</Reveal>
          </ScrollView>
        </ScrollPress>
        <Keypad
          onKey={onKey}
          onSave={onTallKey}
          saveLabel={
            key === "next"
              ? ADD_COPY.next
              : key === "done"
                ? ADD_COPY.ok
                : ADD_COPY.save
          }
          saveIcon={key === "next" ? "arrow_forward" : "check"}
          saving={saving}
          bottomInset={insets.bottom}
          onLayout={onPanelLayout}
        />
      </>
    ) : (
      <WhatStep
        amount={formatMoney(cents, { centsMode: "always" })}
        amountSpoken={amountLabel({
          text: draft.amount,
          prefill: draft.prefill,
        })}
        onBack={() => (selecting ? leave() : setStep("amount"))}
        onAmount={() => setStep("amount")}
        query={query}
        onQuery={setQuery}
        onSubmitQuery={() => setSubmits((n) => n + 1)}
        rows={rows}
        onRow={(row) => answer(row.pick)}
        onEmoji={(row) => setSheet({ kind: "emoji", row })}
        onLine={(row) => openLines(row)}
        onAllLines={anyLine ? () => openLines(null) : null}
        info={whatInfo}
        transfer={transferEndsView ?? undefined}
        options={optionChips}
        save={
          editing
            ? {
                label: ADD_COPY.saveEdit,
                onPress: () => save(latestDraft(), "what"),
              }
            : draft.type === "transfer" || refunding
              ? {
                  label: ADD_COPY.save,
                  onPress: () => save(latestDraft(), "what"),
                }
              : null
        }
        saving={saving}
        bottomInset={bottomInset}
        onPanelLayout={onPanelLayout}
        snackbarHeight={snackbarRoom}
      />
    );

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: theme.colors.surface,
          paddingTop: insets.top,
          paddingBottom: keyboard.keyboard,
        },
      ]}
      accessibilityLabel={title}
    >
      <SharedAxis at={step} direction={stepSide} style={styles.step}>
        {stepView}
      </SharedAxis>

      {sheet?.kind === "line" ? (
        <LinePickerSheet
          sections={sections}
          query={lineQuery}
          onQuery={setLineQuery}
          selectedId={
            sheet.row?.pick.kind === "name"
              ? sheet.row.pick.memory.lineId
              : selecting
                ? draft.lineId
                : null
          }
          create={
            data && canMakeLine
              ? {
                  label: createLineLabel(lineQuery),
                  onPress: () => makeLine(sheet.row, lineQuery),
                }
              : null
          }
          onPick={(chip) =>
            answerLine(
              sheet.row,
              chip?.line.id ?? null,
              chip ?? { due: false, planned: 0 },
            )
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === "emoji" ? (
        <EmojiSheet
          {...{
            selected:
              sheet.row.avatar.kind === "transfer" ||
              sheet.row.avatar.kind === "adjustment" ||
              sheet.row.avatar.kind === "beforePocket"
                ? null
                : (sheet.row.avatar.emoji ?? null),
            recent,
            // _Sans nom_'s emoji marks this one expense (D14.7).
            ...(sheet.row.key === "none"
              ? {
                  title: ADD_NONAME_COPY.emojiTitle,
                  supporting: ADD_NONAME_COPY.emojiSupporting,
                }
              : {}),
            onPick: (emoji: string | null) => {
              const row = sheet.row;
              setEmojis((all) => ({
                ...all,
                [emojiKeyOf(row.key, query)]: emoji,
              }));
              // In an edit the row with its new emoji is the choice.
              if (selecting) answer(withEmoji(row, emoji).pick);
            },
            ...(sheet.row.named && anyLine
              ? { onLine: () => openLines(sheet.row) }
              : {}),
            onClose: () => setSheet(null),
          }}
        />
      ) : null}
      {sheet?.kind === "account" ? (
        <AccountPickerSheet
          accounts={accounts}
          selectedId={draft.accountId}
          onPick={(id) => setDraft((d) => setAccount(d, id))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === "pot" ? (
        <PotPickerSheet
          pots={potItems}
          selectedId={draft.paidFromPotId}
          onPick={(id) => setDraft((d) => setPot(d, id))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === "date" ? (
        <DateSheet
          value={draft.date}
          today={today}
          yesterday={addDays(today, -1)}
          onPlanAhead={
            data && draft.type === "expense" && !draft.refund && !selecting
              ? toPlan
              : null
          }
          onPick={(picked) =>
            setDraft((d) => pickDate(d, picked, today, ctx).draft)
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === "options" ||
      sheet?.kind === "options-description" ||
      sheet?.kind === "options-tags" ? (
        <OptionsSheet
          description={draft.description}
          onDescription={(t) => setDraft((d) => setDescription(d, t))}
          tags={draft.tags}
          onTags={(change) => setDraft((d) => setTags(d, change(d.tags)))}
          recentTags={(data?.tags ?? []).map((t) => t.name)}
          refund={draft.type === "expense" ? draft.refund : null}
          onRefund={toggleRefund}
          countsFor={countsFor}
          currentMonth={month}
          countsForChoices={countsForChoices(draft, ctx)}
          closedMonths={editing ? closedMonths : []}
          onCountsFor={(m) => setDraft((d) => setCountsFor(d, m))}
          pot={
            offersPot && !beforePocket
              ? {
                  pots: potItems,
                  selectedId: draft.paidFromPotId,
                  locked,
                  onPick: (id) => setDraft((d) => setPot(d, id)),
                }
              : null
          }
          focus={
            sheet.kind === "options-description"
              ? "description"
              : sheet.kind === "options-tags"
                ? "tags"
                : null
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
      {newLine.sheet}
      {planned.sheet}
      {discard ? (
        <DiscardDialog
          onKeep={() => setDiscard(null)}
          onDiscard={() => {
            const go = discard;
            setDiscard(null);
            setLeaving(() => go);
          }}
        />
      ) : null}
    </View>
  );
}

/** A transfer to a pot: its savings line, pre-selected (add.md § Virement). */
function TransferLineChip({
  chip,
  selected,
  group,
  onPress,
}: {
  chip: LikelyLine;
  selected: boolean;
  group: { icon: string; color: string } | undefined;
  onPress: () => void;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={chipSpoken(chip, selected)}
      accessibilityState={{ selected }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={onPress}
      style={styles.transferChip}
    >
      <Chip
        label={chip.line.name}
        selected={selected}
        avatar={
          group
            ? (on) => (
                <GroupAvatar
                  group={
                    {
                      icon: on ? "check" : group.icon,
                      color: group.color,
                    } as never
                  }
                  size="chip"
                />
              )
            : undefined
        }
        onPress={onPress}
        testID={`line-${chip.line.name}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  step: { flex: 1 },
  // Close stays at the top when the type's segments stack (large text).
  top: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  types: { flex: 1, paddingEnd: TYPE_ROW_END },
  middle: { flex: 1 },
  middleContent: { flexGrow: 1, justifyContent: "center" },
  potLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
    marginBottom: space[2],
  },
  potLineText: { flexShrink: 1 },
  error: { paddingHorizontal: space[4], marginBottom: space[2] },
  transferChip: { flexDirection: "row" },
});
