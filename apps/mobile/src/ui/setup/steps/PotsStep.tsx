// Step 3 nests pockets under their savings account. The last row shows
// _Sans poche_ or the excess when their total exceeds the balance.
// _Continuer_ names the account in its error. Tapping a pocket edits it; its
// sheet's _Supprimer_ takes it away, with _Annuler_ (SY-33).
import {
  type AccountWithBalance,
  type Cents,
  COMPTES_COPY,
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
import { nestedAccountRows } from "../../accounts/comptes-model";
import {
  AccountRowItem,
  PotRowItem,
  UnassignedRowItem,
} from "../../accounts/parts";
import { textStyle } from "../../fonts";
import { createOrPatch } from "../../plan/create-or-patch";
import { IconGrid } from "../../plan/IconGrid";
import { targetMonthOptions } from "../../plan/line-form";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { AmountField } from "../../system/AmountField";
import { Button } from "../../system/Button";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { useFieldChain } from "../../system/field-chain";
import { haptic } from "../../system/haptics";
import { Reveal } from "../../system/Reveal";
import { RowMotion } from "../../system/RowMotion";
import { SelectField } from "../../system/SelectField";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { RemoveButton, useRemoval } from "../removal";
import { potsCheck } from "../steps";
import { removePot } from "../writes";

type Sheet = { pot: PotWithBalance | null };

export function PotsStep() {
  const { colors } = useTheme();
  const { data, today } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const removal = useRemoval();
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
  const rows = useMemo(
    () =>
      nestedAccountRows(data, accountsFrom(data, true), today).filter(
        (a) => a.account.kind === "savings",
      ),
    [data, today],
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
      <RowMotion scope="accounts" gap={space[4]}>
        {rows.map((item) => {
          const unassigned = item.inAccount?.unassigned ?? null;
          return (
            <View key={item.id} style={styles.section}>
              <View style={styles.list}>
                {/* The header its pots sit under (setup.md § Step 3). */}
                <AccountRowItem item={item} header />
                {/* Kept with no pocket in it: the first one opens there. */}
                <View accessibilityRole={item.inAccount ? "list" : undefined}>
                  <RowMotion scope={item.id}>
                    {item.inAccount?.pots.map((pot) => (
                      <PotRowItem
                        key={pot.id}
                        item={pot}
                        hint={C.editPot}
                        onPress={() => setSheet({ pot: pot.pot })}
                      />
                    ))}
                    {/* Read the excess once when pockets exceed the balance. */}
                    {/* A live region (MP-P4): a pot saved over the balance is said at once. */}
                    {unassigned ? (
                      <UnassignedRowItem
                        key="unassigned"
                        row={unassigned}
                        live={unassigned.balance === null}
                      />
                    ) : null}
                  </RowMotion>
                </View>
              </View>
            </View>
          );
        })}
      </RowMotion>
      <View style={styles.textButton}>
        <Button
          variant="text"
          icon="add"
          label={C.createPot}
          onPress={() => setSheet({ pot: null })}
        />
      </View>
      {sheet ? (
        <NewPotSheet
          key={sheet.pot?.id ?? "new"}
          pot={sheet.pot}
          savings={savings}
          onClose={() => setSheet(null)}
          onRemove={(id) =>
            void removal(COMPTES_COPY.potArchived, () => removePot(api, id))
          }
        />
      ) : null}
    </StepLayout>
  );
}

function NewPotSheet({
  pot,
  savings,
  onClose,
  onRemove,
}: {
  pot: PotWithBalance | null;
  savings: readonly AccountWithBalance[];
  onClose: () => void;
  onRemove: (id: Id) => void;
}) {
  const { current } = useSetup();
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState<Id>(
    pot?.accountId ?? savings[0]?.id ?? ("" as Id),
  );
  const [balance, setBalance] = useState<Cents | null>(
    pot?.startingBalance ?? null,
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [target, setTarget] = useState<Cents | null>(pot?.targetAmount ?? null);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [targetMonth, setTargetMonth] = useState<MonthKey | null>(
    pot?.targetMonth ?? null,
  );
  const [icon, setIcon] = useState(pot?.icon ?? "savings");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const field = useFieldChain(["name", "balance", "target"]);
  const [newPotId] = useState(newId);
  const dirty =
    name !== (pot?.name ?? "") ||
    balance !== (pot?.startingBalance ?? null) ||
    target !== (pot?.targetAmount ?? null) ||
    targetError !== null ||
    targetMonth !== (pot?.targetMonth ?? null) ||
    icon !== (pot?.icon ?? "savings") ||
    accountId !== (pot?.accountId ?? savings[0]?.id);
  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
    // Typed and not read: no goal would be saved in its place (KD3).
    target: submitted ? targetError : null,
  };

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setSubmitted(true);
    setFormError(null);
    if (name.trim() === "" || balance === null || targetError) {
      haptic("reject");
      return;
    }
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
      haptic("confirm");
      close();
    } catch (error) {
      haptic("reject");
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
        <>
          {pot ? (
            <RemoveButton
              disabled={saving}
              onPress={() => {
                close();
                onRemove(pot.id);
                return true;
              }}
            />
          ) : null}
          <SheetButton
            label={C.save}
            loading={saving}
            onPress={() => void save(close)}
          />
        </>
      )}
    >
      <FormError
        gap={space[4]}
        message={formError}
        icon="error"
        onRetry={() => void save(lastClose.current)}
      />
      <TextField
        {...field("name")}
        autoFocus={!pot}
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
        {...field("balance")}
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
        {...field("target")}
        label={C.target}
        optional
        value={target}
        disabled={saving}
        errorText={errors.target}
        onChange={(cents, error) => {
          setTarget(cents);
          setTargetError(error);
        }}
      />
      <Reveal open={target !== null} gap={space[4]}>
        <SelectField<MonthKey>
          monthAnchor={current}
          label={C.month}
          optional
          value={targetMonth}
          options={targetMonthOptions(current, pot?.targetMonth ?? null)}
          disabled={saving}
          onChange={setTargetMonth}
        />
      </Reveal>
      <IconGrid legend={C.icon} value={icon} onChange={setIcon} />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  // Rows go edge to edge as in the other steps' lists.
  list: { marginHorizontal: -space[4] },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
