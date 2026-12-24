// Prepare a provision and preview the first contribution before saving.
// From a bill: the API creates the bill paid from the pot with the savings
// line and archives the bill it started from in the same request (its
// history stays with it). The ids are chosen once, so _Réessayer_ after a
// lost answer gets the same set-aside back; until it lands, the fields are
// locked so the retry sends the same body.
import {
  addedToPlanMessage,
  budgetMonthOf,
  type Id,
  type MonthKey,
  newId,
  planPocket,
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
import { Unfold } from "../objects/Unfold";
import { useSharedMonth } from "../shared-month";
import { AmountField } from "../system/AmountField";
import { InlineFields } from "../system/FieldFrame";
import { useFieldChain } from "../system/field-chain";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { Screen } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { euros, monthLabel, noteSaved, usePlanInput } from "./board-data";
import { PLAN_COPY as C, PLAN_SCREENS_COPY as PS } from "./copy";
import { NEW, pickOrCreate, withNew } from "./create-option";
import { useCreations } from "./creations";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { onceDrawn } from "./field-anchors";
import { invalidAnnouncement } from "./form-errors";
import { groupBands } from "./group-order";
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
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";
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
import { usePlanUndo } from "./use-plan-undo";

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
  const [picked] = useSharedMonth();
  const [more, setMore] = useState(false);
  const { done } = usePlanUndo();
  const creations = useCreations();
  const current = budgetMonthOf(today, rules);
  const [start] = useState<SetAsideForm>(() => {
    const bill = billId ? data.lines.find((l) => l.id === billId) : undefined;
    const fromBill = bill ? setAsideFromBill(bill, current) : null;
    const init = fromBill ?? emptySetAsideForm(current);
    init.pot =
      potOptions(data.pots, data.accounts).find((o) =>
        o.value.startsWith("new:"),
      )?.value ?? null;
    if (!fromBill) {
      init.groupId =
        groupBands(data).find((b) => b.kind === "bill")?.groups[0]?.id ?? null;
      init.billDueDay = String(rules.at(-1)?.startDay ?? 1);
      if (picked && picked > current) {
        init.fromMonth = picked;
        init.fromMonthPicked = true;
      }
    }
    return init;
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
  const field = useFieldChain<"billAmount" | "billName" | "monthly">([
    "billAmount",
    "billName",
    more && "monthly",
  ]);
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
      const opens = !more && !!result.errors.monthly;
      if (opens) setMore(true);
      const said = invalidAnnouncement(result.fields.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      const first = result.fields[0];
      if (first) onceDrawn(() => anchors.reveal(first), opens);
      return;
    }
    setErrors({});
    let undo: Undo | undefined;
    const write = async () => {
      try {
        await saveSetAside(result.body, saved.current, async (body) => {
          undo = await api.undoably({ type: "setAside.create", body });
        });
      } finally {
        setLocked(saved.current.sent !== null);
      }
      noteSaved(ids.savingsLineId);
      haptic("confirm");
    };
    void save.run(write).then(() => {
      // One made from a bill takes its place.
      if (undo)
        done(
          form.fromBill
            ? M.planEdited
            : addedToPlanMessage(form.fromMonth, current),
          undo,
        );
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
  const monthly = monthlyOf(form);
  const show = [form.fromMonth, current].sort()[1] ?? current;
  const input = usePlanInput(data.rules, today, show);
  const margin =
    input && monthly !== null
      ? planPocket({
          ...input,
          lines: input.lines.filter((l) => l.id !== form.fromBill),
        }).margin - monthly
      : null;
  return (
    <PlanFormScreen
      title={PS.newSetAside}
      form={save}
      scrollRef={scrollRef}
      onScrollY={anchors.onScrollY}
      onSave={onSave}
      tray={(cancel) => (
        <EditorTray
          month={show}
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
              field="billAmount"
              autoFocus={start.billAmount === null}
              onNext={field("billAmount").onNext}
              value={form.billAmount}
              disabled={readOnly}
              error={errors.billAmount}
              onChange={(billAmount, billAmountError) =>
                update({ ...form, billAmount, billAmountError })
              }
            />
            <Meaning>
              {monthly && form.billMonth
                ? PS.toPayInSetAside(monthLabel(form.billMonth), euros(monthly))
                : PS.billToPrepare}
            </Meaning>
            <FieldAnchor name="billName">
              <TextField
                {...field("billName")}
                label={C.name}
                placeholder={PS.setAsidePlaceholder}
                value={form.billName}
                disabled={readOnly}
                errorText={errors.billName ?? null}
                onChangeText={(billName) => update({ ...form, billName })}
              />
            </FieldAnchor>
            <FieldAnchor name="billMonth">
              <SelectField<MonthKey>
                monthAnchor={current}
                label={PS.toPayIn}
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
            <FieldAnchor name="billDueDay">
              <DayPicker
                value={form.billDueDay}
                disabled={readOnly}
                error={errors.billDueDay}
                onChange={(billDueDay) => update({ ...form, billDueDay })}
              />
            </FieldAnchor>
            <FieldAnchor name="groupId">
              <SelectField<string>
                label={C.group}
                value={form.groupId}
                options={withNew(
                  groups.map((g) => ({ value: g.id, label: g.name })),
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
            <FieldAnchor name="pot">
              <SelectField<string>
                label={C.pot}
                value={form.pot}
                options={withNew(
                  potOptions(data.pots, data.accounts),
                  M.newAccount,
                  creations.savings,
                )}
                errorText={errors.pot ?? null}
                disabled={readOnly}
                onChange={(value) =>
                  value === NEW
                    ? creations.savings((id) =>
                        update({ ...form, pot: `new:${id}` }),
                      )
                    : update({ ...form, pot: value })
                }
              />
            </FieldAnchor>
            <MoreOptions open={more} onOpen={setMore} />
            <Unfold open={more}>
              <View>
                <SelectField<SetAsideFrequency>
                  label={C.frequency}
                  value={form.frequency}
                  options={SET_ASIDE_FREQUENCIES}
                  disabled={readOnly}
                  onChange={(frequency) =>
                    update(setSetAsideBill(form, { frequency }))
                  }
                />
                <FieldAnchor name="monthly">
                  <AmountField
                    {...field("monthly")}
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
                <Reveal open={summary !== null}>
                  {summary ? (
                    <View
                      accessible
                      accessibilityLiveRegion="polite"
                      style={styles.summary}
                    >
                      <Text
                        style={[
                          textStyle("bodyMedium"),
                          { color: colors.onSurface },
                        ]}
                      >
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
  short: { maxWidth: space[20] * 2 },
  summary: { gap: space.half },
});
