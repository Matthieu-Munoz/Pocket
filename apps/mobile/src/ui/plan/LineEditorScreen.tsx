// The line editor on Android (plan.md § Line editor): a pushed full screen
// with `close`, the line's name (or _Nouvelle ligne_) and `more_vert`
// (_Archiver la ligne_, the _Groupe_ section when the line is its group's
// only row, then _Supprimer la ligne_ last, in `error`: `lineMenu`, which a
// one-line group's long-press on Plan opens too); the live schedule summary,
// naming the month's amount when a carry or an override changes it (audit
// P10: the month read as Plan reads it); the fields, an existing line's
// amount first (P11); for an edited line the scope of a
// changed amount (patterns § Editing plan amounts from a month) and
// _Montants différents_ with _Changer pour un mois_; _Enregistrer_ pinned at
// the bottom. Writes are commands on the local store (local-first plan, Task
// RMP1): they work offline, the editor leaves as soon as the store has the
// write, and Plan shows it at once (`leaveGate`). A month's amount set or
// deleted shows in _Montants différents_ at once. An instalment line
// shows its full progress under the summary; a non-monthly bill not yet
// paid from a pot offers _Mettre de côté chaque mois_ (the set-aside form,
// started from it).
import {
  addedToPlanMessage,
  budgetMonthOf,
  type Cents,
  capitalize,
  ERROR_MESSAGES,
  editorSummary,
  type Line,
  type LineOverride,
  type MonthKey,
  monthClosedMessage,
  monthWords,
  newId,
  startingKind,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { DiscardDialog } from "../add/sheets";
import { textStyle } from "../fonts";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyText } from "../pocket/MoneyText";
import { useSharedMonth } from "../shared-month";
import { subscriptionsRoute } from "../subscriptions/row-tap";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { RadioGroup } from "../system/RadioGroup";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { PLAN_COPY as C, overrideRemoved } from "./copy";
import { createOrPatch } from "./create-or-patch";
import { editorLine, lineEditorKey } from "./editor-line";
import { editorMonth, sameMonthAmount } from "./editor-month";
import {
  type AmountScope,
  amountScopeDefault,
  dropsOverrides,
  monthScopeSummary,
  overrideAmountLabel,
  overrideDefaultMonth,
  scopedSave,
  shownScope,
} from "./editor-scope";
import {
  leaveGate,
  type OverrideEdit,
  overridesWithEdits,
  writeThenLeave,
} from "./editor-writes";
import { FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { FormError } from "./FormError";
import { invalidAnnouncement, invalidFields } from "./form-errors";
import { InstalmentProgress } from "./InstalmentProgress";
import { instalmentViewOf } from "./instalments";
import { LineFields } from "./LineFields";
import {
  emptyLineForm,
  formChanged,
  LINE_FIELD_ORDER,
  type LineErrors,
  type LineForm,
  lineBody,
  lineFormFromLine,
  potLineForm,
  validateLineForm,
} from "./line-form";
import { newLineGroup } from "./new-line-group";
import { BAR_MENU_ANCHOR, OverflowMenu } from "./OverflowMenu";
import { OverrideSheet } from "./OverrideSheet";
import { overrideOffered } from "./override-sheet";
import { ConfirmDialog, DeleteDialog } from "./PlanDialogs";
import {
  countLineOperations,
  groupArchiveAsk,
  lineMenu,
  recreateLineBody,
} from "./plan-actions";
import { archiveGroupTitle } from "./plan-copy";
import {
  buildPlanContext,
  monthBounds,
  planContextOf,
  planSourceFrom,
  planView,
  rulesOrDefault,
} from "./plan-data";
import { localApi as api, usePlanBundle, usePocketData } from "./pocket-store";
import { onceForm, purchasePrefill } from "./purchase-prefill";
import { offersSetAside } from "./set-aside-form";
import { writeErrorMessage } from "./useOnline";

const SCOPE_OPTIONS: { value: AmountScope; label: string }[] = [
  { value: "month", label: C.thisMonthOnly },
  { value: "all", label: C.allMonths },
];

/** The store shows a write at once: nothing to fetch once the editor has gone. */
const refreshBehind = () => Promise.resolve();
const noop = () => {};

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

/** `/plan/line/[id]`, `/plan/line/new?group=<id>`. */
export function LineEditorScreen({
  id,
  groupId,
  savingsPot,
}: {
  id: string;
  groupId?: string;
  savingsPot?: string;
}) {
  const { data } = usePocketData(deviceToday());
  // The last row seen: a delete refreshes the cache before the editor leaves,
  // and the editor must still be there to leave (editor-line.ts).
  const [lastSeen, setLastSeen] = useState<Line | null>(null);
  const line =
    id === "new" || !data ? null : editorLine(id, data.lines, lastSeen);
  if (line && line !== lastSeen) setLastSeen(line);
  if (!data) return <Screen onBack={goBack} navIcon="close" />;
  if (id !== "new" && !line)
    return (
      <Screen onBack={goBack} navIcon="close">
        <EmptyState icon="search_off" title={ERROR_MESSAGES.not_found} />
      </Screen>
    );
  return (
    <LineEditor
      key={lineEditorKey(line)}
      data={data}
      line={line}
      groupId={groupId}
      savingsPot={savingsPot}
    />
  );
}

function initialForm(
  data: LocalData,
  line: Line | null,
  groupId: string | undefined,
  current: MonthKey,
): LineForm {
  if (line) return lineFormFromLine(line);
  const group = newLineGroup(data.groups, groupId);
  return emptyLineForm({
    groupId: group?.id ?? "",
    ...startingKind(group ?? { name: "" }),
    startMonth: current,
    defaultAccountId: data.settings.defaultAccountId,
  });
}

function LineEditor({
  data,
  line,
  groupId,
  savingsPot,
}: {
  data: LocalData;
  line: Line | null;
  groupId?: string;
  savingsPot?: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const snackbar = useSnackbar();
  const today = deviceToday();
  const rules = rulesOrDefault(data.rules, today);
  const bounds = monthBounds(data.rules, today);
  const current = budgetMonthOf(today, rules);
  const [picked] = useSharedMonth();
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : current;
  const closed = data.closes.some(
    (c) => c.month === month && c.reopenedAt === null,
  );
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
  const lineGroup = line
    ? data.groups.find((g) => g.id === line.groupId && g.archivedAt === null)
    : undefined;

  // A purchase tested from Home (_Ajouter au plan_): its price and its month.
  const [bought] = useState(() =>
    line || savingsPot ? null : purchasePrefill.get("once"),
  );
  useEffect(() => purchasePrefill.done, []);
  const [start] = useState(() =>
    bought
      ? onceForm(bought)
      : ((!line && savingsPot
          ? potLineForm(
              data,
              savingsPot,
              current,
              data.settings.defaultAccountId,
            )
          : null) ?? initialForm(data, line, groupId, current)),
  );
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<LineErrors>({});
  const scrollRef = useRef<ScrollViewInstance>(null);
  const anchors = useFieldAnchors(scrollRef);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState<number | null>(null);
  const [groupAsk, setGroupAsk] = useState<{
    name: string;
    lines: number;
  } | null>(null);
  // Left (saved, discarded, or closed with no change): the guard stays off.
  const [left, setLeft] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  // A new line's id, chosen once: a second press after a lost answer patches it.
  const [newLineId] = useState(newId);
  // Month overrides written from here, shown before the refresh brings them.
  const [overrideEdits, setOverrideEdits] = useState<OverrideEdit[]>([]);
  // The month whose override is being deleted: its button is off meanwhile.
  const [removing, setRemoving] = useState<MonthKey | null>(null);
  // The refresh after a write that closes the editor starts once it has gone.
  const [afterGone] = useState(leaveGate);
  useEffect(() => () => afterGone.gone(), [afterGone]);
  const offerScope = line
    ? amountScopeDefault({
        frequency: line.frequency,
        month,
        current,
        closed,
      })
    : null;
  const [scope, setScope] = useState<AmountScope | null>(offerScope);
  // Shown once the amount changes, hidden again if the schedule changes too:
  // then the amount is the line's, every month.
  const scopeShown =
    line !== null && shownScope(offerScope, start, form) !== null;
  const readOnly = saving;
  const dirty = formChanged(start, form);
  const overrides = line
    ? overridesWithEdits(line.id, data.overrides, overrideEdits)
    : [];
  const shownOverrides = dropsOverrides(start, form) ? [] : overrides;
  const instalment = line ? instalmentViewOf(line, data, today, "full") : null;
  const instalmentGroup = line
    ? data.groups.find((g) => g.id === line.groupId)
    : undefined;

  // Leaving with changes asks once (patterns § Leaving unsaved changes).
  const disablePrevention = usePreventRemove(dirty && !left, ({ repeat }) => {
    setDiscard(() => () => {
      setLeft(true);
      repeat();
    });
  });

  const update = (patch: Partial<LineForm>) => {
    if (readOnly) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (submitted) {
      const result = validateLineForm(next, order);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  // _Changer pour ce mois seulement_ writes one month: the sentence says so.
  const monthOnly = scopeShown && scope === "month";
  const summary =
    form.amount !== null && monthOnly && start.amount !== null
      ? monthScopeSummary(start.amount, form.amount, month, current)
      : form.amount !== null
        ? editorSummary(
            {
              ...lineBody(form),
              amount: form.amount,
              dueDay: Number.parseInt(form.dueDay, 10) || null,
            } as unknown as Parameters<typeof editorSummary>[0],
            { month, current, rules, accounts: data.accounts },
            sameMonthAmount(start, form)
              ? (shownMonth?.monthAmount ?? undefined)
              : undefined,
          )
        : null;

  // Leaves in the same tick: the guard is turned off at once
  // (`disablePrevention`), not after a re-render of the whole form.
  const leave = (then?: () => void) => {
    if (then) afterGone.arm(then);
    setLeft(true);
    disablePrevention();
    goBack();
  };
  const editOverride = (edit: OverrideEdit) =>
    setOverrideEdits((edits) => [...edits, edit]);

  const save = async () => {
    if (saving) return;
    setFormError(null);
    const result = validateLineForm(form, order);
    setSubmitted(true);
    if (!result.ok) {
      haptic("reject");
      setErrors(result.errors);
      const wrong = invalidFields(LINE_FIELD_ORDER[order], result.errors);
      if (wrong.includes("endMonth")) setMoreOpen(true);
      const said = invalidAnnouncement(wrong.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      // Once the messages (and _Plus d’options_) have rendered: the first
      // field to fix comes into view and takes focus (R14).
      const first = wrong[0];
      if (first) requestAnimationFrame(() => anchors.reveal(first));
      return;
    }
    setErrors({});
    setSaving(true);
    const write = async () => {
      if (line) {
        const split = scopedSave(start, form, scopeShown ? scope : null, month);
        if (split.patchLine)
          await api.linesPatch({ params: { id: line.id }, body: split.body });
        if (split.override)
          await api.lineOverridesPut({
            params: { id: line.id, month: split.override.month },
            body: { amount: split.override.amount },
          });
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
      haptic("confirm");
    };
    try {
      // Closes on the write (~50 ms); Plan catches up when the refresh lands.
      // Saved, the editor leaves as it is, every field still off: `leave`
      // turns the guard off itself, and resetting the form or `saving` here
      // re-rendered it for a frame or two (fields on, the scope's radios
      // over _Fréquence_) before the pop.
      await writeThenLeave(write, leave, refreshBehind);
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
      setFormError(writeErrorMessage(error));
      setSaving(false);
    }
  };

  const archive = async (target: Line) => {
    try {
      await writeThenLeave(
        () => api.linesArchive({ params: { id: target.id } }),
        leave,
        refreshBehind,
      );
      snackbar.show({
        message: C.lineArchived,
        action: {
          label: C.undo,
          onPress: () => {
            api.linesUnarchive({ params: { id: target.id } }).then(
              () => refreshBehind().catch(noop),
              (e) => snackbar.show({ message: writeErrorMessage(e) }),
            );
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };

  /** Without history: deleted with undo. With: only after the dialog, no undo. */
  const remove = async (target: Line, withUndo: boolean) => {
    const saved = overrides;
    try {
      await writeThenLeave(
        () => api.linesDelete({ params: { id: target.id } }),
        leave,
        refreshBehind,
      );
      if (!withUndo) return;
      snackbar.show({
        message: C.lineDeleted,
        action: {
          label: C.undo,
          onPress: () => {
            api
              .linesCreate({ body: recreateLineBody(target) })
              .then(() =>
                Promise.all(
                  saved.map((o) =>
                    api.lineOverridesPut({
                      params: { id: target.id, month: o.month },
                      body: { amount: o.amount },
                    }),
                  ),
                ),
              )
              .then(
                () => refreshBehind().catch(noop),
                (e) => snackbar.show({ message: writeErrorMessage(e) }),
              );
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };

  const askDelete = async (target: Line) => {
    try {
      const count = await countLineOperations(data.transactions, target.id);
      if (count === 0) await remove(target, true);
      else setDeleteAsk(count);
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };

  /** The group's _Archiver le groupe_ from the menu: its line goes with it. */
  const archiveGroup = async (groupId: string) => {
    try {
      await writeThenLeave(
        () => api.groupsArchive({ params: { id: groupId } }),
        leave,
        refreshBehind,
      );
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };

  const removeOverride = async (target: Line, o: LineOverride) => {
    if (removing) return;
    setRemoving(o.month);
    try {
      await api.lineOverridesDelete({
        params: { id: target.id, month: o.month },
      });
      // Gone from the list now; the cache follows when the refresh lands.
      editOverride({ month: o.month, override: null });
      void refreshBehind().catch(noop);
      snackbar.show({
        message: overrideRemoved(monthWords(o.month, current)),
        action: {
          label: C.undo,
          onPress: () => {
            api
              .lineOverridesPut({
                params: { id: target.id, month: o.month },
                body: { amount: o.amount },
              })
              .then(
                (back) => {
                  editOverride({ month: o.month, override: back });
                  return refreshBehind().catch(noop);
                },
                (e) => snackbar.show({ message: writeErrorMessage(e) }),
              );
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <View style={styles.screen}>
      <Screen
        title={line ? line.name : C.newLine}
        onBack={() => (dirty ? setDiscard(() => leave) : leave())}
        navIcon="close"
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
          {summary ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                textStyle("bodyLarge"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {summary}
            </Text>
          ) : null}
          {instalment && instalmentGroup ? (
            <InstalmentProgress
              view={instalment}
              accent={theme.group(instalmentGroup.color).accent}
            />
          ) : null}
          {closed ? (
            <FormError message={monthClosedMessage(month)} icon="error" />
          ) : null}
          <FormError message={formError} onRetry={() => void save()} />
          <FieldAnchors registry={anchors.registry}>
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
              onMoreOpen={setMoreOpen}
              onShowSubscriptions={() =>
                router.push(subscriptionsRoute(line?.id ?? null))
              }
              amountLabel={
                scopeShown && scope === "month"
                  ? overrideAmountLabel(month, current)
                  : undefined
              }
              afterAmount={
                scopeShown ? (
                  // No heading: the amount field right above names it, and
                  // patterns § Editing plan amounts from a month gives none.
                  <RadioGroup<AmountScope>
                    legend={C.amount}
                    legendHidden
                    disabled={readOnly}
                    options={SCOPE_OPTIONS}
                    value={scope}
                    onChange={(next) => {
                      if (!readOnly) setScope(next);
                    }}
                  />
                ) : null
              }
            />
          </FieldAnchors>
          {line && offersSetAside(line, current) ? (
            <View style={styles.textButton}>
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
            </View>
          ) : null}
          {line ? (
            <View style={styles.overrides}>
              <Text
                accessibilityRole="header"
                style={[textStyle("titleMedium"), { color: colors.onSurface }]}
              >
                {C.overrides}
              </Text>
              {shownOverrides.map((o) => (
                <View key={o.month} style={styles.overrideRow}>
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
                    sign={line.frequency === "weekly" ? "ledger" : undefined}
                  />
                  <IconButton
                    icon="delete"
                    label={C.remove}
                    disabled={removing === o.month}
                    onPress={() => void removeOverride(line, o)}
                  />
                </View>
              ))}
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
                    onPress={() => setOverrideOpen(true)}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </ScreenScrollView>
        <BottomBar>
          <Button
            variant="primary"
            label={C.save}
            fullWidth
            loading={saving}
            onPress={() => void save()}
          />
        </BottomBar>
      </Screen>
      {line ? (
        <OverflowMenu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
          groups={lineMenu({
            archiveLine: () => void archive(line),
            deleteLine: () => void askDelete(line),
            group:
              shownMonth?.onlyRow && lineGroup
                ? {
                    edit: () =>
                      router.push({
                        pathname: "/plan/group/[id]",
                        params: { id: lineGroup.id },
                      }),
                    move: shownMonth.groupMoves
                      ? () => router.push("/plan/groups")
                      : null,
                    archive: () => {
                      const ask = groupArchiveAsk(lineGroup, data.lines);
                      if (ask)
                        setGroupAsk({
                          name: ask.group.name,
                          lines: ask.lines,
                        });
                      else void archiveGroup(lineGroup.id);
                    },
                  }
                : null,
          })}
        />
      ) : null}
      {line && overrideOpen ? (
        <OverrideSheet
          line={line}
          month={overrideDefaultMonth(month, current)}
          current={current}
          onClose={() => setOverrideOpen(false)}
          onSave={async (m: MonthKey, amount: Cents) => {
            const stored = await api.lineOverridesPut({
              params: { id: line.id, month: m },
              body: { amount },
            });
            // In the list as the sheet closes; the cache follows.
            editOverride({ month: m, override: stored });
            void refreshBehind().catch(noop);
          }}
        />
      ) : null}
      {line && deleteAsk !== null ? (
        <DeleteDialog
          line={line}
          count={deleteAsk}
          onClose={() => setDeleteAsk(null)}
          onArchive={() => {
            setDeleteAsk(null);
            void archive(line);
          }}
          onDelete={() => {
            setDeleteAsk(null);
            void remove(line, false);
          }}
        />
      ) : null}
      {groupAsk && lineGroup ? (
        <ConfirmDialog
          title={archiveGroupTitle(groupAsk.name, groupAsk.lines)}
          confirm={C.archive}
          cancel={C.cancel}
          onConfirm={() => {
            setGroupAsk(null);
            void archiveGroup(lineGroup.id);
          }}
          onClose={() => setGroupAsk(null)}
        />
      ) : null}
      {discard ? (
        <DiscardDialog
          onDiscard={() => {
            const go = discard;
            setDiscard(null);
            go();
          }}
          onKeep={() => setDiscard(null)}
        />
      ) : null}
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
  overrides: { gap: space[1], marginTop: space[4] },
  overrideRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2],
  },
  overrideMonth: { flex: 1 },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
