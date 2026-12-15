// Step 2, _Comptes_ (setup.md § Step 2): the accounts with today's balance
// (the default one says so in its meta), the loans with what's left to pay,
// one add chip per type. A chip or `✎` opens the account sheet: _Nom_,
// _Solde aujourd’hui_ (_Reste à payer_ for a loan), and for a new loan
// _Mensualité_, _Prélevé le_, _Jusqu’à_ (its bill line goes into _Prêts_).
// At least one account to go on.
import {
  type AccountKind,
  type AccountWithBalance,
  type Cents,
  type MonthKey,
  newId,
  SCHEMA_MESSAGES,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../../fonts";
import { FormError } from "../../plan/FormError";
import { FormSheet, SheetButton } from "../../plan/FormSheet";
import {
  emptyLineForm,
  loanEndMonthOptions,
  validateLineForm,
} from "../../plan/line-form";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText } from "../../pocket/MoneyText";
import { AmountField } from "../../system/AmountField";
import { Chip } from "../../system/Chip";
import { Icon, type SymbolName } from "../../system/Icon";
import { IconButton } from "../../system/IconButton";
import { SelectField } from "../../system/SelectField";
import { Switch } from "../../system/Switch";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import {
  ACCOUNT_KIND_LOOK,
  ACCOUNT_KIND_ORDER,
  SETUP_COPY as C,
  defaultMeta,
  editBalanceOf,
} from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { saveAccount } from "../writes";

type Sheet =
  | { mode: "new"; kind: AccountKind }
  | { mode: "edit"; account: AccountWithBalance };

export function AccountsStep() {
  const { data } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const accounts = data.accounts.filter((a) => a.archivedAt === null);
  const ordered = [...accounts].sort(
    (a, b) =>
      Number(a.kind === "loan") - Number(b.kind === "loan") ||
      a.sortOrder - b.sortOrder,
  );

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          continueDisabled={accounts.length === 0}
          onContinue={() => void advance("continue")}
        />
      }
    >
      {ordered.length > 0 ? (
        <View style={styles.list}>
          {ordered.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              isDefault={account.id === data.settings.defaultAccountId}
              onEdit={() => setSheet({ mode: "edit", account })}
            />
          ))}
        </View>
      ) : null}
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
        <AccountSheet
          key={sheet.mode === "edit" ? sheet.account.id : sheet.kind}
          sheet={sheet}
          onClose={() => setSheet(null)}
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
      : isDefault
        ? defaultMeta(look.label)
        : look.label;
  return (
    <View style={styles.row}>
      {/* One TalkBack stop: name, meta, balance (MP-A3); then the button. */}
      <View
        accessible
        accessibilityLabel={`${account.name}, ${meta}, ${spokenMoney(account.balance)}`}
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
        <View style={styles.rowText}>
          <Text
            numberOfLines={1}
            style={[textStyle("bodyLarge"), { color: colors.onSurface }]}
          >
            {account.name}
          </Text>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {meta}
          </Text>
        </View>
        <MoneyText cents={account.balance} kind="real" />
      </View>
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

function AccountSheet({
  sheet,
  onClose,
}: {
  sheet: Sheet;
  onClose: () => void;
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
  const [balance, setBalance] = useState<Cents | null>(
    account?.balance ?? null,
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [dueDay, setDueDay] = useState<string>("");
  const [endMonth, setEndMonth] = useState<MonthKey | null>(null);
  const [isDefault, setIsDefault] = useState(startDefault);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? ids.group);
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || balance === null) return;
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
      close();
    } catch (error) {
      setFormError(writeErrorMessage(error));
      // Part of it may be stored: show it behind the sheet.
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={account ? account.name : ACCOUNT_KIND_LOOK[kind].label}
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
        icon="error"
        onRetry={() => void save(lastClose.current)}
      />
      <TextField
        label={C.name}
        value={name}
        readOnly={saving}
        errorText={errors.name ?? null}
        onChangeText={setName}
      />
      <AmountField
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
            label={C.monthly}
            value={monthly}
            disabled={saving}
            onChange={(cents) => setMonthly(cents)}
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingStart: space[4],
    paddingEnd: space[1],
    gap: space[3],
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
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  rowText: { flex: 1, minWidth: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
