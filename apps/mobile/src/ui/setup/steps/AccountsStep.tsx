// Step 2, _Comptes_ (setup.md § Step 2): the accounts with today's balance
// (the default one says so in its meta, which never repeats the name: audit
// S8), the loans under a small _Prêts_ heading with what's left to pay (S7),
// one add chip per type. A chip, a row or its `✎` opens the account sheet: _Nom_,
// _Solde aujourd’hui_ (_Reste à payer_ for a loan), and for a new loan
// _Mensualité_, _Prélevé le_, _Jusqu’à_ (its bill line goes into _Prêts_).
// At least one account to go on.
import {
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountRowView,
  type Cents,
  COMPTES_COPY,
  type Id,
  type MonthKey,
  newId,
  SCHEMA_MESSAGES,
  setupAccountRemoval,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useLocalStore } from "@/data/local-store";
import { stacksAt } from "../../font-scale";
import { textStyle } from "../../fonts";
import { writes } from "../../home/writes";
import {
  emptyLineForm,
  loanEndMonthOptions,
  validateLineForm,
} from "../../plan/line-form";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText, widenSeparators } from "../../pocket/MoneyText";
import { AmountField } from "../../system/AmountField";
import { Chip } from "../../system/Chip";
import { CrossFade } from "../../system/CrossFade";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { useFieldChain } from "../../system/field-chain";
import { haptic } from "../../system/haptics";
import { Icon, type SymbolName } from "../../system/Icon";
import { IconButton } from "../../system/IconButton";
import { Reveal } from "../../system/Reveal";
import { RingPressable } from "../../system/RingPressable";
import { RowMotion } from "../../system/RowMotion";
import { SelectField } from "../../system/SelectField";
import { Switch } from "../../system/Switch";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import { withOpacity } from "../../theme-map";
import {
  ACCOUNT_KIND_LOOK,
  ACCOUNT_KIND_ORDER,
  SETUP_COPY as C,
  editBalanceOf,
} from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { RemoveButton, useRemoval } from "../removal";
import { removeAccount, saveAccount } from "../writes";

type Sheet =
  | { mode: "new"; kind: AccountKind }
  | { mode: "edit"; account: AccountWithBalance };

export function AccountsStep() {
  const { colors } = useTheme();
  const { data } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const store = useLocalStore();
  const removal = useRemoval();
  const remove = (id: Id) => {
    if (!store) return;
    const on = { run: writes.run, state: () => store.state };
    void removal(COMPTES_COPY.accountDeleted, () => removeAccount(on, id));
  };
  const accounts = data.accounts.filter((a) => a.archivedAt === null);
  const ordered = [...accounts].sort((a, b) => a.sortOrder - b.sortOrder);
  const own = ordered.filter((a) => a.kind !== "loan");
  const loans = ordered.filter((a) => a.kind === "loan");
  const row = (account: AccountWithBalance) => (
    <AccountRow
      key={account.id}
      account={account}
      isDefault={account.id === data.settings.defaultAccountId}
      onEdit={() => setSheet({ mode: "edit", account })}
    />
  );

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          missing={accounts.length === 0 ? C.noAccount : null}
          onContinue={() => void advance("continue")}
        />
      }
    >
      {/* A list opens with its first row, the others in it. */}
      <RowMotion scope="both" gap={space[4]}>
        {own.length > 0 ? (
          <View key="own" style={styles.list}>
            <RowMotion scope="own">{own.map(row)}</RowMotion>
          </View>
        ) : null}
        {loans.length > 0 ? (
          <View key="loans" style={styles.list}>
            {/* A debt isn't read as money you have (audit S7). */}
            <Text
              accessibilityRole="header"
              style={[
                textStyle("titleSmall"),
                styles.heading,
                { color: colors.onSurface },
              ]}
            >
              {ACCOUNTS_COPY.sections.loans}
            </Text>
            <RowMotion scope="loans">{loans.map(row)}</RowMotion>
          </View>
        ) : null}
      </RowMotion>
      <View style={styles.chips}>
        {ACCOUNT_KIND_ORDER.map((kind) => (
          <Chip
            key={kind}
            label={ACCOUNT_KIND_LOOK[kind].chip}
            leading={<AddIcon />}
            onPress={() => setSheet({ mode: "new", kind })}
          />
        ))}
      </View>
      {sheet ? (
        <NewAccountSheet
          key={sheet.mode === "edit" ? sheet.account.id : sheet.kind}
          sheet={sheet}
          onClose={() => setSheet(null)}
          stays={(id) =>
            store
              ? (setupAccountRemoval(store.state, id)?.blocked ?? null)
              : null
          }
          onRemove={remove}
        />
      ) : null}
    </StepLayout>
  );
}

function AddIcon() {
  const { colors } = useTheme();
  return (
    <Icon name="add" size={size.iconInline} color={colors.onSurfaceVariant} />
  );
}

function AccountRow({
  account,
  isDefault,
  onEdit,
}: {
  account: AccountWithBalance;
  isDefault: boolean;
  onEdit: () => void;
}) {
  const { colors } = useTheme();
  const look = ACCOUNT_KIND_LOOK[account.kind];
  const meta =
    account.kind === "loan"
      ? C.leftToPay
      : accountRowView(account, { isDefault, potCount: 0 }).meta;
  // From 130 % the balance goes under the name, so neither is cut (G-32).
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const balance = (
    <CrossFade value={account.balance} align={stacked ? "start" : "end"}>
      <MoneyText cents={account.balance} kind="real" />
    </CrossFade>
  );
  return (
    <View style={styles.row}>
      {/* One TalkBack stop: name, meta, balance (MP-A3), which opens the
          sheet as the pots' and the lines' rows do; then the button. */}
      <RingPressable
        ring={{ radius: 0, inside: true }}
        accessible
        accessibilityRole="button"
        accessibilityHint={editBalanceOf(account.name)}
        onPress={onEdit}
        android_ripple={{
          color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        }}
        accessibilityLabel={[account.name, meta, spokenMoney(account.balance)]
          .filter(Boolean)
          .join(", ")}
        style={styles.rowMain}
      >
        <View
          style={[
            styles.avatar,
            { backgroundColor: colors.secondaryContainer },
          ]}
        >
          <Icon
            name={look.icon as SymbolName}
            color={colors.onSecondaryContainer}
          />
        </View>
        <View style={[styles.rowText, stacked ? styles.rowTall : null]}>
          <Text
            numberOfLines={stacked ? undefined : 1}
            style={[textStyle("bodyLarge"), { color: colors.onSurface }]}
          >
            {account.name}
          </Text>
          {stacked ? balance : null}
          <Reveal open={Boolean(meta)}>
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {meta ? widenSeparators(meta, textStyle("bodyMedium")) : null}
            </Text>
          </Reveal>
        </View>
        {stacked ? null : balance}
      </RingPressable>
      <IconButton
        icon="edit"
        label={editBalanceOf(account.name)}
        onPress={onEdit}
      />
    </View>
  );
}

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));
const NO_END = "none";

function NewAccountSheet({
  sheet,
  onClose,
  stays,
  onRemove,
}: {
  sheet: Sheet;
  onClose: () => void;
  /** Why this account can't be removed, or null. */
  stays: (id: Id) => string | null;
  onRemove: (id: Id) => void;
}) {
  const { data, today, current } = useSetup();
  const account = sheet.mode === "edit" ? sheet.account : null;
  const kind = account?.kind ?? (sheet.mode === "new" ? sheet.kind : "current");
  const loan = kind === "loan";
  const defaultAccountId = data.settings.defaultAccountId;
  const startName = account?.name ?? ACCOUNT_KIND_LOOK[kind].label;
  const startDefault =
    account !== null
      ? account.id === defaultAccountId
      : defaultAccountId === null && !loan;
  const [name, setName] = useState(startName);
  const field = useFieldChain<"name" | "balance" | "monthly">([
    "name",
    "balance",
    loan && !account && "monthly",
  ]);
  const [balance, setBalance] = useState<Cents | null>(
    account?.balance ?? null,
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [dueDay, setDueDay] = useState<string>("");
  const [endMonth, setEndMonth] = useState<MonthKey | null>(null);
  const [isDefault, setIsDefault] = useState(startDefault);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  // Chosen once per sheet, so a retry after a failure creates nothing twice.
  const [ids] = useState(() => ({
    account: newId(),
    group: newId(),
    line: newId(),
  }));
  const dirty =
    name !== startName ||
    balance !== (account?.balance ?? null) ||
    monthly !== null ||
    monthlyError !== null ||
    dueDay !== "" ||
    endMonth !== null ||
    isDefault !== startDefault;

  const loanLine = (groupId: string) =>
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

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setFormError(null);
    const next: Record<string, string> = {};
    if (name.trim() === "") next.name = SCHEMA_MESSAGES.accountName;
    if (balance === null)
      next.balance = balanceError ?? SCHEMA_MESSAGES.amountMissing;
    // Typed and not read: the loan would be saved without its payment (KD3).
    if (monthlyError) next.monthly = monthlyError;
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? ids.group);
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || balance === null) {
      haptic("reject");
      return;
    }
    setSaving(true);
    try {
      await saveAccount(api, {
        ids,
        account,
        name: name.trim(),
        kind,
        balance,
        today,
        isDefault,
        defaultAccountId,
        loanLine:
          loan && !account && monthly !== null
            ? (groupId) => {
                const line = loanLine(groupId);
                return line.ok ? line.body : null;
              }
            : null,
      });
      haptic("confirm");
      close();
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
      // Part of it may be stored: show it behind the sheet.
    } finally {
      setSaving(false);
    }
  };

  /** One that can't go says why here: the sheet stays, with what was typed. */
  const remove = (id: Id, close: () => void) => {
    const why = stays(id);
    setRefused(why);
    if (why !== null) {
      haptic("reject");
      return false;
    }
    close();
    onRemove(id);
    return true;
  };

  return (
    <FormSheet
      title={account ? account.name : ACCOUNT_KIND_LOOK[kind].label}
      dirty={dirty && !saving}
      onClose={onClose}
      action={(close) => (
        <>
          {account ? (
            <>
              <FormError gap={space[2]} message={refused} icon="error" />
              <RemoveButton
                disabled={saving}
                onPress={() => remove(account.id, close)}
              />
            </>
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
        label={C.name}
        value={name}
        readOnly={saving}
        errorText={errors.name ?? null}
        onChangeText={setName}
      />
      <AmountField
        {...field("balance")}
        // A new one has its name already: this is its first empty field.
        autoFocus={!account}
        label={loan ? C.leftToPay : C.balanceToday}
        value={balance}
        allowZero
        allowNegative={!loan}
        disabled={saving}
        errorText={errors.balance ?? null}
        onChange={(cents, error) => {
          setBalance(cents);
          setBalanceError(error);
        }}
      />
      {loan && !account ? (
        <>
          <AmountField
            {...field("monthly")}
            label={C.monthly}
            value={monthly}
            optional
            disabled={saving}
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
            disabled={saving}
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
            disabled={saving}
            onChange={(v) => setEndMonth(v === NO_END ? null : (v as MonthKey))}
          />
        </>
      ) : null}
      {!loan ? (
        <Switch
          label={C.defaultAccount}
          flush
          checked={isDefault}
          disabled={
            saving || (account !== null && account.id === defaultAccountId)
          }
          onChange={setIsDefault}
        />
      ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: -space[4] },
  heading: { paddingHorizontal: space[4] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingEnd: space[1],
  },
  avatar: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  rowMain: {
    flex: 1,
    alignSelf: "stretch",
    minWidth: 0,
    paddingStart: space[4],
    paddingEnd: space[3],
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTall: { paddingVertical: space[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
