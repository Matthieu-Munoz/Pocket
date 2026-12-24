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
  ApiError,
  accountFormTitle,
  accountKindOptions,
  accountKindProblem,
  accountMonthSentence,
  accountStartChoice,
  accountStartDayOf,
  budgetMonthOf,
  type Cents,
  COMPTES_COPY,
  formSaved,
  type Id,
  liveClosedMonths,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  newId,
  potFormTitle,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalStore } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { createOrPatch } from "../plan/create-or-patch";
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
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { FormError } from "../system/FormError";
import { useFieldChain } from "../system/field-chain";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { SharedAxis } from "../system/SharedAxis";
import { Switch } from "../system/Switch";
import { useSnackbar } from "../system/snackbar";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { undoAction } from "./account-sheet-save";
import { saveLoanLine } from "./loan-line";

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
  onSaved,
  error,
  children,
}: {
  title: string;
  dirty: boolean;
  saving: boolean;
  /** A successful save either closes the route or advances to its pot. */
  onSave: () => Promise<boolean>;
  onSaved?: (() => void) | undefined;
  error: string | null;
  children: ReactNode;
}) {
  const [left, setLeft] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const disablePrevention = usePreventRemove(
    !left && (dirty || saving),
    ({ repeat }) => {
      if (locked.current) return;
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
  // Retry takes the same path as the footer. A tap can arrive before the
  // loading state reaches the button, including during a local store change.
  const submit = async () => {
    if (locked.current || !mounted.current || left) return;
    locked.current = true;
    if (!(await onSave())) {
      locked.current = false;
      haptic("reject");
      return;
    }
    haptic("confirm");
    if (!mounted.current) return;
    if (onSaved) onSaved();
    else leave();
  };
  return (
    <View style={styles.screen}>
      <Screen
        title={title}
        navIcon="close"
        onBack={() => {
          if (locked.current || left) return;
          if (dirty) setDiscard(() => leave);
          else leave();
        }}
      >
        <ScreenScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Arrive index={0} style={styles.fields}>
            <FormError
              gap={space[4]}
              message={error}
              onRetry={() => void submit()}
            />
            {children}
          </Arrive>
        </ScreenScrollView>
        <BottomBar>
          <Button
            variant="primary"
            label={C.save}
            fullWidth
            loading={saving}
            onPress={() => void submit()}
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

/** Says what a form saved, once it has left, with _Annuler_ to take it back. */
function useFormSaved() {
  const store = useLocalStore();
  const snackbar = useSnackbar();
  return (save: Parameters<typeof formSaved>[1], undo = true) => {
    if (!store) return;
    const { message, problem, commands } = formSaved(store.state, save);
    snackbar.show({
      message,
      action: undo
        ? undoAction(
            store,
            snackbar.show,
            () => commands(store.state),
            () => problem(store.state),
          )
        : undefined,
    });
  };
}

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
    <Arrival>
      <AccountForm
        account={account}
        asksPayment={
          account === null ||
          // A loan made without its payment takes it later (AC-31).
          (account.balance > 0 &&
            !data.lines.some(
              (l) => l.kind === "bill" && l.loanAccountId === account.id,
            ))
        }
        pots={data.pots}
        kind={account?.kind ?? (props.mode === "new" ? props.kind : "current")}
        defaultAccountId={data.settings.defaultAccountId}
        firstGroupId={data.groups[0]?.id ?? null}
        rules={rules}
        closes={data.closes}
        current={budgetMonthOf(deviceToday(), rules)}
      />
    </Arrival>
  );
}

/**
 * _Début du mois_, after the account's own changes (owner round 3, design
 * §4): nothing when the account already stands on it, as stored now (an
 * earlier press may have written it).
 */
async function saveAccountStart(id: Id, choice: string): Promise<void> {
  const { accounts } = await api.accountsList();
  const account = accounts.find((a) => a.id === id && !a.archivedAt);
  if (!account) throw new ApiError(404, "not_found", COMPTES_COPY.goneAccount);
  if (accountStartChoice(account.monthStart) === choice) return;
  await api.accountsMonthStart({
    params: { id },
    body: { startDay: accountStartDayOf(choice) },
  });
}

function AccountForm({
  account,
  asksPayment = true,
  pots = [],
  kind,
  defaultAccountId,
  firstGroupId,
  rules,
  closes,
  current,
  onCreated,
}: {
  account: AccountWithBalance | null;
  /** A loan's _Mensualité_, _Prélevé le_ and _Jusqu’à_. */
  asksPayment?: boolean;
  /** Every stored pot: a savings account with some keeps its type. */
  pots?: readonly { accountId: Id }[];
  kind: AccountKind;
  defaultAccountId: Id | null;
  firstGroupId: Id | null;
  rules: MonthStartRule[];
  closes: readonly MonthClose[];
  current: MonthKey;
  onCreated?: (id: Id) => void;
}) {
  const { colors } = useTheme();
  const loan = kind === "loan";
  const announce = useFormSaved();
  // A failed month-start write does not invalidate the account already
  // stored. Changed fields still take the normal createOrPatch path.
  const savedAccount = useRef<{
    name: string;
    type: AccountKind;
    balance: Cents | null;
    isDefault: boolean;
  } | null>(null);
  const startName = account?.name ?? ACCOUNT_KIND_LOOK[kind].label;
  const startDefault =
    account !== null
      ? account.id === defaultAccountId
      : defaultAccountId === null && !loan;
  const [name, setName] = useState(startName);
  const field = useFieldChain<"name" | "balance" | "monthly">([
    "name",
    !account && "balance",
    loan && asksPayment && "monthly",
  ]);
  // A made account's type can be put right; a loan stays one.
  const [type, setType] = useState(kind);
  const typeProblem = account ? accountKindProblem(account, type, pots) : null;
  const [balance, setBalance] = useState<Cents | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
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
    type !== kind ||
    balance !== null ||
    monthly !== null ||
    monthlyError !== null ||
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
    if (monthlyError) next.monthly = monthlyError;
    if (typeProblem) return false;
    if (loan && asksPayment && monthly !== null) {
      const check = loanLine(firstGroupId ?? ids.group);
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return false;
    setSaving(true);
    const loanLineBody =
      loan && monthly !== null
        ? (groupId: Id) => {
            const line = loanLine(groupId);
            return line.ok ? line.body : null;
          }
        : null;
    try {
      const previous = savedAccount.current;
      if (
        loan ||
        !previous ||
        previous.name !== name.trim() ||
        previous.type !== type ||
        previous.balance !== balance ||
        previous.isDefault !== isDefault
      ) {
        if (account) {
          await api.accountsPatch({
            params: { id: account.id },
            body: {
              name: name.trim(),
              ...(type === kind ? null : { kind: type }),
            },
          });
          if (loan && asksPayment)
            await saveLoanLine(api, {
              loan: account.id,
              ids,
              line: loanLineBody,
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
            loanLine: loanLineBody,
          });
        }
        savedAccount.current = {
          name: name.trim(),
          type,
          balance,
          isDefault,
        };
      }
      if (!loan && picked !== null)
        await saveAccountStart(account?.id ?? ids.account, picked);
      // The first step of a pot is said with the pot.
      if ((dirty || !account) && !onCreated)
        announce(
          {
            kind: loan ? "loan" : "account",
            id: account?.id ?? ids.account,
            before: account && { name: account.name, kind: account.kind },
            previousDefault: defaultAccountId,
            ...(loanLineBody && { made: ids }),
          },
          // _Début du mois_ keeps its history: no way back to offer (AC-75).
          account === null || start === storedStart,
        );
      return true;
    } catch (error) {
      // Saved, the form leaves as it is: only a failure gives its fields back.
      setSaving(false);
      setFormError(writeErrorMessage(error));
      return false;
    }
  };

  const readOnly = saving;
  const isTheDefault = account !== null && account.id === defaultAccountId;
  return (
    <FormFrame
      title={accountFormTitle(kind, account !== null)}
      dirty={dirty}
      saving={saving}
      onSave={save}
      error={formError}
      onSaved={onCreated ? () => onCreated(ids.account) : undefined}
    >
      {onCreated ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {C.noSavingsAccount}
        </Text>
      ) : null}
      <TextField
        {...field("name")}
        label={C.name}
        value={name}
        readOnly={readOnly}
        errorText={errors.name ?? null}
        onChangeText={setName}
      />
      {account && !loan ? (
        <SelectField<AccountKind>
          label={COMPTES_COPY.kind}
          value={type}
          options={accountKindOptions}
          errorText={typeProblem}
          disabled={readOnly}
          onChange={setType}
        />
      ) : null}
      {!account ? (
        <AmountField
          {...field("balance")}
          // Its name is there already: the first empty field.
          autoFocus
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
      {loan && asksPayment ? (
        <>
          <AmountField
            {...field("monthly")}
            label={C.monthly}
            value={monthly}
            optional
            disabled={readOnly}
            errorText={errors.monthly ? monthlyError : null}
            onChange={(cents, error) => {
              setMonthly(cents);
              setMonthlyError(error);
            }}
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
          flush
          checked={isDefault}
          disabled={readOnly || isTheDefault}
          // Why it can't be turned off here (AM19).
          supportingText={
            isTheDefault ? ACCOUNTS_COPY.defaultAccountReason : undefined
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
  const rules = rulesOrDefault(data.rules, deviceToday());
  const current = budgetMonthOf(deviceToday(), rules);
  if (props.mode === "new")
    return (
      <Arrival>
        <NewPot
          data={data}
          savings={savings}
          requested={props.accountId}
          rules={rules}
          current={current}
        />
      </Arrival>
    );
  return (
    <Arrival>
      <PotForm
        pot={pot}
        savings={savings}
        startAccount={pot?.accountId ?? null}
        current={current}
      />
    </Arrival>
  );
}

/** The account first, then its pot. */
const onward = () => 1 as const;

/** Decide only once the store is ready. Creating the account publishes it
 * before its optional month-start write finishes. Wait for explicit success
 * before replacing this form, even when a second savings account syncs in. */
function NewPot({
  data,
  savings,
  requested,
  rules,
  current,
}: {
  data: LocalData;
  savings: readonly AccountWithBalance[];
  requested: Id | null;
  rules: MonthStartRule[];
  current: MonthKey;
}) {
  const [parent, setParent] = useState<Id | null>(
    () => savings.find((a) => a.id === requested)?.id ?? savings[0]?.id ?? null,
  );
  return (
    <SharedAxis
      at={parent === null ? "account" : "pot"}
      direction={onward}
      style={styles.screen}
    >
      {parent === null ? (
        <AccountForm
          account={null}
          kind="savings"
          defaultAccountId={data.settings.defaultAccountId}
          firstGroupId={data.groups[0]?.id ?? null}
          rules={rules}
          closes={data.closes}
          current={current}
          onCreated={setParent}
        />
      ) : (
        <PotForm
          pot={null}
          savings={savings}
          startAccount={parent}
          current={current}
        />
      )}
    </SharedAxis>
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
  const announce = useFormSaved();
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState<Id | null>(startAccount);
  const [balance, setBalance] = useState<Cents | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [target, setTarget] = useState<Cents | null>(pot?.targetAmount ?? null);
  const [targetMonth, setTargetMonth] = useState<MonthKey | null>(
    pot?.targetMonth ?? null,
  );
  const field = useFieldChain<"name" | "balance" | "target">([
    "name",
    !pot && "balance",
    "target",
  ]);
  const [icon, setIcon] = useState(pot?.icon ?? "savings");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newPotId] = useState(newId);
  const selected = savings.find((a) => a.id === accountId);
  const dirty =
    name !== (pot?.name ?? "") ||
    balance !== null ||
    targetError !== null ||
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
    if (
      targetError ||
      name.trim() === "" ||
      (!pot && (balance === null || !accountId))
    )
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
          create: async () => {
            const { accounts } = await api.accountsList();
            if (
              !accounts.some(
                (a) =>
                  a.id === accountId &&
                  a.kind === "savings" &&
                  a.archivedAt === null,
              )
            )
              throw new ApiError(404, "not_found", COMPTES_COPY.goneAccount);
            return api.potsCreate({
              body: { id, ...fields, startingBalance: balance, accountId },
            });
          },
          patch: () => api.potsPatch({ params: { id }, body: fields }),
        });
      }
      if (dirty || !pot)
        announce({
          kind: "pot",
          id: pot?.id ?? newPotId,
          before: pot && {
            name: pot.name,
            icon: pot.icon,
            targetAmount: pot.targetAmount,
            targetMonth: pot.targetMonth,
          },
          previousDefault: null,
        });
      return true;
    } catch (error) {
      // Saved, the form leaves as it is: only a failure gives its fields back.
      setSaving(false);
      setFormError(writeErrorMessage(error));
      return false;
    }
  };

  const readOnly = saving;
  return (
    <FormFrame
      title={potFormTitle(pot !== null)}
      dirty={dirty}
      saving={saving}
      onSave={save}
      error={formError}
    >
      {!pot && savings.length === 0 ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {C.noSavingsAccount}
        </Text>
      ) : null}
      <TextField
        {...field("name")}
        autoFocus={!pot}
        label={C.name}
        value={name}
        readOnly={readOnly}
        errorText={errors.name}
        onChangeText={setName}
      />
      {!pot && savings.length > 0 && (!selected || savings.length > 1) ? (
        <SelectField
          label={C.inAccount}
          value={selected?.id ?? null}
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
          {...field("balance")}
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
        {...field("target")}
        label={C.target}
        optional
        value={target}
        disabled={readOnly}
        errorText={submitted ? targetError : null}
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
          disabled={readOnly}
          onChange={setTargetMonth}
        />
      </Reveal>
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
  },
  fields: { gap: space[4] },
});
