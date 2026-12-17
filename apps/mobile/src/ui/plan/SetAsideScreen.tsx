// _Provision_ on Android (plan.md § Set-aside (provision)): a full screen
// from Plan's _Ajouter_ menu, or from a non-monthly bill's editor (_Mettre de
// côté chaque mois_, `?bill=<id>`: the form starts from the bill). _Pour
// quelle dépense ?_, _Montant_, _Fréquence_, _Mois_, _Prélevé le_, _Groupe_,
// _Poche_ (both unset at first), _À mettre de côté_ (proposed, editable;
// the catch-up figure when the bill comes sooner), _depuis_, then _Pocket
// crée :_; _À mettre de côté_ again as a result strip pinned just above
// _Enregistrer_ (audit P12: the monthly amount the save will use, _29,17 €
// par mois_). Offline too: the save is a command (Task RMP1). The state,
// the proposal and
// the request are `set-aside-form`'s.
//
// From a bill: the API creates the bill paid from the pot with the savings
// line and archives the bill it started from in the same request (its
// history stays with it). The ids are chosen once, so _Réessayer_ after a
// lost answer gets the same set-aside back; until it lands, the fields are
// locked so the retry sends the same body.
import {
  budgetMonthOf,
  type Id,
  type MonthKey,
  newId,
  setAsideCatchUpText,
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
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { ResultStrip } from "../pocket/ResultStrip";
import { AmountField } from "../system/AmountField";
import { haptic } from "../system/haptics";
import { Screen } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { PLAN_COPY as C } from "./copy";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { invalidAnnouncement } from "./form-errors";
import { PlanFormScreen, usePlanFormSave } from "./PlanFormScreen";
import { rulesOrDefault } from "./plan-data";
import { localApi as api, usePocketData } from "./pocket-store";
import {
  billMonthOptions,
  emptySetAsideForm,
  fromMonthOptions,
  monthlyOf,
  potOptions,
  proposalOf,
  SET_ASIDE_FREQUENCIES,
  type SetAsideErrors,
  type SetAsideForm,
  type SetAsideFrequency,
  type SetAsideIds,
  type SetAsideSaveState,
  saveSetAside,
  setAsideFromBill,
  setSetAsideBill,
  summaryOf,
  validateSetAside,
} from "./set-aside-form";

export function SetAsideScreen({ billId }: { billId?: string }) {
  const { data } = usePocketData(deviceToday());
  if (!data) return <Screen navIcon="close" />;
  return <SetAsideEditor data={data} billId={billId} />;
}

function SetAsideEditor({
  data,
  billId,
}: {
  data: LocalData;
  billId?: string;
}) {
  const { colors } = useTheme();
  const today = deviceToday();
  const rules = rulesOrDefault(data.rules, today);
  const current = budgetMonthOf(today, rules);
  const [start] = useState<SetAsideForm>(() => {
    const bill = billId ? data.lines.find((l) => l.id === billId) : undefined;
    const fromBill = bill ? setAsideFromBill(bill, current) : null;
    return fromBill ?? emptySetAsideForm(current);
  });
  const [form, setForm] = useState<SetAsideForm>(start);
  const [errors, setErrors] = useState<SetAsideErrors>({});
  const [submitted, setSubmitted] = useState(false);
  // Chosen once: the ids of what the set-aside makes (a retry after an
  // answer lost names the same set-aside), and where the save stands.
  const [ids] = useState<SetAsideIds>(() => ({
    potId: newId() as Id,
    billId: newId() as Id,
    savingsLineId: newId() as Id,
  }));
  const saved = useRef<SetAsideSaveState>({ sent: null });
  // Sent, and the answer lost: it may be on the server, so the fields stay
  // as sent and only _Réessayer_ (or _Enregistrer_, the same) and close act.
  const [locked, setLocked] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const anchors = useFieldAnchors(scrollRef);
  const save = usePlanFormSave(JSON.stringify(start) !== JSON.stringify(form));
  const readOnly = save.saving || locked;
  const ctx = {
    groups: data.groups,
    lines: data.lines,
    defaultAccountId: data.settings.defaultAccountId,
    ids,
  };

  const update = (next: SetAsideForm) => {
    if (readOnly) return;
    setForm(next);
    if (submitted) {
      const result = validateSetAside(next, ctx);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const onSave = () => {
    if (save.saving) return;
    const result = validateSetAside(form, ctx);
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
      try {
        await saveSetAside(result.body, saved.current, (body) =>
          api.linesSetAside({ body }),
        );
      } finally {
        setLocked(saved.current.sent !== null);
      }
      haptic("confirm");
    });
  };

  const groups = data.groups
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const proposal = proposalOf(form);
  const catchUp =
    proposal && form.billMonth && !form.monthlyTouched
      ? setAsideCatchUpText(proposal, form.billMonth)
      : null;
  const summary = summaryOf(form, data.pots);

  return (
    <PlanFormScreen
      title={C.setAside}
      form={save}
      scrollRef={scrollRef}
      onScrollY={anchors.onScrollY}
      onSave={onSave}
      strip={
        <ResultStrip
          label={C.toSetAside}
          amount={monthlyOf(form) ?? undefined}
          suffix={C.perMonth}
          kind="planned"
        />
      }
    >
      <FieldAnchors registry={anchors.registry}>
        <View style={styles.fields}>
          <FieldAnchor name="billName">
            <TextField
              label={C.forWhichBill}
              value={form.billName}
              disabled={readOnly}
              errorText={errors.billName ?? null}
              onChangeText={(billName) => update({ ...form, billName })}
            />
          </FieldAnchor>
          <FieldAnchor name="billAmount">
            <AmountField
              label={C.amount}
              value={form.billAmount}
              main
              disabled={readOnly}
              errorText={errors.billAmount ?? null}
              onChange={(billAmount, billAmountError) =>
                update({ ...form, billAmount, billAmountError })
              }
            />
          </FieldAnchor>
          <SelectField<SetAsideFrequency>
            label={C.frequency}
            value={form.frequency}
            options={SET_ASIDE_FREQUENCIES}
            disabled={readOnly}
            onChange={(frequency) =>
              update(setSetAsideBill(form, { frequency }))
            }
          />
          <FieldAnchor name="billMonth">
            <SelectField<MonthKey>
              monthAnchor={current}
              label={C.month}
              value={form.billMonth}
              options={billMonthOptions(
                form.firstBillMonth,
                form.frequency,
                form.billMonth,
                form.lastBillMonth,
              )}
              errorText={errors.billMonth ?? null}
              disabled={readOnly}
              onChange={(billMonth) =>
                update(setSetAsideBill(form, { billMonth }))
              }
            />
          </FieldAnchor>
          <View style={styles.short}>
            <FieldAnchor name="billDueDay">
              <TextField
                label={C.debitedOn}
                value={form.billDueDay}
                keyboardType="number-pad"
                maxLength={2}
                disabled={readOnly}
                supportingText={C.dayOfMonth}
                errorText={errors.billDueDay ?? null}
                onChangeText={(billDueDay) => update({ ...form, billDueDay })}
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
          <FieldAnchor name="pot">
            <SelectField<string>
              label={C.pot}
              value={form.pot}
              options={potOptions(data.pots, data.accounts)}
              errorText={errors.pot ?? null}
              disabled={readOnly}
              onChange={(pot) => update({ ...form, pot })}
            />
          </FieldAnchor>
          <FieldAnchor name="monthly">
            <AmountField
              label={C.toSetAside}
              value={monthlyOf(form)}
              disabled={readOnly}
              supportingText={catchUp ?? undefined}
              errorText={errors.monthly ?? null}
              onChange={(monthly, monthlyError) =>
                update({
                  ...form,
                  monthly,
                  monthlyError,
                  monthlyTouched: true,
                })
              }
            />
          </FieldAnchor>
          <SelectField<MonthKey>
            monthAnchor={current}
            label={C.since}
            value={form.fromMonth}
            options={fromMonthOptions(current, form.billMonth)}
            disabled={readOnly}
            onChange={(fromMonth) =>
              update(setSetAsideBill(form, { fromMonth }))
            }
          />
        </View>
      </FieldAnchors>
      {summary ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          style={styles.summary}
        >
          <Text style={[textStyle("bodyMedium"), { color: colors.onSurface }]}>
            {summary.title}
          </Text>
          {summary.lines.map((line) => (
            <Text
              key={line}
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {line}
            </Text>
          ))}
        </View>
      ) : null}
    </PlanFormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space[4] },
  short: { maxWidth: space[20] * 2 },
  summary: { gap: space.half },
});
