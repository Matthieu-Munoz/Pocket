// _Paiement en plusieurs fois_ on Android (plan.md § Instalment purchase): a
// full screen from Plan's _Ajouter_ menu. _Nom_, _Montant total_, the
// segmented _Nombre de mois_ / _Chaque paiement_, the count or one amount
// per month, _Premier paiement_, _Prélevé le_, _Groupe_ (unset at first),
// _Compte_; the preview in pencil is a result strip pinned just above
// _Enregistrer_ (audit P12), so it stays in view as the fields change; from
// 150 % font it scrolls with the fields as their last item, so the keyboard
// leaves room for the field typed in (audit question 10).
// Offline too: the save is a command on the local store (Task RMP1).
// The state and its checks are `instalment-form`'s.
import {
  addMonths,
  budgetMonthOf,
  capitalize,
  formatMonth,
  type Id,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { ResultStrip } from "../pocket/ResultStrip";
import { addedToPlanMessage } from "../pocket/sheet-copy";
import { AmountField } from "../system/AmountField";
import { haptic } from "../system/haptics";
import { Screen } from "../system/Screen";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { SelectField } from "../system/SelectField";
import { useSnackbar } from "../system/snackbar";
import { TextField } from "../system/TextField";
import { PLAN_COPY as C } from "./copy";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { invalidAnnouncement } from "./form-errors";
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
import { from150 } from "./large-font";
import { monthOptionsKeeping } from "./line-form";
import { PlanFormScreen, usePlanFormSave } from "./PlanFormScreen";
import { rulesOrDefault } from "./plan-data";
import { localApi as api, usePocketData } from "./pocket-store";
import { purchasePrefill, threeForm } from "./purchase-prefill";
import { writeErrorMessage } from "./useOnline";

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
  const snackbar = useSnackbar();
  // A purchase tested from Home (_En 3 fois_): its price, from this month.
  const [bought] = useState(() => purchasePrefill.get("three"));
  useEffect(() => purchasePrefill.done, []);
  const [start] = useState(() => {
    const empty = emptyInstalmentForm({
      current,
      defaultAccountId: data.settings.defaultAccountId,
    });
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
      haptic("reject");
      setErrors(result.errors);
      const said = invalidAnnouncement(result.fields.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      const first = result.fields[0];
      if (first) requestAnimationFrame(() => anchors.reveal(first));
      return;
    }
    setErrors({});
    void save.run(async () => {
      await api.linesInstalment({ body: { ...result.body, id: lineId } });
      haptic("confirm");
      if (bought)
        snackbar.show({
          message: addedToPlanMessage(form.firstMonth, current),
          action: {
            label: C.undo,
            onPress: () => {
              api
                .linesDelete({ params: { id: lineId } })
                .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
            },
          },
        });
    });
  };

  const groups = data.groups
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const accounts = data.accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );
  const months = monthOptionsKeeping(current, 12, 24, [form.firstMonth]);
  const preview = instalmentFormPreview(form);
  const { fontScale } = useWindowDimensions();

  return (
    <PlanFormScreen
      title={C.instalment}
      form={save}
      scrollRef={scrollRef}
      onScrollY={anchors.onScrollY}
      onSave={onSave}
      // No schedule yet: no strip (its sentence has no label to show alone).
      strip={
        preview ? <ResultStrip sentence={preview} kind="planned" /> : undefined
      }
      stripScrolls={from150(fontScale)}
    >
      <FieldAnchors registry={anchors.registry}>
        <View style={styles.fields}>
          <FieldAnchor name="name">
            <TextField
              label={C.name}
              value={form.name}
              disabled={readOnly}
              errorText={errors.name ?? null}
              onChangeText={(name) => update({ ...form, name })}
            />
          </FieldAnchor>
          <FieldAnchor name="total">
            <AmountField
              label={C.totalAmount}
              value={form.total}
              main
              disabled={readOnly || form.mode === "payments"}
              errorText={errors.total ?? null}
              onChange={(total, totalError) =>
                update({ ...form, total, totalError })
              }
            />
          </FieldAnchor>
          <SegmentedButtons<InstalmentMode>
            label={C.instalment}
            options={MODES}
            value={form.mode}
            disabled={readOnly}
            onChange={(mode) => update(setMode(form, mode))}
          />
          <View style={styles.short}>
            <FieldAnchor name="count">
              <TextField
                label={C.countMode}
                value={form.count}
                keyboardType="number-pad"
                maxLength={3}
                disabled={readOnly}
                errorText={errors.count ?? null}
                onChangeText={(count) => update(setCount(form, count))}
              />
            </FieldAnchor>
          </View>
          {form.mode === "payments" ? (
            <FieldAnchor name="payments">
              <View style={styles.fields}>
                {form.payments.map((p, i) => {
                  const m = addMonths(form.firstMonth, i);
                  return (
                    <AmountField
                      // biome-ignore lint/suspicious/noArrayIndexKey: one field per month, by position
                      key={i}
                      label={capitalize(formatMonth(m, "long"))}
                      value={p}
                      disabled={readOnly}
                      errorText={errors.paymentAt?.[i] ?? null}
                      onChange={(cents) => update(setPayment(form, i, cents))}
                    />
                  );
                })}
              </View>
            </FieldAnchor>
          ) : null}
          <FieldAnchor name="firstMonth">
            <SelectField<MonthKey>
              label={C.firstPayment}
              value={form.firstMonth}
              options={months}
              disabled={readOnly}
              onChange={(firstMonth) => update({ ...form, firstMonth })}
            />
          </FieldAnchor>
          <View style={styles.short}>
            <FieldAnchor name="dueDay">
              <TextField
                label={C.debitedOn}
                value={form.dueDay}
                keyboardType="number-pad"
                maxLength={2}
                disabled={readOnly}
                supportingText={C.dayOfMonth}
                errorText={errors.dueDay ?? null}
                onChangeText={(dueDay) => update({ ...form, dueDay })}
              />
            </FieldAnchor>
          </View>
          <FieldAnchor name="groupId">
            <SelectField<Id>
              label={C.group}
              value={form.groupId}
              options={groups.map((g) => ({ value: g.id, label: g.name }))}
              errorText={errors.groupId ?? null}
              disabled={readOnly}
              onChange={(groupId) => update({ ...form, groupId })}
            />
          </FieldAnchor>
          {accounts.length > 0 ? (
            <SelectField<Id>
              label={C.account}
              value={form.accountId ?? accounts[0]?.id ?? null}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              disabled={readOnly}
              onChange={(accountId) => update({ ...form, accountId })}
            />
          ) : null}
        </View>
      </FieldAnchors>
    </PlanFormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space[4] },
  short: { maxWidth: space[20] * 2 },
});
