// Step 3, _Poches_ (setup.md § Step 3): each savings account's pots as
// tiles with what they hold today, and under them the account's unassigned
// rest (or, in ink, how far the pots go over it: no red near money).
// _Créer une poche_ opens the pot sheet. Optional (_Passer_); without a
// savings account there is nothing to create yet.
import {
  type AccountWithBalance,
  type Cents,
  formatMoney,
  type Id,
  type MonthKey,
  monthWords,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "@/data/api";
import { refresh } from "@/data/sync";
import { textStyle } from "../../fonts";
import { createOrPatch } from "../../plan/create-or-patch";
import { FormError } from "../../plan/FormError";
import { FormSheet, SheetButton } from "../../plan/FormSheet";
import { IconGrid } from "../../plan/IconGrid";
import { targetMonthOptions } from "../../plan/line-form";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText } from "../../pocket/MoneyText";
import { AmountField } from "../../system/AmountField";
import { Button } from "../../system/Button";
import { Icon, type SymbolName } from "../../system/Icon";
import { SelectField } from "../../system/SelectField";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { potsCheck } from "../steps";

type Sheet = { pot: PotWithBalance | null };

/** _1 800,00 € sur 3 000 € (objectif juin)_, as on the web's pot tile. */
function targetLine(pot: PotWithBalance, current: MonthKey): string | null {
  if (pot.targetAmount === null) return null;
  const sum = `${formatMoney(pot.balance, { centsMode: "always" })} sur ${formatMoney(pot.targetAmount)}`;
  return pot.targetMonth
    ? `${sum} (objectif ${monthWords(pot.targetMonth, current)})`
    : sum;
}

export function PotsStep() {
  const { colors } = useTheme();
  const { data } = useSetup();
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
      {savings.map((account, i) => {
        const inside = pots
          .filter((p) => p.accountId === account.id)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const check = checks[i];
        return (
          <View key={account.id} style={styles.section}>
            {savings.length > 1 ? (
              <Text
                accessibilityRole="header"
                style={[textStyle("titleMedium"), { color: colors.onSurface }]}
              >
                {account.name}
              </Text>
            ) : null}
            {inside.map((pot) => (
              <PotTile
                key={pot.id}
                pot={pot}
                account={account.name}
                onOpen={() => setSheet({ pot })}
              />
            ))}
            {check ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  textStyle(check.over ? "titleSmall" : "bodyMedium"),
                  { color: colors.onSurface },
                ]}
              >
                {check.text}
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

/** Pot tile (pocket-components § Pot tile), setup's form: one button. */
function PotTile({
  pot,
  account,
  onOpen,
}: {
  pot: PotWithBalance;
  account: string;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const { current } = useSetup();
  const target = targetLine(pot, current);
  const progress =
    pot.targetAmount !== null && pot.targetAmount > 0
      ? Math.min(1, Math.max(0, pot.balance / pot.targetAmount))
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${C.editPot}, ${pot.name}`}
      onPress={onOpen}
      style={[styles.tile, { backgroundColor: colors.surfaceContainerLowest }]}
    >
      <View style={styles.tileHead}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: colors.secondaryContainer },
          ]}
        >
          <Icon
            name={pot.icon as SymbolName}
            color={colors.onSecondaryContainer}
          />
        </View>
        <View style={styles.tileText}>
          <Text
            numberOfLines={1}
            style={[textStyle("titleMedium"), { color: colors.onSurface }]}
          >
            {pot.name}
          </Text>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {account}
          </Text>
        </View>
        <MoneyText cents={pot.balance} kind="real" amountStyle="title" />
      </View>
      {progress !== null ? (
        <View
          style={[
            styles.track,
            { backgroundColor: colors.surfaceContainerHigh },
          ]}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${progress * 100}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        </View>
      ) : null}
      {target ? (
        <Text
          style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
        >
          {target}
        </Text>
      ) : null}
    </Pressable>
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
  section: { gap: space[3] },
  tile: {
    borderRadius: corner.large,
    padding: space[4],
    gap: space[3],
  },
  tileHead: { flexDirection: "row", alignItems: "center", gap: space[3] },
  tileText: { flex: 1, minWidth: 0 },
  avatar: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    height: space[1],
    borderRadius: corner.full,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: corner.full },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
