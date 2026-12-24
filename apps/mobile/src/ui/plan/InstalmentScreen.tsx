import {
  addedToPlanMessage,
  addMonths,
  budgetMonthOf,
  capitalize,
  formatMonth,
  type Id,
  instalmentDraftCalendar,
  liveClose,
  type MonthKey,
  newId,
  planBoard,
  planPocket,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { Unfold } from "../objects/Unfold";
import { useSharedMonth } from "../shared-month";
import { AmountField } from "../system/AmountField";
import { InlineFields } from "../system/FieldFrame";
import { useFieldChain } from "../system/field-chain";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { Screen } from "../system/Screen";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { SelectField } from "../system/SelectField";
import { TextField } from "../system/TextField";
import { euros, monthLabel, noteSaved, usePlanInput } from "./board-data";
import { PLAN_COPY as C, PLAN_SCREENS_COPY as PS } from "./copy";
import { pickOrCreate, withNew } from "./create-option";
import { useCreations } from "./creations";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { onceDrawn } from "./field-anchors";
import { invalidAnnouncement } from "./form-errors";
import { groupBands } from "./group-order";
import {
  emptyInstalmentForm,
  type InstalmentErrors,
  type InstalmentForm,
  type InstalmentMode,
  instalmentChanged,
  instalmentFormPreview,
  setCount,
  setMode,
  setPayment,
  validateInstalment,
} from "./instalment-form";
import { monthOptionsKeeping } from "./line-form";
import type { Undo } from "./local-api";
import {
  DayPicker,
  EditorAmount,
  EditorTray,
  Meaning,
  MoreOptions,
} from "./PlanEditorParts";
import { PlanFormScreen, usePlanFormSave } from "./PlanFormScreen";
import { rulesOrDefault } from "./plan-data";
import { localApi as api, usePocketData } from "./pocket-store";
import { purchasePrefill, threeForm } from "./purchase-prefill";
import { usePlanUndo } from "./use-plan-undo";

const MODES = [
  { value: "count", label: C.countMode },
  { value: "payments", label: C.paymentsMode },
] as const;

export function InstalmentScreen() {
  const { data } = usePocketData(deviceToday());
  if (!data) return <Screen navIcon="close" />;
  return <InstalmentEditor data={data} />;
}

function InstalmentEditor({ data }: { data: LocalData }) {
  const today = deviceToday();
  const current = budgetMonthOf(today, rulesOrDefault(data.rules, today));
  const [picked] = useSharedMonth();
  const [more, setMore] = useState(false);
  const { done } = usePlanUndo();
  const creations = useCreations();
  // A purchase tested from Home (_En 3 fois_): its price, from this month.
  const [bought] = useState(() => purchasePrefill.get("three"));
  useEffect(() => purchasePrefill.done, []);
  const [start] = useState(() => {
    const empty = emptyInstalmentForm({
      current,
      defaultAccountId: data.settings.defaultAccountId,
    });
    empty.firstMonth = picked ?? current;
    empty.count = "3";
    empty.dueDay = String(data.rules.at(-1)?.startDay ?? 1);
    empty.groupId =
      data.groups.find((g) => !g.archivedAt && g.name === "Prêts")?.id ??
      groupBands(data).find((b) => b.kind === "bill")?.groups[0]?.id ??
      null;
    return bought ? threeForm(empty, bought) : empty;
  });
  const [form, setForm] = useState<InstalmentForm>(start);
  const [errors, setErrors] = useState<InstalmentErrors>({});
  const [submitted, setSubmitted] = useState(false);
  // Chosen once: a second press after a lost answer finds the same line.
  const [lineId] = useState(newId);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const anchors = useFieldAnchors(scrollRef);
  const save = usePlanFormSave(instalmentChanged(start, form));
  const readOnly = save.saving;
  const each = form.mode === "payments";
  const typedCount = more || Number(form.count) > 12;
  const field = useFieldChain<"total" | "name" | "count" | `payment${number}`>([
    "total",
    "name",
    typedCount && "count",
    ...form.payments.map((_, i) => more && each && (`payment${i}` as const)),
  ]);

  const update = (next: InstalmentForm) => {
    if (readOnly) return;
    setForm(next);
    if (submitted) {
      const result = validateInstalment(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const onSave = () => {
    if (save.saving) return;
    const result = validateInstalment(form);
    setSubmitted(true);
    if (!result.ok) {
      const opens =
        !more && !!(result.errors.paymentAt || result.errors.payments);
      if (opens) setMore(true);
      haptic("reject");
      setErrors(result.errors);
      const said = invalidAnnouncement(result.fields.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      const first = result.fields[0];
      if (first) onceDrawn(() => anchors.reveal(first), opens);
      return;
    }
    setErrors({});
    let undo: Undo | undefined;
    const write = async () => {
      undo = await api.undoably({
        type: "instalment.create",
        body: { ...result.body, id: lineId },
      });
      noteSaved(lineId);
      haptic("confirm");
    };
    void save.run(write).then(() => {
      if (undo) done(addedToPlanMessage(form.firstMonth, current), undo);
    });
  };

  const groups = data.groups
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const accounts = data.accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );
  const months = monthOptionsKeeping(current, 12, 24, [form.firstMonth]);
  const input = usePlanInput(data.rules, today, form.firstMonth);
  const { months: paymentMonths, firstCounts } = instalmentDraftCalendar(
    form,
    input ?? null,
  );
  const preview = instalmentFormPreview(form, paymentMonths);
  const groupTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const section of input ? planBoard(input, today).sections : [])
      for (const cluster of section.clusters)
        if (cluster.rows.length > 1)
          totals.set(cluster.group.id, cluster.total);
    return totals;
  }, [input, today]);
  const payments = preview ? setMode(form, "payments").payments : [];
  const first = payments[0];
  const last = payments.at(-1);
  // A scheduled payment still exists in a closed month, but the margin
  // comes from its snapshot. A reopened month uses the live schedule again.
  const margin =
    input && first != null
      ? planPocket(input).margin -
        (firstCounts && !liveClose(input.closes, input.month)?.snapshot
          ? first
          : 0)
      : null;
  const through = monthLabel(
    paymentMonths.at(-1) ?? addMonths(form.firstMonth, payments.length - 1),
  );
  const meaning =
    first && last && form.mode === "count"
      ? PS.totalIn(
          payments.length,
          euros(first),
          first === last ? null : euros(last),
          through,
        )
      : (preview ?? PS.total);
  return (
    <PlanFormScreen
      title={PS.instalmentPurchase}
      form={save}
      scrollRef={scrollRef}
      onScrollY={anchors.onScrollY}
      onSave={onSave}
      tray={(cancel) => (
        <EditorTray
          month={form.firstMonth}
          margin={margin}
          add
          saving={save.saving}
          onSave={onSave}
          onCancel={cancel}
        />
      )}
    >
      <FieldAnchors registry={anchors.registry}>
        <View>
          <InlineFields value={true}>
            <EditorAmount
              field="total"
              autoFocus={start.total === null}
              onNext={field("total").onNext}
              label={C.totalAmount}
              value={form.total}
              disabled={readOnly || each}
              error={errors.total}
              onChange={(total, totalError) =>
                update({ ...form, total, totalError })
              }
            />
            <Meaning>{meaning}</Meaning>
            <FieldAnchor name="name">
              <TextField
                {...field("name")}
                // A purchase tried from Home comes with its price.
                autoFocus={start.total !== null && start.name === ""}
                label={C.name}
                placeholder={PS.instalmentPlaceholder}
                value={form.name}
                disabled={readOnly}
                errorText={errors.name ?? null}
                onChangeText={(name) => update({ ...form, name })}
              />
            </FieldAnchor>
            <FieldAnchor name="count">
              {typedCount ? (
                <TextField
                  {...field("count")}
                  label={C.countMode}
                  value={form.count}
                  keyboardType="number-pad"
                  maxLength={3}
                  disabled={readOnly}
                  errorText={errors.count}
                  onChangeText={(count) => update(setCount(form, count))}
                />
              ) : (
                <SelectField
                  label={PS.paidIn}
                  value={form.count}
                  options={Array.from({ length: 11 }, (_, i) => ({
                    value: String(i + 2),
                    label: `${i + 2} fois`,
                  }))}
                  disabled={readOnly}
                  errorText={errors.count}
                  onChange={(count) => update(setCount(form, count))}
                />
              )}
            </FieldAnchor>
            <FieldAnchor name="firstMonth">
              <SelectField<MonthKey>
                monthAnchor={current}
                label={PS.from}
                value={form.firstMonth}
                options={months}
                disabled={readOnly}
                onChange={(firstMonth) => update({ ...form, firstMonth })}
              />
            </FieldAnchor>
            <FieldAnchor name="dueDay">
              <DayPicker
                value={form.dueDay}
                disabled={readOnly}
                error={errors.dueDay}
                onChange={(dueDay) => update({ ...form, dueDay })}
              />
            </FieldAnchor>
            <FieldAnchor name="groupId">
              <SelectField<string>
                label={C.group}
                value={form.groupId}
                options={withNew(
                  groups.map((g) => ({
                    value: g.id,
                    label: groupTotals.has(g.id)
                      ? `${g.name}, ${euros(groupTotals.get(g.id) ?? 0)}`
                      : g.name,
                  })),
                  C.newGroup,
                  creations.group,
                )}
                errorText={errors.groupId ?? null}
                disabled={readOnly}
                onChange={(value) =>
                  pickOrCreate(value, creations.group, (groupId) =>
                    update({ ...form, groupId: groupId as Id }),
                  )
                }
              />
            </FieldAnchor>
            <MoreOptions open={more} onOpen={setMore} />
            <Unfold open={more}>
              <View>
                {accounts.length > 0 ? (
                  <SelectField<Id>
                    label={C.account}
                    value={form.accountId ?? accounts[0]?.id ?? null}
                    options={accounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                    }))}
                    disabled={readOnly}
                    onChange={(accountId) => update({ ...form, accountId })}
                  />
                ) : null}
                <SegmentedButtons<InstalmentMode>
                  label={C.instalment}
                  options={MODES}
                  value={form.mode}
                  disabled={readOnly}
                  onChange={(mode) => update(setMode(form, mode))}
                />
                <Reveal open={each}>
                  <FieldAnchor name="payments">
                    <View style={styles.fields}>
                      {form.payments.map((p, i) => {
                        const m =
                          paymentMonths[i] ?? addMonths(form.firstMonth, i);
                        return (
                          <AmountField
                            // biome-ignore lint/suspicious/noArrayIndexKey: one field per month, by position
                            key={i}
                            {...field(`payment${i}`)}
                            label={capitalize(formatMonth(m, "long"))}
                            value={p}
                            disabled={readOnly}
                            errorText={errors.paymentAt?.[i] ?? null}
                            onChange={(cents) =>
                              update(setPayment(form, i, cents))
                            }
                          />
                        );
                      })}
                    </View>
                  </FieldAnchor>
                </Reveal>
              </View>
            </Unfold>
          </InlineFields>
        </View>
      </FieldAnchors>
    </PlanFormScreen>
  );
}

const styles = StyleSheet.create({
  // Inline rows: each on the one before, a hairline apart (RC28).
  fields: { gap: 0 },
  short: { maxWidth: space[20] * 2 },
});
