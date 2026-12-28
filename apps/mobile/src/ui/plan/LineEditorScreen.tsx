// Full-screen Plan editor. The pinned preview and the local command share
// one scope and the same month input. Choosing a suggestion edits only the draft.
import {
  addedToPlanMessage,
  budgetMonthOf,
  type Cents,
  capitalize,
  ERROR_MESSAGES,
  effectiveOverrides,
  formWithType,
  type Line,
  type LineOverride,
  type LineType,
  lineTypeOf,
  type MonthKey,
  monthClosedMessage,
  monthWords,
  newId,
  plannedIn,
  planOverrideAmount,
  previewPlan,
  spokenMoney,
  startingKind,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { keepMonthChanged } from "../discover/tried";
import { textStyle } from "../fonts";
import { openOperations } from "../home/line-routes";
import { Unfold } from "../objects/Unfold";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyText } from "../pocket/MoneyText";
import { useSharedMonth } from "../shared-month";
import { SUBSCRIPTIONS_ROUTE } from "../subscriptions/row-tap";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { InlineFields } from "../system/FieldFrame";
import { FormError } from "../system/FormError";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../system/OverflowMenu";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import {
  euros,
  KINDS,
  monthLabel,
  noteSaved,
  usePlanInput,
} from "./board-data";
import {
  PLAN_COPY as C,
  overrideRemoved,
  PLAN_SCREENS_COPY as PS,
} from "./copy";
import { createOrPatch } from "./create-or-patch";
import { useCreations } from "./creations";
import { editorLine, lineEditorKey } from "./editor-line";
import { editorMonth } from "./editor-month";
import {
  type AmountScope,
  changesSeveralMonths,
  dropsOverrides,
  overrideDefaultMonth,
  shownScope,
} from "./editor-scope";
import { writeThenLeave } from "./editor-writes";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { onceDrawn } from "./field-anchors";
import { invalidAnnouncement, invalidFields } from "./form-errors";
import { groupBands } from "./group-order";
import { InstalmentProgress } from "./InstalmentProgress";
import { instalmentViewOf } from "./instalments";
import { LineFields } from "./LineFields";
import {
  duplicateLineForm,
  emptyLineForm,
  formChanged,
  LINE_FIELD_ORDER,
  type LineErrors,
  type LineField,
  type LineFieldOrder,
  type LineForm,
  lineBody,
  lineFormFromLine,
  potLineForm,
  validateLineForm,
} from "./line-form";
import type { Undo } from "./local-api";
import { newLineGroup } from "./new-line-group";
import { OverrideSheet } from "./OverrideSheet";
import { overrideOffered } from "./override-sheet";
import {
  DayPicker,
  EditorAmount,
  EditorTray,
  LineMeaning,
  MoreOptions,
} from "./PlanEditorParts";
import {
  buildPlanContext,
  monthBounds,
  planContextOf,
  planSourceFrom,
  planView,
  rulesOrDefault,
} from "./plan-data";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";
import { localApi as api, usePlanBundle, usePocketData } from "./pocket-store";
import { onceForm, purchasePrefill } from "./purchase-prefill";
import { offersSetAside } from "./set-aside-form";
import { backFromEditor, useEditorExit } from "./use-editor-exit";
import { useLineActions } from "./use-line-actions";
import { usePlanUndo } from "./use-plan-undo";
import { writeErrorMessage } from "./useOnline";

/** The store shows a write at once: nothing to fetch once the editor has gone. */
const refreshBehind = () => Promise.resolve();

/**
 * Whether _Plus d’options_ hides this field (`LineFields`' places): a new
 * line has its name above them, and only a saving has its group inside.
 */
const inOptions = (
  field: LineField,
  order: LineFieldOrder,
  kind: LineForm["kind"],
): boolean =>
  field === "endMonth" ||
  (field === "name" && order === "existing") ||
  (field === "groupId" && kind === "savings");

/** `/plan/line/[id]`, `/plan/line/new?group=<id>`. */
export function LineEditorScreen({
  id,
  groupId,
  kind,
  savingsPot,
  proposed,
  scope,
  from,
  rename,
  month,
}: {
  id: string;
  groupId?: string;
  kind?: LineType;
  savingsPot?: string;
  proposed?: Cents;
  /** `month`: a changed amount is for the month shown, unless told otherwise. */
  scope?: AmountScope;
  /** _Dupliquer_: the line a new one is filled from. */
  from?: string;
  /** _Renommer_: opens on _Nom_. */
  rename?: boolean;
  /** The month to edit, when it is not the one Plan and Activité show. */
  month?: MonthKey;
}) {
  const { data } = usePocketData(deviceToday());
  // The last row seen: a delete refreshes the cache before the editor leaves,
  // and the editor must still be there to leave (editor-line.ts).
  const [lastSeen, setLastSeen] = useState<Line | null>(null);
  const line =
    id === "new" || !data ? null : editorLine(id, data.lines, lastSeen);
  if (line && line !== lastSeen) setLastSeen(line);
  if (!data) return <Screen onBack={backFromEditor} navIcon="close" />;
  if (id !== "new" && !line)
    return (
      <Screen onBack={backFromEditor} navIcon="close">
        <EmptyState icon="search_off" title={ERROR_MESSAGES.not_found} />
      </Screen>
    );
  return (
    <LineEditor
      key={lineEditorKey(line)}
      data={data}
      line={line}
      groupId={groupId}
      kind={kind}
      savingsPot={savingsPot}
      proposed={proposed}
      firstScope={proposed === 0 ? "month" : (scope ?? "all")}
      from={from}
      rename={rename}
      asked={month}
    />
  );
}

function initialForm(
  data: LocalData,
  line: Line | null,
  groupId: string | undefined,
  month: MonthKey,
  kind?: LineType,
  from?: string,
): LineForm {
  if (line) {
    // A split has no month scope. Its field edits the regular rate, while
    // the sentence and expanded exceptions show the actual payments.
    if (line.instalmentCount) return lineFormFromLine(line);
    const override = data.overrides.find(
      (o) => o.lineId === line.id && o.month === month,
    );
    return {
      ...lineFormFromLine(line),
      amount:
        line.frequency === "monthly" && override
          ? override.amount
          : line.amount,
    };
  }
  const band = kind === "undated" ? "spending" : kind;
  const preferred = band
    ? groupBands(data).find((b) => b.kind === band)?.groups[0]?.id
    : undefined;
  const group = newLineGroup(data.groups, groupId ?? preferred);
  const copied = from ? data.lines.find((l) => l.id === from) : undefined;
  if (copied)
    return {
      ...duplicateLineForm(copied, month),
      groupId: group?.id ?? copied.groupId,
    };
  const base = emptyLineForm({
    groupId: group?.id ?? "",
    ...startingKind(group ?? { name: "" }),
    startMonth: month,
    defaultAccountId: data.settings.defaultAccountId,
  });
  const firstPot = data.pots.find((p) => p.archivedAt === null);
  return {
    ...base,
    ...(kind
      ? formWithType(base, kind, firstPot?.id ?? null, { isNew: true })
      : {}),
    dueDay: String(data.rules.at(-1)?.startDay ?? 1),
  };
}

function LineEditor({
  data,
  line,
  groupId,
  kind,
  savingsPot,
  proposed,
  firstScope,
  from,
  rename,
  asked,
}: {
  data: LocalData;
  line: Line | null;
  groupId?: string;
  kind?: LineType;
  savingsPot?: string;
  proposed?: Cents;
  firstScope: AmountScope;
  from?: string;
  rename?: boolean;
  asked?: MonthKey;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const snackbar = useSnackbar();
  const { done } = usePlanUndo();
  const today = deviceToday();
  const rules = rulesOrDefault(data.rules, today);
  const bounds = monthBounds(data.rules, today);
  const current = budgetMonthOf(today, rules);
  const [shared] = useSharedMonth();
  const picked = asked ?? shared;
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : current;
  const isClosed = (m: MonthKey) =>
    data.closes.some((c) => c.month === m && c.reopenedAt === null);
  const closed = isClosed(month);
  // The month as Plan reads it (P10, P4): `planBundle` from the store.
  const bundle = usePlanBundle(today, month);
  // Built from the data and the month, not the form: once per change of
  // those, never on a keystroke.
  const shownLineId = line?.id ?? null;
  const shownMonth = useMemo(() => {
    if (shownLineId === null) return null;
    const ctx = bundle
      ? planContextOf(bundle, data.transactions)
      : buildPlanContext(planSourceFrom(data), today);
    return editorMonth(planView(month, ctx), shownLineId, ctx);
  }, [bundle, data, today, month, shownLineId]);
  const order = line ? "existing" : "new";

  // A purchase tested from Home (_Ajouter au plan_): its price and its month.
  const [bought] = useState(() =>
    line || savingsPot ? null : purchasePrefill.get("once"),
  );
  useEffect(() => purchasePrefill.done, []);
  // _Dupliquer_ starts from the month shown, never in the past.
  const startMonth = from ? ([month, current].sort()[1] ?? current) : month;
  const [start, setStart] = useState(() =>
    bought
      ? onceForm(bought)
      : ((!line && savingsPot
          ? potLineForm(
              data,
              savingsPot,
              current,
              data.settings.defaultAccountId,
            )
          : null) ?? initialForm(data, line, groupId, startMonth, kind, from)),
  );
  const [form, setForm] = useState(() =>
    line && proposed !== undefined ? { ...start, amount: proposed } : start,
  );
  const [errors, setErrors] = useState<LineErrors>({});
  const scrollRef = useRef<ScrollViewInstance>(null);
  const anchors = useFieldAnchors(scrollRef);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  /** _Plus d’options_, and who opened it: a save or _Renommer_ goes to its field itself. */
  const [opened, setOpened] = useState<"tap" | "save" | "rename" | null>(
    rename && line ? "rename" : null,
  );
  const moreOpen = opened !== null;
  const onMoreOpen = (open: boolean) => setOpened(open ? "tap" : null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** _Changer pour un mois_, on this month. */
  const [overrideMonth, setOverrideMonth] = useState<MonthKey | null>(null);
  // A new line's id, chosen once: a second press after a lost answer patches it.
  const [newLineId] = useState(newId);
  // The month whose override is being deleted: its button is off meanwhile.
  const [removing, setRemoving] = useState<MonthKey | null>(null);
  const show = form.frequency === "once" ? form.onceMonth : month;
  const input = usePlanInput(data.rules, today, show);
  const recurring =
    line &&
    !line.instalmentCount &&
    (line.frequency === "monthly" || line.frequency === "weekly");
  const [scope, setScope] = useState<AmountScope>(firstScope);
  const scopeShown =
    !!recurring &&
    !closed &&
    // As on web: no _[Mois] seulement_ for a month the line isn't planned in.
    !!input &&
    plannedIn(line, month, input) &&
    shownScope("all", start, form) !== null &&
    form.amount !== null;
  const monthOnly = scopeShown && (scope === "month" || form.amount === 0);
  const dirty = formChanged(start, form);
  const {
    canEdit,
    saving,
    startSave,
    failedSave,
    leave,
    close,
    discard,
    keep,
  } = useEditorExit(dirty);
  const readOnly = saving;
  // An untouched line shows what the store has: a month skipped or money moved
  // from its menu, their _Annuler_, another device's change.
  const stored = useMemo(
    () => (line ? initialForm(data, line, undefined, month) : null),
    [data, line, month],
  );
  if (stored && !dirty && !saving && formChanged(start, stored)) {
    setStart(stored);
    setForm(stored);
  }
  const resetDraft = () => {
    setForm(start);
    setErrors({});
    setSubmitted(false);
    setFormError(null);
    setScope(firstScope);
  };
  // A write from the menu, or its _Annuler_, while the draft has changes.
  const [asking, setAsking] = useState<(() => void) | null>(null);
  const draftHeld = useRef(false);
  useEffect(() => {
    draftHeld.current = dirty;
    // Gone, there is no draft to ask about.
    return () => {
      draftHeld.current = false;
    };
  }, [dirty]);
  const creations = useCreations();
  const nameInput = useRef<TextInputInstance>(null);
  const goRename = () => {
    if (!moreOpen) setOpened("rename");
    // Closed, the field takes the focus as it comes.
    else nameInput.current?.focus();
  };
  // The local store publishes each write. A separate list of our edits
  // would hide a later change received from another device.
  const overrides = line
    ? effectiveOverrides(line, input ?? { ...data, rules })
    : [];
  const dropped = dropsOverrides(start, form);
  const shownOverrides = dropped ? [] : overrides;
  const instalment = line ? instalmentViewOf(line, data, today, "full") : null;
  const instalmentGroup = line
    ? data.groups.find((g) => g.id === line.groupId)
    : undefined;

  const update = (patch: Partial<LineForm>) => {
    if (readOnly) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (submitted) {
      const result = validateLineForm(next, order);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const unchanged = !!line && form.amount === start.amount;
  // An existing override may supply the displayed amount. Editing a name
  // must never copy that override into the base monthly rate.
  const persisted = unchanged ? { ...form, amount: line.amount } : form;
  const draft = {
    archivedAt: null,
    sortOrder: 0,
    id: newLineId,
    ...line,
    ...lineBody({ ...persisted, amount: persisted.amount ?? 0 }),
  } as Line;
  const validDay = !form.dueDay || /^(?:[1-9]|[12]\d|3[01])$/.test(form.dueDay);
  // A base-rate patch keeps every individual payment, including an
  // exception whose old storage key happens to be the selected month.
  const preserveOverride = unchanged || !!line?.instalmentCount;
  const preview =
    input && validDay
      ? previewPlan(input, draft, monthOnly, preserveOverride)
      : null;
  const groupLabel = (group: { name: string; id: string }) => {
    const count = data.lines.filter(
      (l) => l.groupId === group.id && !l.archivedAt,
    ).length;
    return group.id === form.groupId && count > 1 && preview
      ? `${group.name}, ${euros(preview.groupTotal)}`
      : group.name;
  };

  const save = async () => {
    if (!canEdit()) return;
    setFormError(null);
    const zero = monthOnly && form.amount === 0;
    if (zero && formChanged(start, { ...form, amount: start.amount })) {
      haptic("reject");
      setFormError(PS.zeroMonthFirst);
      return;
    }
    const result = validateLineForm(zero ? start : persisted, order);
    setSubmitted(true);
    if (!result.ok) {
      haptic("reject");
      setErrors(result.errors);
      const wrong = invalidFields(LINE_FIELD_ORDER[order], result.errors);
      const opens =
        !moreOpen && wrong.some((field) => inOptions(field, order, form.kind));
      if (opens) setOpened("save");
      const said = invalidAnnouncement(wrong.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      // Once the messages (and _Plus d’options_) have rendered: the first
      // field to fix comes into view and takes focus (R14).
      const first = wrong[0];
      if (first) onceDrawn(() => anchors.reveal(first), opens);
      return;
    }
    setErrors({});
    startSave();
    const write = async () => {
      let undo: Undo | undefined;
      if (line) {
        if (zero && input)
          await api.lineOverridesPut({
            params: { id: line.id, month },
            body: { amount: planOverrideAmount(input, draft) as Cents },
          });
        else {
          const scoped = scopeShown
            ? { scope: { month, only: monthOnly } }
            : null;
          // Several months can't be put back by hand: Annuler does (PL-49).
          if (changesSeveralMonths(start, form, monthOnly))
            undo = await api.undoably<"line.patch">({
              type: "line.patch",
              id: line.id,
              body: result.body,
              ...scoped,
            });
          else
            await api.linesPatch({
              params: { id: line.id },
              body: result.body,
              ...scoped,
            });
          if (scoped && monthOnly) keepMonthChanged(form.amount ?? 0);
        }
      } else {
        const body = result.body;
        const lineId = newLineId;
        await createOrPatch({
          id: lineId,
          list: async () => (await api.linesList()).lines,
          create: () => api.linesCreate({ body: { ...body, id: lineId } }),
          patch: () => api.linesPatch({ params: { id: lineId }, body }),
        });
      }
      noteSaved(line?.id ?? newLineId);
      haptic("confirm");
      return undo;
    };
    try {
      // Closes on the write (~50 ms); Plan catches up when the refresh lands.
      // Saved, the editor leaves as it is, every field still off: `leave`
      // turns the guard off itself, and resetting the form or `saving` here
      // re-rendered it for a frame or two (fields on, the scope's radios
      // over _Fréquence_) before the pop.
      let undo: Undo | undefined;
      await writeThenLeave(
        async () => {
          undo = await write();
        },
        leave,
        refreshBehind,
      );
      if (undo) done(M.planEdited, undo);
      if (bought)
        snackbar.show({
          message: addedToPlanMessage(
            // The month saved, whichever the form was opened on.
            form.frequency === "once" ? form.onceMonth : form.startMonth,
            current,
          ),
          action: {
            label: C.undo,
            onPress: () => {
              api
                .linesDelete({ params: { id: newLineId } })
                .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
            },
          },
        });
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
      failedSave();
    }
  };

  // A one-off is in its own month, whichever Plan shows.
  const at = start.frequency === "once" ? start.onceMonth : month;
  const actions = useLineActions({
    data,
    today,
    month: at,
    input: show === at ? input : null,
    leaving: (work) => writeThenLeave(work, leave, refreshBehind),
    unlessDirty: (work) => {
      if (draftHeld.current) setAsking(() => work);
      else work();
    },
    rename: goRename,
  });

  const removeOverride = async (target: Line, o: LineOverride) => {
    if (!canEdit() || removing || isClosed(o.month)) return;
    setRemoving(o.month);
    try {
      await api.lineOverridesDelete({
        params: { id: target.id, month: o.month },
        requireOpen: true,
        expected: o,
      });
      snackbar.show({
        message: overrideRemoved(monthWords(o.month, current)),
        action: {
          label: C.undo,
          onPress: () => {
            api
              .lineOverridesPut({
                params: { id: target.id, month: o.month },
                body: { amount: o.amount },
                requireOpen: true,
                expected: null,
              })
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      haptic("reject");
      snackbar.show({ message: writeErrorMessage(error) });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <View style={styles.screen}>
      <Screen
        title={line?.name ?? KINDS[lineTypeOf(form)].title}
        onBack={close}
        navIcon="back"
        actions={
          line ? (
            <IconButton
              icon="more_vert"
              label={C.moreActions}
              onPress={() => setMenuOpen(true)}
            />
          ) : null
        }
      >
        <ScreenScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          onScrollY={anchors.onScrollY}
        >
          <Arrival>
            {closed ? (
              <Arrive index={0}>
                <FormError message={monthClosedMessage(month)} icon="error" />
              </Arrive>
            ) : null}
            <FormError
              message={formError}
              gap={styles.content.gap}
              onRetry={() => void save()}
            />
            <Arrive index={1} style={styles.fields}>
              <FieldAnchors registry={anchors.registry}>
                <InlineFields value={true}>
                  <LineFields
                    order={order}
                    form={form}
                    update={update}
                    errors={errors}
                    readOnly={readOnly}
                    groups={data.groups.filter((g) => g.archivedAt === null)}
                    accounts={data.accounts}
                    pots={data.pots}
                    current={current}
                    moreOpen={moreOpen}
                    openedBySave={opened !== "tap"}
                    onMoreOpen={onMoreOpen}
                    // A new line opens on its first empty field (SY-85).
                    focusFirst={
                      line
                        ? opened === "rename"
                          ? "name"
                          : undefined
                        : start.amount === null
                          ? "amount"
                          : start.name === ""
                            ? "name"
                            : undefined
                    }
                    onNewGroup={creations.group}
                    onNewPot={creations.pot}
                    onNewAccount={creations.account}
                    onShowSubscriptions={() =>
                      router.dismissTo(SUBSCRIPTIONS_ROUTE)
                    }
                    editor={{
                      placeholder: KINDS[lineTypeOf(form)].placeholder,
                      groupLabel,
                      nameRef: nameInput,
                      amount: (chained) => (
                        <EditorAmount
                          {...chained}
                          steps={!!line}
                          disabled={readOnly}
                          value={form.amount}
                          allowZero={
                            !!recurring &&
                            !closed &&
                            form.frequency === line?.frequency
                          }
                          onChange={(amount, amountError) =>
                            update({ amount, amountError })
                          }
                          error={errors.amount}
                        />
                      ),
                      day: (
                        <FieldAnchor name="dueDay">
                          <DayPicker
                            label={
                              form.kind === "income"
                                ? C.receivedOn
                                : form.kind === "savings"
                                  ? C.paidOn
                                  : C.debitedOn
                            }
                            value={form.dueDay}
                            disabled={readOnly}
                            onChange={(dueDay) => update({ dueDay })}
                            error={errors.dueDay}
                          />
                        </FieldAnchor>
                      ),
                      more: <MoreOptions open={moreOpen} onOpen={onMoreOpen} />,
                    }}
                    afterAmount={
                      <>
                        {input && preview ? (
                          <LineMeaning
                            loanBalance={
                              data.accounts.find(
                                (a) => a.id === draft.loanAccountId,
                              )?.balance
                            }
                            input={input}
                            line={draft}
                            today={today}
                            amount={form.amount ?? 0}
                            planned={preview.amount}
                            carried={shownMonth?.monthAmount?.carried ?? 0}
                            only={monthOnly}
                            disabled={readOnly}
                            onSet={(amount) =>
                              update({ amount, amountError: null })
                            }
                            onMonth={
                              line
                                ? (m) => openOperations(line.id, m)
                                : undefined
                            }
                          />
                        ) : null}
                        {instalment && instalmentGroup ? (
                          <InstalmentProgress
                            view={instalment}
                            current={current}
                            onPayment={(m) =>
                              line && openOperations(line.id, m)
                            }
                            accent={theme.group(instalmentGroup.color).accent}
                          />
                        ) : null}
                      </>
                    }
                  />
                </InlineFields>
              </FieldAnchors>
            </Arrive>
            {line && offersSetAside(line, current) ? (
              <Arrive index={2} style={styles.textButton}>
                <Button
                  variant="text"
                  icon="savings"
                  label={C.setAsideEachMonth}
                  onPress={() =>
                    router.push({
                      pathname: "/plan/set-aside/new",
                      params: { bill: line.id },
                    })
                  }
                />
              </Arrive>
            ) : null}
            {line ? (
              <Unfold open={moreOpen} gap={styles.content.gap}>
                <View style={styles.overrides}>
                  <RowMotion
                    scope={line.id}
                    gap={styles.overrides.gap}
                    // Another frequency drops them all: the person's own doing.
                    own={dropped || undefined}
                  >
                    {shownOverrides.map((o) => (
                      <View key={o.month} style={styles.overrideRow}>
                        <RingPressable
                          accessibilityRole="button"
                          accessibilityLabel={`${capitalize(monthWords(o.month, current))}, ${spokenMoney(o.amount, { planned: true })}`}
                          disabled={readOnly || isClosed(o.month)}
                          ring={{ radius: corner.small }}
                          onPress={() => setOverrideMonth(o.month)}
                          style={styles.override}
                        >
                          <Text
                            style={[
                              textStyle("bodyLarge"),
                              styles.overrideMonth,
                              { color: colors.onSurface },
                            ]}
                          >
                            {capitalize(monthWords(o.month, current))}
                          </Text>
                          <MoneyText
                            cents={o.amount}
                            kind="planned"
                            sign={
                              line.frequency === "weekly" ? "ledger" : undefined
                            }
                          />
                        </RingPressable>
                        <IconButton
                          icon="delete"
                          label={
                            isClosed(o.month)
                              ? monthClosedMessage(o.month)
                              : C.remove
                          }
                          disabled={
                            readOnly || removing !== null || isClosed(o.month)
                          }
                          onPress={() => void removeOverride(line, o)}
                        />
                      </View>
                    ))}
                  </RowMotion>
                  {/* Only when the line plans one of the sheet's months. */}
                  {overrideOffered(
                    today,
                    { rules, accounts: data.accounts },
                    data.closes,
                    line,
                  ) ? (
                    <View style={styles.textButton}>
                      <Button
                        variant="text"
                        icon="edit_calendar"
                        label={C.changeForMonth}
                        onPress={() =>
                          setOverrideMonth(overrideDefaultMonth(month, current))
                        }
                      />
                    </View>
                  ) : null}
                </View>
              </Unfold>
            ) : null}
          </Arrival>
        </ScreenScrollView>
        {dirty || !line ? (
          <EditorTray
            month={show}
            margin={
              form.amount !== null && preview ? preview.pocket.margin : null
            }
            add={!line}
            saving={saving}
            onSave={() => void save()}
            onCancel={() => {
              if (!canEdit()) return;
              if (!line) {
                leave();
                return;
              }
              resetDraft();
            }}
            scope={
              scopeShown ? (
                <SegmentedButtons<AmountScope>
                  value={monthOnly ? "month" : "all"}
                  disabled={readOnly || form.amount === 0}
                  options={[
                    { value: "all", label: `Dès ${monthLabel(month)}` },
                    {
                      value: "month",
                      label: `${capitalize(monthLabel(month))} seulement`,
                    },
                  ]}
                  onChange={setScope}
                />
              ) : null
            }
          />
        ) : null}
      </Screen>
      {line && menuOpen ? (
        <OverflowMenu
          open
          onClose={() => setMenuOpen(false)}
          anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
          groups={actions.menu(line)}
        />
      ) : null}
      {actions.dialogs}
      {line && overrideMonth ? (
        <OverrideSheet
          line={line}
          month={overrideMonth}
          current={current}
          onClose={() => setOverrideMonth(null)}
          onSave={async (m: MonthKey, amount: Cents) => {
            await api.lineOverridesPut({
              params: { id: line.id, month: m },
              body: { amount },
              requireOpen: true,
              expected: overrides.find((o) => o.month === m) ?? null,
            });
            keepMonthChanged(amount);
          }}
        />
      ) : null}
      {asking ? (
        <DiscardDialog
          onDiscard={() => {
            resetDraft();
            setAsking(null);
            asking();
          }}
          onKeep={() => setAsking(null)}
        />
      ) : null}
      {discard ? <DiscardDialog onDiscard={discard} onKeep={keep} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[4],
  },
  // `LineFields` gives its parts apart: the content's gap between them.
  fields: { gap: space[4] },
  overrides: { gap: space[1], marginTop: space[4] },
  overrideRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2],
  },
  override: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2],
  },
  overrideMonth: { flex: 1 },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
