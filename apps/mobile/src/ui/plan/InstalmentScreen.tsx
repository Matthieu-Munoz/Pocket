// _Paiement en plusieurs fois_ on Android (plan.md § Instalment purchase): a
// full screen from Plan's _Ajouter_ menu. _Nom_, _Montant total_, the
// segmented _Nombre de mois_ / _Chaque paiement_, the count or one amount
// per month, _Premier paiement_, _Prélevé le_, _Groupe_ (unset at first),
// _Compte_, then the preview in pencil; _Enregistrer_ pinned. Online only.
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
import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "@/data/api";
import { type LocalData, useLocalData } from "@/data/local";
import { deviceToday } from "@/data/today";
import { textStyle } from "../fonts";
import { AmountField } from "../system/AmountField";
import { haptic } from "../system/haptics";
import { Screen } from "../system/Screen";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { SelectField } from "../system/SelectField";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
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
import { monthOptionsKeeping } from "./line-form";
import { PlanFormScreen, usePlanFormSave } from "./PlanFormScreen";
import { rulesOrDefault } from "./plan-data";
import { useOnline } from "./useOnline";

const MODES = [
  { value: "count", label: C.countMode },
  { value: "payments", label: C.paymentsMode },
] as const;

export function InstalmentScreen() {
  const { data } = useLocalData();
  if (!data) return <Screen navIcon="close" />;
  return <InstalmentEditor data={data} />;
}

function InstalmentEditor({ data }: { data: LocalData }) {
  const { pocket } = useTheme();
  const online = useOnline();
  const today = deviceToday();
  const current = budgetMonthOf(today, rulesOrDefault(data.rules, today));
  const [start] = useState(() =>
    emptyInstalmentForm({
      current,
      defaultAccountId: data.settings.defaultAccountId,
    }),
  );
  const [form, setForm] = useState<InstalmentForm>(start);
  const [errors, setErrors] = useState<InstalmentErrors>({});
  const [submitted, setSubmitted] = useState(false);
  // Chosen once: a second press after a lost answer finds the same line.
  const [lineId] = useState(newId);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const anchors = useFieldAnchors(scrollRef);
  const save = usePlanFormSave(instalmentChanged(start, form));
  const readOnly = save.saving || !online;

  const update = (next: InstalmentForm) => {
    if (readOnly) return;
    setForm(next);
    if (submitted) {
      const result = validateInstalment(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const onSave = () => {
    if (save.saving || !online) return;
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

  return (
    <PlanFormScreen
      title={C.instalment}
      online={online}
      form={save}
      scrollRef={scrollRef}
      onScrollY={anchors.onScrollY}
      onSave={onSave}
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
      {preview ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyLarge"), { color: pocket.pencil }]}
        >
          {preview}
        </Text>
      ) : null}
    </PlanFormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space[4] },
  short: { maxWidth: space[20] * 2 },
});
