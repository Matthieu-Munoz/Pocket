// Step 3, _Poches_ (setup.md § Step 3): the pots shown the way Comptes shows
// them (audit A1, S6), with Comptes' own rows: each savings account as the
// header with its balance, its pots nested under it in the same balance
// style, and _Non attribué_ as the last row, so the list itself is the check
// this step asks for. Pots over the balance say so in a sentence instead (in
// ink: no red near money). _Créer une poche_ opens the pot sheet; a pot's row
// opens it to edit. Optional (_Passer_); without a savings account there is
// nothing to create yet.
import {
  type AccountWithBalance,
  type Cents,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { accountsFrom } from "@/data/accounts-data";
import { api } from "@/data/api";
import { refresh } from "@/data/sync";
import { comptesModel } from "../../accounts/comptes-model";
import {
  AccountRowItem,
  PotRowItem,
  UnassignedRowItem,
} from "../../accounts/parts";
import { textStyle } from "../../fonts";
import { createOrPatch } from "../../plan/create-or-patch";
import { FormError } from "../../plan/FormError";
import { FormSheet, SheetButton } from "../../plan/FormSheet";
import { IconGrid } from "../../plan/IconGrid";
import { targetMonthOptions } from "../../plan/line-form";
import { writeErrorMessage } from "../../plan/useOnline";
import { widenSeparators } from "../../pocket/MoneyText";
import { AmountField } from "../../system/AmountField";
import { Button } from "../../system/Button";
import { SelectField } from "../../system/SelectField";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { potsCheck } from "../steps";

type Sheet = { pot: PotWithBalance | null };

export function PotsStep() {
  const { colors } = useTheme();
  const { data, today, online } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const savings = data.accounts.filter(
    (a) => a.kind === "savings" && a.archivedAt === null,
  );
  const pots = data.pots.filter((p) => p.archivedAt === null);
  const checks = savings.map((account) =>
    potsCheck(
      account,
      pots.filter((p) => p.accountId === account.id).map((p) => p.balance),
    ),
  );
  const over = checks.find((c) => c.over);
  // Comptes' rows for the savings accounts: the same nesting, the same words.
  const rows = useMemo(
    () =>
      comptesModel(data, accountsFrom(data, online), today).accounts.filter(
        (a) => a.account.kind === "savings",
      ),
    [data, online, today],
  );

  if (savings.length === 0) {
    return (
      <StepLayout
        errorBox={errorBox}
        bottom={
          <StepButtons
            busy={busy}
            onContinue={() => void advance("continue")}
          />
        }
      >
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {C.noSavingsAccount}
        </Text>
      </StepLayout>
    );
  }

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          onSkip={() => void advance("skip")}
          // Continuer stays enabled: pots over a balance keep the step, and
          // the sentence that says so is read out.
          onContinue={() => {
            if (over) AccessibilityInfo.announceForAccessibility(over.text);
            else void advance("continue");
          }}
        />
      }
    >
      {rows.map((item) => {
        const check = checks[savings.findIndex((a) => a.id === item.id)];
        const unassigned = item.inAccount?.unassigned ?? null;
        return (
          <View key={item.id} style={styles.section}>
            <View style={styles.list}>
              {/* The header its pots sit under (setup.md § Step 3). */}
              <AccountRowItem item={item} header />
              {item.inAccount ? (
                <View accessibilityRole="list">
                  {item.inAccount.pots.map((pot) => (
                    <PotRowItem
                      key={pot.id}
                      item={pot}
                      hint={C.editPot}
                      onPress={() => setSheet({ pot: pot.pot })}
                    />
                  ))}
                  {unassigned && !check?.over ? (
                    <UnassignedRowItem row={unassigned} />
                  ) : null}
                </View>
              ) : null}
            </View>
            {check?.over ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[textStyle("titleSmall"), { color: colors.onSurface }]}
              >
                {widenSeparators(check.text, textStyle("titleSmall"))}
              </Text>
            ) : null}
          </View>
        );
      })}
      <View style={styles.textButton}>
        <Button
          variant="text"
          icon="add"
          label={C.createPot}
          onPress={() => setSheet({ pot: null })}
        />
      </View>
      {sheet ? (
        <PotSheet
          key={sheet.pot?.id ?? "new"}
          pot={sheet.pot}
          savings={savings}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </StepLayout>
  );
}

function PotSheet({
  pot,
  savings,
  onClose,
}: {
  pot: PotWithBalance | null;
  savings: readonly AccountWithBalance[];
  onClose: () => void;
}) {
  const { current, online } = useSetup();
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState<Id>(
    pot?.accountId ?? savings[0]?.id ?? ("" as Id),
  );
  const [balance, setBalance] = useState<Cents | null>(
    pot?.startingBalance ?? null,
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [target, setTarget] = useState<Cents | null>(pot?.targetAmount ?? null);
  const [targetMonth, setTargetMonth] = useState<MonthKey | null>(
    pot?.targetMonth ?? null,
  );
  const [icon, setIcon] = useState(pot?.icon ?? "savings");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const [newPotId] = useState(newId);
  const dirty =
    name !== (pot?.name ?? "") ||
    balance !== (pot?.startingBalance ?? null) ||
    target !== (pot?.targetAmount ?? null) ||
    targetMonth !== (pot?.targetMonth ?? null) ||
    icon !== (pot?.icon ?? "savings") ||
    accountId !== (pot?.accountId ?? savings[0]?.id);
  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
  };

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setSubmitted(true);
    setFormError(null);
    if (!online) {
      setFormError(C.offline);
      return;
    }
    if (name.trim() === "" || balance === null) return;
    setSaving(true);
    const fields = {
      name: name.trim(),
      icon,
      startingBalance: balance,
      targetAmount: target,
      targetMonth: target === null ? null : targetMonth,
    };
    try {
      if (pot) {
        await api.potsPatch({ params: { id: pot.id }, body: fields });
      } else {
        const id = newPotId;
        await createOrPatch({
          id,
          list: async () => (await api.potsList()).pots,
          create: () => api.potsCreate({ body: { id, ...fields, accountId } }),
          patch: () => api.potsPatch({ params: { id }, body: fields }),
        });
      }
      await refresh().catch(() => {});
      close();
    } catch (error) {
      setFormError(writeErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={pot ? C.editPot : C.createPot}
      dirty={dirty && !saving}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={C.save}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={formError}
        icon={formError === C.offline ? "cloud_off" : "error"}
        onRetry={() => void save(lastClose.current)}
      />
      <TextField
        label={C.name}
        value={name}
        readOnly={saving}
        errorText={errors.name}
        onChangeText={setName}
      />
      {savings.length > 1 && !pot ? (
        <SelectField
          label={C.inAccount}
          value={accountId as string}
          options={savings.map((a) => ({
            value: a.id as string,
            label: a.name,
          }))}
          disabled={saving}
          onChange={(v) => setAccountId(v as Id)}
        />
      ) : null}
      <AmountField
        label={C.balanceToday}
        value={balance}
        allowZero
        disabled={saving}
        errorText={errors.balance}
        onChange={(cents, error) => {
          setBalance(cents);
          setBalanceError(error);
        }}
      />
      <AmountField
        label={C.target}
        optional
        value={target}
        disabled={saving}
        onChange={(cents) => setTarget(cents)}
      />
      {target !== null ? (
        <SelectField<MonthKey>
          label={C.month}
          optional
          value={targetMonth}
          options={targetMonthOptions(current, pot?.targetMonth ?? null)}
          disabled={saving}
          onChange={setTargetMonth}
        />
      ) : null}
      <IconGrid legend={C.icon} value={icon} onChange={setIcon} />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  // Comptes' rows, edge to edge as in the other steps' lists.
  list: { marginHorizontal: -space[4] },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
