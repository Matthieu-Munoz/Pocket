// The account and pot forms (accounts.md § Routes: `/accounts/new?type=…`,
// `/accounts/[id]/edit`, `/pots/new`, `/pots/[id]/edit`): full-screen forms
// with `close` as navigation icon and _Enregistrer_ pinned at the bottom
// (patterns § Forms); leaving with changes asks once (_Abandonner les
// modifications ?_). Every save is a command on the local store, offline too
// (local-first plan, Task RMP1).
//
// An account's balance is not edited here once it exists: _Corriger le
// solde_ on its detail writes the adjustment (accounts.md § Correct balance).
// A new loan takes its bill line in _Prêts_ as in setup (setup's
// `saveAccount`).
import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountMonthSentence,
  accountStartChoice,
  accountStartDayOf,
  budgetMonthOf,
  type Cents,
  type Id,
  liveClosedMonths,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  newId,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { deviceToday } from "@/data/today";
import { DiscardDialog } from "../add/sheets";
import { textStyle } from "../fonts";
import { createOrPatch } from "../plan/create-or-patch";
import { FormError } from "../plan/FormError";
import { IconGrid } from "../plan/IconGrid";
import {
  emptyLineForm,
  loanEndMonthOptions,
  targetMonthOptions,
  validateLineForm,
} from "../plan/line-form";
import { rulesOrDefault } from "../plan/plan-data";
import {
  localApi as api,
  usePocketAccounts,
  usePocketData,
} from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { ACCOUNT_KIND_LOOK, SETUP_COPY as C } from "../setup/copy";
import { saveAccount } from "../setup/writes";
import { AmountField } from "../system/AmountField";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { Switch } from "../system/Switch";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/accounts");
}

/**
 * The frame both forms share: the bar, the scrolling fields, the pinned
 * button, and the discard question (once, also for the system back).
 */
function FormFrame({
  title,
  dirty,
  saving,
  onSave,
  children,
}: {
  title: string;
  dirty: boolean;
  saving: boolean;
  /** Saves; resolves true when stored (the form then closes). */
  onSave: () => Promise<boolean>;
  children: ReactNode;
}) {
  const [left, setLeft] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const disablePrevention = usePreventRemove(
    dirty && !left && !saving,
    ({ repeat }) => {
      setDiscard(() => () => {
        setLeft(true);
        repeat();
      });
    },
  );
  const leave = () => {
    setLeft(true);
    disablePrevention();
    goBack();
  };
  return (
    <View style={styles.screen}>
      <Screen
        title={title}
        navIcon="close"
        onBack={() => (dirty ? setDiscard(() => leave) : leave())}
      >
        <ScreenScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {children}
        </ScreenScrollView>
        <BottomBar>
          <Button
            variant="primary"
            label={C.save}
            fullWidth
            loading={saving}
            onPress={() =>
              void onSave().then((stored) => {
                if (stored) leave();
              })
            }
          />
        </BottomBar>
      </Screen>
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

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));
const NO_END = "none";

/** `/accounts/new?type=…` and `/accounts/[id]/edit`. */
export function AccountFormScreen(
  props: { mode: "new"; kind: AccountKind } | { mode: "edit"; id: Id },
) {
  const { data } = usePocketData(deviceToday());
  if (!data) return <Screen navIcon="close" onBack={goBack} />;
  const account =
    props.mode === "edit"
      ? (data.accounts.find((a) => a.id === props.id) ?? null)
      : null;
  if (props.mode === "edit" && !account)
    return <Screen navIcon="close" onBack={goBack} />;
  const rules = rulesOrDefault(data.rules, deviceToday());
  return (
    <AccountForm
      account={account}
      kind={account?.kind ?? (props.mode === "new" ? props.kind : "current")}
      defaultAccountId={data.settings.defaultAccountId}
      firstGroupId={data.groups[0]?.id ?? null}
      rules={rules}
      closes={data.closes}
      current={budgetMonthOf(deviceToday(), rules)}
    />
  );
}

/**
 * _Début du mois_, after the account's own changes (owner round 3, design
 * §4): nothing when the account already stands on it, as stored now (an
 * earlier press may have written it).
 */
async function saveAccountStart(id: Id, choice: string): Promise<void> {
  const { accounts } = await api.accountsList();
  const stored = accounts.find((a) => a.id === id)?.monthStart ?? [];
  if (accountStartChoice(stored) === choice) return;
  await api.accountsMonthStart({
    params: { id },
    body: { startDay: accountStartDayOf(choice) },
  });
}

function AccountForm({
  account,
  kind,
  defaultAccountId,
  firstGroupId,
  rules,
  closes,
  current,
}: {
  account: AccountWithBalance | null;
  kind: AccountKind;
  defaultAccountId: Id | null;
  firstGroupId: Id | null;
  rules: MonthStartRule[];
  closes: readonly MonthClose[];
  current: MonthKey;
}) {
  const loan = kind === "loan";
  const startName = account?.name ?? ACCOUNT_KIND_LOOK[kind].label;
  const startDefault =
    account !== null
      ? account.id === defaultAccountId
      : defaultAccountId === null && !loan;
  const [name, setName] = useState(startName);
  const [balance, setBalance] = useState<Cents | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [dueDay, setDueDay] = useState<string>("");
  const [endMonth, setEndMonth] = useState<MonthKey | null>(null);
  const [isDefault, setIsDefault] = useState(startDefault);
  // _Début du mois_ once picked; until then, the account's own.
  const [picked, setPicked] = useState<string | null>(null);
  const monthStart = account?.monthStart ?? [];
  const storedStart = accountStartChoice(monthStart);
  const start = picked ?? storedStart;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Chosen once per form, so a retry after a failure creates nothing twice.
  const [ids] = useState(() => ({
    account: newId(),
    group: newId(),
    line: newId(),
  }));
  const dirty =
    name !== startName ||
    balance !== null ||
    monthly !== null ||
    dueDay !== "" ||
    endMonth !== null ||
    start !== storedStart ||
    isDefault !== startDefault;

  const loanLine = (groupId: Id) =>
    validateLineForm({
      ...emptyLineForm({
        groupId,
        kind: "bill",
        startMonth: current,
        defaultAccountId,
      }),
      name: name.trim(),
      amount: monthly,
      dueDay,
      endMonth,
      automatic: true,
    });

  const save = async (): Promise<boolean> => {
    if (saving) return false;
    setFormError(null);
    const next: Record<string, string> = {};
    if (name.trim() === "") next.name = SCHEMA_MESSAGES.accountName;
    if (!account && balance === null)
      next.balance = balanceError ?? SCHEMA_MESSAGES.amountMissing;
    if (loan && !account && monthly !== null) {
      const check = loanLine(firstGroupId ?? ids.group);
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return false;
    setSaving(true);
    try {
      if (account) {
        await api.accountsPatch({
          params: { id: account.id },
          body: { name: name.trim() },
        });
        if (!loan && isDefault && account.id !== defaultAccountId)
          await api.settingsPatch({ body: { defaultAccountId: account.id } });
      } else if (balance !== null) {
        await saveAccount(api, {
          ids,
          account: null,
          name: name.trim(),
          kind,
          balance,
          today: deviceToday(),
          isDefault,
          defaultAccountId,
          loanLine:
            loan && monthly !== null
              ? (groupId) => {
                  const line = loanLine(groupId);
                  return line.ok ? line.body : null;
                }
              : null,
        });
      }
      if (!loan && picked !== null)
        await saveAccountStart(account?.id ?? ids.account, picked);
      return true;
    } catch (error) {
      setFormError(writeErrorMessage(error));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const readOnly = saving;
  return (
    <FormFrame
      title={account ? ACCOUNTS_COPY.edit : ACCOUNT_KIND_LOOK[kind].label}
      dirty={dirty}
      saving={saving}
      onSave={save}
    >
      <FormError message={formError} onRetry={() => void save()} />
      <TextField
        label={C.name}
        value={name}
        readOnly={readOnly}
        errorText={errors.name ?? null}
        onChangeText={setName}
      />
      {!account ? (
        <AmountField
          label={loan ? C.leftToPay : C.balanceToday}
          value={balance}
          allowZero
          allowNegative={!loan}
          disabled={readOnly}
          errorText={errors.balance ?? null}
          onChange={(cents, error) => {
            setBalance(cents);
            setBalanceError(error);
          }}
        />
      ) : null}
      {loan && !account ? (
        <>
          <AmountField
            label={C.monthly}
            value={monthly}
            disabled={readOnly}
            onChange={(cents) => setMonthly(cents)}
          />
          <SelectField
            label={C.debitedOn}
            value={dueDay === "" ? null : dueDay}
            options={DAY_OPTIONS}
            errorText={errors.dueDay ?? null}
            disabled={readOnly}
            onChange={setDueDay}
          />
          <SelectField<string>
            label={C.until}
            monthAnchor={current}
            value={endMonth ?? NO_END}
            options={[
              { value: NO_END, label: C.noEnd },
              ...loanEndMonthOptions(current),
            ]}
            errorText={errors.endMonth ?? null}
            disabled={readOnly}
            onChange={(v) => setEndMonth(v === NO_END ? null : (v as MonthKey))}
          />
        </>
      ) : null}
      {!loan ? (
        <SelectField
          label={ACCOUNT_MONTH_COPY.label}
          value={start}
          options={ACCOUNT_START_OPTIONS}
          supportingText={accountMonthSentence({
            monthStart,
            base: rules,
            closed: liveClosedMonths(closes),
            today: deviceToday(),
            startDay: accountStartDayOf(start),
          })}
          disabled={readOnly}
          onChange={setPicked}
        />
      ) : null}
      {!loan ? (
        <Switch
          label={C.defaultAccount}
          checked={isDefault}
          disabled={
            readOnly || (account !== null && account.id === defaultAccountId)
          }
          onChange={setIsDefault}
        />
      ) : null}
    </FormFrame>
  );
}

/** `/pots/new?account=…` and `/pots/[id]/edit`. */
export function PotFormScreen(
  props: { mode: "new"; accountId: Id | null } | { mode: "edit"; id: Id },
) {
  const { data } = usePocketData(deviceToday());
  const acc = usePocketAccounts(data);
  if (!data) return <Screen navIcon="close" onBack={goBack} />;
  const pot =
    props.mode === "edit"
      ? (data.pots.find((p) => p.id === props.id) ?? null)
      : null;
  if (props.mode === "edit" && !pot)
    return <Screen navIcon="close" onBack={goBack} />;
  const savings = acc.accounts.filter((a) => a.kind === "savings");
  return (
    <PotForm
      pot={pot}
      savings={savings}
      startAccount={
        pot?.accountId ??
        (props.mode === "new" && props.accountId !== null
          ? props.accountId
          : (savings[0]?.id ?? null))
      }
      current={budgetMonthOf(
        deviceToday(),
        rulesOrDefault(data.rules, deviceToday()),
      )}
    />
  );
}

function PotForm({
  pot,
  savings,
  startAccount,
  current,
}: {
  pot: {
    id: Id;
    name: string;
    icon: string;
    targetAmount: Cents | null;
    targetMonth: MonthKey | null;
  } | null;
  savings: readonly AccountWithBalance[];
  startAccount: Id | null;
  current: MonthKey;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState<Id | null>(startAccount);
  const [balance, setBalance] = useState<Cents | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [target, setTarget] = useState<Cents | null>(pot?.targetAmount ?? null);
  const [targetMonth, setTargetMonth] = useState<MonthKey | null>(
    pot?.targetMonth ?? null,
  );
  const [icon, setIcon] = useState(pot?.icon ?? "savings");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const newPotId = useRef(newId()).current;
  const dirty =
    name !== (pot?.name ?? "") ||
    balance !== null ||
    target !== (pot?.targetAmount ?? null) ||
    targetMonth !== (pot?.targetMonth ?? null) ||
    icon !== (pot?.icon ?? "savings") ||
    accountId !== startAccount;
  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && !pot && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
  };

  const save = async (): Promise<boolean> => {
    if (saving) return false;
    setSubmitted(true);
    setFormError(null);
    if (name.trim() === "" || (!pot && (balance === null || !accountId)))
      return false;
    setSaving(true);
    const fields = {
      name: name.trim(),
      icon,
      targetAmount: target,
      targetMonth: target === null ? null : targetMonth,
    };
    try {
      if (pot) {
        await api.potsPatch({ params: { id: pot.id }, body: fields });
      } else if (accountId && balance !== null) {
        const id = newPotId;
        await createOrPatch({
          id,
          list: async () => (await api.potsList()).pots,
          create: () =>
            api.potsCreate({
              body: { id, ...fields, startingBalance: balance, accountId },
            }),
          patch: () => api.potsPatch({ params: { id }, body: fields }),
        });
      }
      return true;
    } catch (error) {
      setFormError(writeErrorMessage(error));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const readOnly = saving;
  return (
    <FormFrame
      title={pot ? C.editPot : C.createPot}
      dirty={dirty}
      saving={saving}
      onSave={save}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {!pot && savings.length === 0 ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {C.noSavingsAccount}
        </Text>
      ) : null}
      <TextField
        label={C.name}
        value={name}
        readOnly={readOnly}
        errorText={errors.name}
        onChangeText={setName}
      />
      {savings.length > 1 && !pot ? (
        <SelectField
          label={C.inAccount}
          value={accountId as string | null}
          options={savings.map((a) => ({
            value: a.id as string,
            label: a.name,
          }))}
          disabled={readOnly}
          onChange={(v) => setAccountId(v as Id)}
        />
      ) : null}
      {!pot ? (
        <AmountField
          label={C.balanceToday}
          value={balance}
          allowZero
          disabled={readOnly}
          errorText={errors.balance}
          onChange={(cents, error) => {
            setBalance(cents);
            setBalanceError(error);
          }}
        />
      ) : null}
      <AmountField
        label={C.target}
        optional
        value={target}
        disabled={readOnly}
        onChange={(cents) => setTarget(cents)}
      />
      {target !== null ? (
        <SelectField<MonthKey>
          monthAnchor={current}
          label={C.month}
          optional
          value={targetMonth}
          options={targetMonthOptions(current, pot?.targetMonth ?? null)}
          disabled={readOnly}
          onChange={setTargetMonth}
        />
      ) : null}
      <IconGrid legend={C.icon} value={icon} onChange={setIcon} />
    </FormFrame>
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
});
