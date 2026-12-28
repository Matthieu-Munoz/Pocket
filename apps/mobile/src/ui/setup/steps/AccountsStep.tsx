// Step 2, _Tes comptes aujourd’hui_ (onboarding design § Setup): each account
// with today's balance typed in its row (the default one says so in its meta,
// which never repeats the name: audit S8), the loans under a small _Prêts_
// heading with what's left to pay (S7), and the kinds that can still be
// added, one tap each. The rows are drafts until _Continuer_
// (`account-drafts.ts`). The name opens the account's sheet: _Nom_, _Solde
// aujourd’hui_ (_Reste à payer_ for a loan), _Compte par défaut_,
// _Supprimer_; a new loan's adds _Mensualité_, _Prélevé le_, _Jusqu’à_ (its
// bill line goes into _Prêts_), and saves at once. At least one account to
// go on.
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
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalStore } from "@/data/local-store";
import { stacksAt } from "../../font-scale";
import { objectTextStyle, textStyle } from "../../fonts";
import { focusOn } from "../../objects/focus";
import { noteOwnChange } from "../../own-change";
import { invalidAnnouncement } from "../../plan/form-errors";
import {
  emptyLineForm,
  loanEndMonthOptions,
  validateLineForm,
} from "../../plan/line-form";
import { runOn } from "../../plan/local-api";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText, widenSeparators } from "../../pocket/MoneyText";
import { AmountField } from "../../system/AmountField";
import { CrossFade } from "../../system/CrossFade";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { useFieldChain } from "../../system/field-chain";
import { haptic } from "../../system/haptics";
import { Icon, type SymbolName } from "../../system/Icon";
import { Pressable } from "../../system/Pressable";
import { Reveal } from "../../system/Reveal";
import { RingPressable } from "../../system/RingPressable";
import { RowMotion } from "../../system/RowMotion";
import { SelectField } from "../../system/SelectField";
import { Switch } from "../../system/Switch";
import { TextField } from "../../system/TextField";
import { useTheme } from "../../theme";
import { withOpacity } from "../../theme-map";
import {
  type AccountsDraft,
  accountRows,
  defaultIdOf,
  kindsLeft,
  newDraft,
  saveAccountDrafts,
  startingDraft,
} from "../account-drafts";
import { ACCOUNT_KIND_LOOK, SETUP_COPY as C } from "../copy";
import { useSetupDraft } from "../drafts";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { RemoveButton, useRemoval } from "../removal";
import { removeAccount, saveAccount } from "../writes";
import { Pick, Picks } from "./Pick";

type Sheet = { mode: "loan" } | { mode: "edit"; id: Id };
type Problems = Readonly<Record<Id, string>>;
function without<T>(all: Readonly<Record<Id, T>>, id: Id): Record<Id, T> {
  const { [id]: _, ...rest } = all;
  return rest as Record<Id, T>;
}

/**
 * What a sheet saves, its fields read. A balance left empty is 0 here, not
 * null: a row in error holds null, and would keep the text it couldn't read.
 */
type SheetSave = {
  name: string;
  balance: Cents;
  isDefault: boolean;
};

export function AccountsStep() {
  const { data, today } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const store = useLocalStore();
  const removal = useRemoval();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [blank, setBlank] = useState(() => newDraft("current"));
  const [kept, setKept] = useSetupDraft("accounts");
  /** What is wrong with a balance, by account. */
  const [problems, setProblems] = useState<Problems>({});
  /** Said in the rows once _Continuer_ is pressed. */
  const [told, setTold] = useState(false);
  /** The row just added: its balance is asked for at once. */
  const [added, setAdded] = useState<Id | null>(null);
  const inputs = useRef(new Map<Id, TextInputInstance>());
  const picks = useRef(new Map<AccountKind, HostInstance>());

  const accounts = data.accounts.filter((a) => a.archivedAt === null);
  const storedDefault = data.settings.defaultAccountId;
  const draft = kept ?? startingDraft(accounts, blank);
  const change = (next: (now: AccountsDraft) => AccountsDraft) =>
    setKept((now) => next(now ?? startingDraft(accounts, blank)));
  const rows = accountRows(accounts, draft, today);
  const loans = accounts
    .filter((a) => a.kind === "loan")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const defaultId = defaultIdOf(rows, draft, storedDefault);
  const field = useFieldChain<Id>(rows.map((r) => r.id));

  // _Réessayer_ comes from an earlier render: it saves what is here now.
  const latest = useRef({ draft, problems, rows });
  useEffect(() => {
    latest.current = { draft, problems, rows };
  });

  const setProblem = (id: Id, problem: string | null) =>
    setProblems((now) =>
      problem === null ? without(now, id) : { ...now, [id]: problem },
    );
  const setBalance = (
    id: Id,
    balance: Cents | null,
    problem: string | null,
  ) => {
    setProblem(id, problem);
    change(({ added, balances }) =>
      added.some((a) => a.id === id)
        ? {
            added: added.map((a) => (a.id === id ? { ...a, balance } : a)),
            balances,
          }
        : {
            added,
            // One that can't be read doesn't wait: the stored one shows again.
            balances:
              problem === null
                ? { ...balances, [id]: balance }
                : without(balances, id),
          },
    );
  };
  /** What a balance's field holds. */
  const typed = (row: { id: Id; balance: Cents | null }) =>
    problems[row.id] === undefined ? row.balance : null;
  const drop = (id: Id) => {
    setProblem(id, null);
    change(({ added, balances }) => ({
      added: added.filter((a) => a.id !== id),
      balances: without(balances, id),
    }));
  };

  const add = (kind: AccountKind) => {
    if (kind === "loan") return setSheet({ mode: "loan" });
    const account = newDraft(kind);
    // Kept here until _Continuer_, and the person's own all the same.
    noteOwnChange();
    setAdded(account.id);
    change(({ added, balances }) => ({
      added: [...added, account],
      balances,
    }));
  };

  const remove = (id: Id, kind: AccountKind) => {
    const toPick = () => focusOn(() => picks.current.get(kind));
    if (!store?.state.get("account", id)) {
      noteOwnChange();
      drop(id);
      return toPick();
    }
    const on = {
      run: (command: Parameters<typeof runOn>[1]) => runOn(store, command),
      state: () => store.state,
    };
    void removal(COMPTES_COPY.accountDeleted, async () => {
      const undo = await removeAccount(on, id);
      drop(id);
      toPick();
      return undo;
    });
  };

  /** The sheet of an account in a row: a draft changes here, a stored one there. */
  const saveRow = async ({ id, kind }: AccountWithBalance, save: SheetSave) => {
    const { name, balance, isDefault } = save;
    if (draft.added.some((a) => a.id === id)) {
      noteOwnChange();
      change(({ added, balances }) => ({
        added: added.map((a) =>
          a.id === id
            ? {
                ...a,
                name,
                balance,
                isDefault: isDefault && id !== storedDefault,
              }
            : isDefault
              ? { ...a, isDefault: false }
              : a,
        ),
        balances,
      }));
      return setProblem(id, null);
    }
    await saveAccount(api, {
      ids: { account: id, group: id, line: id },
      account: { id },
      kind,
      name,
      balance,
      today,
      isDefault,
      defaultAccountId: storedDefault,
      loanLine: null,
    });
    setProblem(id, null);
    change(({ added, balances }) => ({
      added: isDefault ? added.map((a) => ({ ...a, isDefault: false })) : added,
      balances: without(balances, id),
    }));
  };

  const save = async () => {
    const now = latest.current;
    const wrong = now.rows.filter((r) => now.problems[r.id] !== undefined);
    if (wrong[0]) {
      setTold(true);
      haptic("reject");
      const said = invalidAnnouncement(wrong.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      inputs.current.get(wrong[0].id)?.focus();
      return false;
    }
    setTold(false);
    // Kept with its ids: another press after a failure makes no second copy.
    setKept(() => now.draft);
    await saveAccountDrafts(api, now.draft, {
      today,
      defaultAccountId: storedDefault,
    });
  };

  const currents = rows.filter((r) => r.kind === "current").length;
  const editing =
    sheet?.mode === "edit"
      ? ([...loans, ...rows.map((r) => r.account)].find(
          (a) => a.id === sheet.id,
        ) ?? null)
      : null;
  const editedRow = rows.find((r) => r.id === editing?.id);

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          missing={rows.length === 0 && loans.length === 0 ? C.noAccount : null}
          onContinue={() =>
            void advance(save, () => {
              setKept(() => null);
              setBlank(newDraft("current"));
            })
          }
        />
      }
    >
      <View>
        <RowMotion scope="own">
          {rows.map((row, i) => {
            const { ref, onNext } = field(row.id);
            return (
              <Row
                key={row.id}
                account={row.account}
                first={i === 0}
                meta={
                  accountRowView(row.account, {
                    // The one current account needs no word on it.
                    isDefault:
                      row.id === defaultId &&
                      (row.kind !== "current" || currents > 1),
                    potCount: 0,
                  }).meta
                }
                onOpen={() => {
                  if (!busy) setSheet({ mode: "edit", id: row.id });
                }}
                // The whole end of the row is the field's target.
                onEnd={() => inputs.current.get(row.id)?.focus()}
              >
                <AmountField
                  ref={(input) => {
                    ref(input);
                    if (input) inputs.current.set(row.id, input);
                    else inputs.current.delete(row.id);
                  }}
                  onNext={onNext}
                  autoFocus={row.id === added}
                  inRow
                  // Left empty, it is 0.
                  blank
                  label={row.name}
                  placeholder="0"
                  value={typed(row)}
                  allowZero
                  allowNegative
                  disabled={busy}
                  errorText={told ? (problems[row.id] ?? null) : null}
                  onChange={(cents, problem) =>
                    setBalance(row.id, cents, problem)
                  }
                />
              </Row>
            );
          })}
        </RowMotion>
        <Loans
          loans={loans}
          onOpen={(id) => {
            if (!busy) setSheet({ mode: "edit", id });
          }}
        />
        <Picks>
          {kindsLeft(rows).map((kind) => (
            <Pick
              key={kind}
              ref={(view) => {
                if (view) picks.current.set(kind, view);
                else picks.current.delete(kind);
              }}
              icon={ACCOUNT_KIND_LOOK[kind].icon}
              label={ACCOUNT_KIND_LOOK[kind].pick}
              onPress={() => {
                if (!busy) add(kind);
              }}
            />
          ))}
        </Picks>
      </View>
      {sheet?.mode === "loan" || editing ? (
        <NewAccountSheet
          key={editing?.id ?? "loan"}
          account={editing}
          balance={editedRow ? typed(editedRow) : (editing?.balance ?? null)}
          problem={editing ? (problems[editing.id] ?? null) : null}
          defaultId={defaultId}
          saveRow={editedRow ? saveRow : null}
          onClose={() => setSheet(null)}
          stays={(id) =>
            store?.state.get("account", id)
              ? (setupAccountRemoval(store.state, id)?.blocked ?? null)
              : null
          }
          onRemove={remove}
        />
      ) : null}
    </StepLayout>
  );
}

/** A debt isn't read as money you have (audit S7). */
function Loans({
  loans,
  onOpen,
}: {
  loans: readonly AccountWithBalance[];
  onOpen: (id: Id) => void;
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <Reveal open={loans.length > 0}>
      <View style={styles.loans}>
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
        <RowMotion scope="loans">
          {loans.map((loan, i) => (
            <Row
              key={loan.id}
              account={loan}
              first={i === 0}
              meta={ACCOUNTS_COPY.remaining}
              said={spokenMoney(loan.balance)}
              onOpen={() => onOpen(loan.id)}
            >
              <CrossFade value={loan.balance} align={stacked ? "start" : "end"}>
                <MoneyText cents={loan.balance} kind="real" />
              </CrossFade>
            </Row>
          ))}
        </RowMotion>
      </View>
    </Reveal>
  );
}

/**
 * An account: its icon and its name with a few words, which open its sheet,
 * then `children` at the end (its balance). From 130 % the end goes under the
 * name, so neither is cut (G-32).
 */
function Row({
  account: { kind, name },
  first,
  meta,
  said,
  onOpen,
  onEnd,
  children,
}: {
  account: AccountWithBalance;
  first: boolean;
  meta: string | null;
  /** The end's words, where it is no control of its own. */
  said?: string;
  onOpen: () => void;
  onEnd?: () => void;
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View
      style={[
        styles.row,
        first ? null : [styles.ruled, { borderTopColor: pocket.rule }],
        stacked && styles.stacked,
      ]}
    >
      <RingPressable
        ring={{ radius: corner.small }}
        accessibilityRole="button"
        accessibilityLabel={[name, meta, said].filter(Boolean).join(", ")}
        onPress={onOpen}
        android_ripple={{
          color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        }}
        style={[styles.name, stacked && styles.alone]}
      >
        <Icon
          name={ACCOUNT_KIND_LOOK[kind].icon as SymbolName}
          color={pocket.ink}
        />
        <View style={styles.words}>
          <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
            {name}
          </Text>
          <Reveal open={Boolean(meta)}>
            <Text style={[styles.meta, { color: pocket.pencil }]}>
              {meta ? widenSeparators(meta, styles.meta) : null}
            </Text>
          </Reveal>
        </View>
      </RingPressable>
      {onEnd ? (
        <Pressable accessible={false} onPress={onEnd} style={styles.end}>
          {children}
        </Pressable>
      ) : (
        <View
          importantForAccessibility="no-hide-descendants"
          style={styles.end}
        >
          {children}
        </View>
      )}
    </View>
  );
}

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));
const NO_END = "none";

/** The account whose name was pressed, waiting or stored, or a new loan (`account` null). */
function NewAccountSheet({
  account,
  balance: startBalance,
  problem,
  defaultId,
  saveRow,
  onClose,
  stays,
  onRemove,
}: {
  account: AccountWithBalance | null;
  /** As its row has it: null where nothing is typed, or nothing that can be read. */
  balance: Cents | null;
  /** What is wrong with the row's balance: it is asked for here too. */
  problem: string | null;
  /** The account by default, waiting ones included. */
  defaultId: Id | null;
  /** Saves an account that has a row; null for a loan. */
  saveRow:
    | ((account: AccountWithBalance, save: SheetSave) => Promise<void>)
    | null;
  onClose: () => void;
  /** Why this account can't be removed, or null. */
  stays: (id: Id) => string | null;
  onRemove: (id: Id, kind: AccountKind) => void;
}) {
  const { data, today, current } = useSetup();
  const kind = account?.kind ?? "loan";
  const loan = kind === "loan";
  // A loan's payment is stored at once, and can only name an account that
  // is: with none stored, it goes by the default one.
  const defaultAccountId = data.settings.defaultAccountId;
  const startName = account?.name ?? ACCOUNT_KIND_LOOK[kind].label;
  const startDefault = account !== null && account.id === defaultId;
  const [name, setName] = useState(startName);
  const field = useFieldChain<"name" | "balance" | "monthly">([
    "name",
    "balance",
    loan && !account && "monthly",
  ]);
  const [balance, setBalance] = useState<Cents | null>(startBalance);
  const [balanceError, setBalanceError] = useState<string | null>(problem);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [dueDay, setDueDay] = useState<string>("");
  const [endMonth, setEndMonth] = useState<MonthKey | null>(null);
  const [isDefault, setIsDefault] = useState(startDefault);
  const [errors, setErrors] = useState<Record<string, string>>(
    problem === null ? {} : { balance: problem },
  );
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
    balance !== startBalance ||
    balanceError !== problem ||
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
    // Left empty, an account's is 0; one that can't be read, or a loan's, is not.
    if (balance === null && (balanceError !== null || loan))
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
    if (Object.keys(next).length > 0) {
      haptic("reject");
      return;
    }
    setSaving(true);
    try {
      if (account && saveRow)
        await saveRow(account, {
          name: name.trim(),
          balance: balance ?? 0,
          isDefault,
        });
      else
        await saveAccount(api, {
          ids,
          account,
          name: name.trim(),
          kind,
          balance: balance ?? 0,
          today,
          isDefault: false,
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
  const remove = ({ id }: AccountWithBalance, close: () => void) => {
    const why = stays(id);
    setRefused(why);
    if (why !== null) {
      haptic("reject");
      return false;
    }
    close();
    onRemove(id, kind);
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
                onPress={() => remove(account, close)}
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
        blank={!loan}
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
          disabled={saving || startDefault}
          onChange={setIsDefault}
        />
      ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listOneLine,
    paddingHorizontal: space["1half"],
    columnGap: space[3],
  },
  ruled: { borderTopWidth: size.hairline },
  stacked: { flexWrap: "wrap", paddingBottom: space[2] },
  name: {
    // Its width is what changes with the text's size, not a `flexBasis`: the
    // view keeps its first one. It doesn't shrink, or the end wouldn't wrap.
    flexGrow: 1,
    width: 0,
    minWidth: 0,
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  // The whole line: the end wraps under it.
  alone: { width: "100%" },
  words: { flex: 1, minWidth: 0, paddingVertical: space["1half"] },
  meta: { ...objectTextStyle("detail"), lineHeight: lock.lineHeight.tight },
  end: {
    marginStart: "auto",
    minHeight: size.touchTarget,
    justifyContent: "center",
  },
  loans: { marginTop: space[4] },
  heading: { paddingHorizontal: space["1half"] },
});
