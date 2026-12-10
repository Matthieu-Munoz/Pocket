// Add (screens/add.md § Android layout; patterns.md § Adding an expense):
// close and the type switch at the top, the amount in the middle, the likely
// lines and the entry options under it, the keypad panel at the bottom. The
// keypad takes input from the first frame, before the local data has loaded;
// chips are computed once per mode when the data is there, then frozen.
// Saving queues the operation on the phone (`saveTransaction`) and closes
// at once; the snackbar depends on where Add was opened from. Leaving with
// changes asks _Abandonner les modifications ?_ once.
import {
  addDays,
  budgetMonthOf,
  type Id,
  type IsoDate,
  type LikelyLine,
  newId,
  type Transaction,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import {
  router,
  useFocusEffect,
  useNavigation,
  usePreventRemove,
} from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccounts } from "@/data/accounts";
import { useLocalData } from "@/data/local";
import { deleteTransaction, saveTransaction } from "@/data/mutations";
import { useSyncStatus } from "@/data/sync";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { useSheetKeyboard } from "../system/Screen";
import {
  SegmentedButtons,
  type SegmentOptions,
} from "../system/SegmentedButtons";
import { SelectField } from "../system/SelectField";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { AmountEntry } from "./AmountEntry";
import { ADD_COPY } from "./copy";
import {
  type AddType,
  addTitle,
  buildSave,
  canEditInAdd,
  countsForChoices,
  type Draft,
  type DraftContext,
  dateChoice,
  draftCents,
  draftFromTransaction,
  editTarget,
  editTypes,
  effectiveCountsFor,
  isDirty,
  keyPress,
  monthRules,
  newDraft,
  pickDate,
  selectLine,
  setAccount,
  setCountsFor,
  setDescription,
  setEmoji,
  setName,
  setPot,
  setRefund,
  setTags,
  setTransferEnd,
  setType,
  showCountsForChip,
  withSaveDay,
} from "./draft";
import { EmojiSheet } from "./EmojiSheet";
import { Keypad } from "./Keypad";
import { type KeypadKey, MAX_HELPER_MS, maxHelperOnce } from "./keypad-input";
import { LineChips } from "./LineChips";
import {
  accountOptions,
  endValue,
  likelyChips,
  pickerSections,
  readEndValue,
  tagsChipLabel,
  transferEnds,
  withPicked,
  withSelected,
} from "./lines";
import { NameRow } from "./NameRow";
import { type OptionChip, OptionsRow, spokenOption } from "./OptionsRow";
import { createOfflineNotice } from "./offline-notice";
import { addExit, addOrigin, type NavState } from "./origin";
import { PotAvatar } from "./PotAvatar";
import {
  potChipLabel,
  potChoices,
  potLine,
  potLocked,
  potLookup,
  potTone,
} from "./pot-payment";
import {
  AccountSheet,
  DateSheet,
  DiscardDialog,
  LinePickerSheet,
  OptionsSheet,
  type PotRowItem,
  PotSheet,
} from "./sheets";

/** The keypad slides away for the system keyboard and back (spatial.default). */
const KEYPAD_SPRING = springFor(motion.standard.spatialDefault);
const KEYPAD_IN = SlideInDown.springify()
  .damping(KEYPAD_SPRING.damping)
  .stiffness(KEYPAD_SPRING.stiffness);
const KEYPAD_OUT = SlideOutDown.springify()
  .damping(KEYPAD_SPRING.damping)
  .stiffness(KEYPAD_SPRING.stiffness);

/** The max helper shows once per app session. */
const SESSION = { shown: false };
/** The offline snackbar shows for the first save of an offline period. */
const OFFLINE = createOfflineNotice();

export type AddParams = {
  type?: AddType;
  from?: Id;
  line?: Id;
  edit?: Id;
  /** _Payer avec cette poche_ (`/add?pot=<id>`): an expense paid from this pot. */
  pot?: Id;
  /** Opened by the launcher shortcut (`/add?via=shortcut`): leaves to Home, warm start or cold. */
  via?: "shortcut";
};

type Sheet =
  | "line"
  | "account"
  | "date"
  | "pot"
  | "options-description"
  | "options-tags"
  | "options"
  | "emoji"
  | null;

function contextOf(data: LocalData | null, today: IsoDate): DraftContext {
  return {
    lines: data?.lines ?? [],
    accounts: data?.accounts ?? [],
    pots: data?.pots ?? [],
    rules: monthRules(data?.rules ?? [], today),
    defaultAccountId: data?.settings.defaultAccountId ?? null,
  };
}

const TYPE_OPTIONS = [
  { value: "expense", label: ADD_COPY.types.expense },
  { value: "income", label: ADD_COPY.types.income },
  { value: "transfer", label: ADD_COPY.types.transfer },
] as const;

export function AddScreen({ params }: { params: AddParams }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const snackbar = useSnackbar();
  const syncStatus = useSyncStatus();
  useEffect(() => {
    OFFLINE.status(syncStatus);
  }, [syncStatus]);
  const [today, setToday] = useState(() => deviceToday());
  const { data: stored } = useLocalData();
  // Setup may not have set a start day yet: months then start on the 1st.
  const data = useMemo(
    () =>
      stored ? { ...stored, rules: monthRules(stored.rules, today) } : null,
    [stored, today],
  );
  const ctx = useMemo(() => contextOf(data, today), [data, today]);
  const editing = params.edit !== undefined;
  const original: Transaction | undefined = useMemo(
    () =>
      editing
        ? data?.transactions.find((t) => t.id === params.edit)
        : undefined,
    [editing, data, params.edit],
  );

  // The draft exists from the first frame; the data fills in its defaults.
  const [draft, setDraft] = useState<Draft>(() =>
    newDraft({
      today,
      ctx,
      type: params.type,
      from: params.from,
      lineId: params.line,
      pot: params.pot,
    }),
  );
  const [start, setStart] = useState<Draft>(draft);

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
  }, []);
  useFocusEffect(refreshToday);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshToday();
    });
    return () => sub.remove();
  }, [refreshToday]);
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
    const fresh = newDraft({
      today,
      ctx,
      type: params.type,
      from: params.from,
      lineId: params.line,
      pot: params.pot,
    });
    setStart(fresh);
    setDraft((d) => ({
      ...d,
      accountId: d.accountByHand ? d.accountId : fresh.accountId,
      lineId: d.lineId ?? fresh.lineId,
      paidFromPotId:
        d.type === "expense" && !d.refund
          ? (d.paidFromPotId ?? fresh.paidFromPotId)
          : null,
    }));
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
  ]);

  const [amountError, setAmountError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [helper, setHelper] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  // The name field's keyboard (add.md § Name and emoji): while the system
  // keyboard is up the keypad slides away, the middle ends above the
  // keyboard and the focused field scrolls into view. A sheet's own field
  // (description, tags, line search) is the sheet's to reveal.
  const keyboard = useSheetKeyboard({ reveal: sheet === null });
  const keyboardUp = keyboard.keyboard > 0;
  // Add opens with its keypad in place: it slides in only coming back.
  const keypadLeft = useRef(false);
  if (keyboardUp) keypadLeft.current = true;
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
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

  // Chips: computed once per mode (and destination pot), then frozen. The
  // draft's line is always among them (an edit, `?line=`), selected.
  const month = budgetMonthOf(today, ctx.rules);
  const frozen = useRef(new Map<string, LikelyLine[]>());
  const modeKey = `${draft.type}:${draft.refund}:${draft.toPotId ?? ""}`;
  let chips: LikelyLine[] = [];
  if (data) {
    const input = {
      type: draft.type,
      refund: draft.refund,
      month,
      today,
      ctx: data,
      toPotId: draft.toPotId,
    };
    const known = frozen.current.get(modeKey) ?? likelyChips(input);
    chips = withSelected(known, draft.lineId, input);
    frozen.current.set(modeKey, chips);
  }
  const pickChip = (chip: LikelyLine | null) => {
    if (chip && !chips.some((c) => c.line.id === chip.line.id)) {
      frozen.current.set(modeKey, withPicked(chips, chip));
    }
    setDraft((d) =>
      selectLine(d, chip?.line.id ?? null, ctx, {
        due: chip?.due ?? false,
        planned: chip?.planned ?? 0,
      }),
    );
  };
  // Transfer to a pot: its open savings line is offered pre-selected.
  const transferChip = draft.type === "transfer" ? chips[0] : undefined;
  const offered = useRef<Id | null>(null);
  useEffect(() => {
    const id = transferChip?.line.id ?? null;
    if (id === offered.current) return;
    offered.current = id;
    if (transferChip && !editing) {
      setDraft((d) =>
        d.lineId === null
          ? selectLine(d, transferChip.line.id, ctx, {
              due: transferChip.due,
              planned: transferChip.planned,
            })
          : d,
      );
    }
  }, [transferChip, editing, ctx]);

  const dirty = isDirty(draft, start);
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

  // Leaving with changes asks once (patterns § Leaving unsaved changes).
  usePreventRemove(dirty && leaving === null, ({ data: event }) => {
    setDiscard(() => () => navigation.dispatch(event.action));
  });
  useEffect(() => {
    // Opened by the shortcut: back lands on Home, whatever is under Add
    // (nothing on a cold start, Activity or Plan on a warm one).
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (router.canGoBack() && !shortcut) return false;
      if (dirty) setDiscard(() => back);
      else close();
      return true;
    });
    return () => sub.remove();
  }, [dirty, close, back, shortcut]);

  const onKey = (key: KeypadKey) => {
    const r = keyPress(draft, key);
    if (r.outcome === "ok") {
      if (key === "clear") haptic("longPress");
      setDraft(r.draft);
      setAmountError(null);
      return;
    }
    haptic("reject");
    if (r.outcome === "max" && maxHelperOnce(SESSION)) {
      setHelper(ADD_COPY.maxHelper);
      setTimeout(() => setHelper(null), MAX_HELPER_MS);
    }
  };

  const onSave = async () => {
    if (saving) return;
    // Today is read now: a save after midnight is dated the new day.
    const now = deviceToday();
    const toSave = editing ? draft : withSaveDay(draft, today, now, ctx);
    // An edit whose original disappeared meanwhile is refused, never saved new.
    const target = editTarget(params.edit, original);
    if (!target.ok) {
      haptic("reject");
      setAmountError(target.message);
      return;
    }
    const r = buildSave(toSave, ctx, original);
    if (!r.ok) {
      haptic("reject");
      if (r.field === "to") setToError(r.message);
      else if (r.field === "name") setNameError(r.message);
      else setAmountError(r.message);
      return;
    }
    haptic("confirm");
    setSaving(true);
    const id = target.id ?? newId();
    const origin = addOrigin(navigation.getState() as NavState | undefined, {
      shortcut,
    });
    try {
      const { queuedOffline } = await saveTransaction(id, r.body);
      close();
      // R3: an edit has no snackbar and no undo; nor does it use up the
      // offline notice, which the next new operation then shows.
      if (editing) return;
      if (OFFLINE.saved(queuedOffline))
        snackbar.show({ message: ADD_COPY.savedOffline });
      else if (queuedOffline)
        return; // Later saves while offline are silent.
      else if (origin === "other") {
        const kind = r.body.type === "refund" ? "refund" : toSave.type;
        snackbar.show({
          message: ADD_COPY.saved[kind],
          action: {
            label: ADD_COPY.undo,
            onPress: () => settle(deleteTransaction(id)),
          },
        });
      }
    } catch (e) {
      setSaving(false);
      setAmountError(e instanceof Error ? e.message : String(e));
    }
  };

  // Paying from a pot: what each pot can still cover (with the queue), the
  // line under the amount, and an edit's pot locked once its repay is done.
  const accountsData = useAccounts();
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
  // An expense with no line may carry a name and an emoji; a line hides the
  // row and keeps them (the draft does), as does another type.
  const showsName =
    draft.type === "expense" && draft.lineId === null && !beforePocket;

  const accounts = accountOptions(data?.accounts ?? []);
  // An edit on an archived account still names it.
  const account =
    accounts.find((a) => a.id === draft.accountId) ??
    data?.accounts.find((a) => a.id === draft.accountId);
  const date = dateChoice(draft.date, today);
  const countsFor = effectiveCountsFor(draft, ctx);
  const ends = transferEnds(data?.accounts ?? [], data?.pots ?? []);

  const optionChips: OptionChip[] = [];
  if (!beforePocket) {
    if (draft.type !== "transfer" && account) {
      optionChips.push({
        key: "account",
        icon: "account_balance_wallet",
        label: account.name,
        spoken: spokenOption(ADD_COPY.account, account.name),
        onPress: () => setSheet("account"),
      });
    }
    optionChips.push({
      key: "date",
      icon: "calendar_today",
      label: date.label,
      spoken: spokenOption(ADD_COPY.date, date.spoken),
      onPress: () => setSheet("date"),
    });
    if (showCountsForChip(draft, ctx)) {
      optionChips.push({
        key: "counts-for",
        icon: "event_repeat",
        label: ADD_COPY.countsFor(countsFor),
        spoken: ADD_COPY.countsFor(countsFor),
        onPress: () => setSheet("options"),
      });
    }
    if (draft.type === "expense" && chosenPot) {
      const label = potChipLabel(chosenPot.name);
      optionChips.push({
        key: "pot",
        icon: "savings",
        label,
        spoken: label,
        onPress: () => setSheet(locked ? "options" : "pot"),
      });
    }
    if (draft.type === "expense" && draft.refund) {
      optionChips.push({
        key: "refund",
        icon: "undo",
        label: ADD_COPY.refund,
        spoken: ADD_COPY.refund,
        onPress: () => setSheet("options"),
      });
    }
    const description = draft.description.trim();
    optionChips.push({
      key: "description",
      icon: "notes",
      label: description || ADD_COPY.description,
      spoken: description
        ? spokenOption(ADD_COPY.description, description)
        : ADD_COPY.description,
      onPress: () => setSheet("options-description"),
    });
    const tags = tagsChipLabel(draft.tags);
    optionChips.push({
      key: "tags",
      icon: "sell",
      label: tags ?? ADD_COPY.tags,
      spoken: tags
        ? spokenOption(ADD_COPY.tags, draft.tags.join(", "))
        : ADD_COPY.tags,
      onPress: () => setSheet("options-tags"),
    });
  }

  const groupOf = (groupId: Id) => data?.groups.find((g) => g.id === groupId);
  const sections = data
    ? pickerSections({
        type: draft.type,
        refund: draft.refund,
        month,
        today,
        ctx: data,
        toPotId: draft.toPotId,
        query,
      })
    : [];
  const anyLine = data
    ? pickerSections({
        type: draft.type,
        refund: draft.refund,
        month,
        today,
        ctx: data,
        query: "",
      }).length > 0
    : true;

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
      <View style={styles.top}>
        <IconButton
          icon="close"
          label={ADD_COPY.close}
          onPress={() => {
            if (dirty) setDiscard(() => back);
            else close();
          }}
        />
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

      {/* At large text sizes (stacked types, two transfer ends) the middle
          outgrows the space above the keypad: it scrolls, still centered
          when it fits. */}
      <ScrollView
        ref={keyboard.ref}
        onScroll={keyboard.onScroll}
        scrollEventThrottle={16}
        style={styles.middle}
        contentContainerStyle={styles.middleContent}
        keyboardShouldPersistTaps="handled"
      >
        <AmountEntry
          text={draft.amount}
          prefill={draft.prefill}
          error={amountError}
          helper={helper}
          onPaste={(cents) => {
            if (cents === null || cents > 9_999_999) {
              haptic("reject");
              return;
            }
            const euros = Math.floor(cents / 100);
            const rest = cents % 100;
            const text =
              rest === 0
                ? String(euros)
                : `${euros},${String(rest).padStart(2, "0")}`;
            setDraft((d) => ({ ...d, amount: text, prefill: null }));
            setAmountError(null);
          }}
        />
        {potPayment ? (
          <View
            accessible
            accessibilityLabel={potPayment.spoken}
            accessibilityLiveRegion="polite"
            style={styles.potLine}
          >
            {chosenPot ? (
              <PotAvatar
                tone={potTone(
                  chosenPot.id,
                  data?.lines ?? [],
                  data?.groups ?? [],
                )}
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
              {potPayment.text}
            </Text>
          </View>
        ) : null}
        {draft.type === "transfer" && !beforePocket ? (
          <View style={styles.ends}>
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
          </View>
        ) : null}
        <LineChips
          chips={chips}
          selectedId={draft.lineId}
          groupOf={groupOf}
          showUnplanned={editing && original?.lineId != null}
          empty={!anyLine}
          transfer={draft.type === "transfer"}
          onSelect={pickChip}
          onOther={() => {
            setQuery("");
            setSheet("line");
          }}
        />
        {showsName ? (
          <View style={styles.name}>
            <NameRow
              name={draft.name}
              emoji={draft.emoji}
              onName={(t) => {
                setNameError(null);
                setDraft((d) => setName(d, t));
              }}
              onEmoji={() => setSheet("emoji")}
              errorText={nameError}
            />
          </View>
        ) : null}
        <View style={styles.options}>
          <OptionsRow chips={optionChips} />
        </View>
      </ScrollView>

      {keyboardUp ? null : (
        <Animated.View
          entering={keypadLeft.current ? KEYPAD_IN : undefined}
          exiting={KEYPAD_OUT}
        >
          <Keypad
            onKey={onKey}
            onSave={() => void onSave()}
            saveLabel={editing ? ADD_COPY.saveEdit : ADD_COPY.save}
            saving={saving}
            bottomInset={insets.bottom}
          />
        </Animated.View>
      )}

      {sheet === "line" ? (
        <LinePickerSheet
          sections={sections}
          query={query}
          onQuery={setQuery}
          selectedId={draft.lineId}
          onPick={pickChip}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "emoji" ? (
        <EmojiSheet
          selected={draft.emoji}
          onPick={(e) => setDraft((d) => setEmoji(d, e))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "account" ? (
        <AccountSheet
          accounts={accounts}
          selectedId={draft.accountId}
          onPick={(id) => setDraft((d) => setAccount(d, id))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "pot" ? (
        <PotSheet
          pots={potItems}
          selectedId={draft.paidFromPotId}
          onPick={(id) => setDraft((d) => setPot(d, id))}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "date" ? (
        <DateSheet
          value={draft.date}
          today={today}
          yesterday={addDays(today, -1)}
          onPick={(picked) =>
            setDraft((d) => pickDate(d, picked, today, ctx).draft)
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "options" ||
      sheet === "options-description" ||
      sheet === "options-tags" ? (
        <OptionsSheet
          description={draft.description}
          onDescription={(t) => setDraft((d) => setDescription(d, t))}
          tags={draft.tags}
          onTags={(t) => setDraft((d) => setTags(d, t))}
          recentTags={(data?.tags ?? []).map((t) => t.name)}
          refund={draft.type === "expense" ? draft.refund : null}
          onRefund={(on) => setDraft((d) => setRefund(d, on))}
          countsFor={countsFor}
          countsForChoices={countsForChoices(draft, ctx)}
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
            sheet === "options-description"
              ? "description"
              : sheet === "options-tags"
                ? "tags"
                : null
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Close stays at the top when the type's segments stack (large text).
  top: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: space[1],
    gap: space[2],
  },
  types: { flex: 1, paddingEnd: space[3] },
  middle: { flex: 1 },
  middleContent: { flexGrow: 1, justifyContent: "center" },
  ends: { paddingHorizontal: space[4], gap: space[2] },
  name: { marginTop: space[2] },
  options: { marginTop: space[2], marginBottom: space[3] },
  potLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
    marginBottom: space[2],
  },
  potLineText: { flexShrink: 1 },
});
