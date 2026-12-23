import type { AccountWithBalance } from "../../api/accounts";
import {
  addDays,
  type Cents,
  type Id,
  type IsoDate,
} from "../../domain/primitives";
import {
  type AccountForecast,
  accountTimeline,
} from "../../engine/comptes-path";
import { accountWarnings, savingsGroups } from "../../engine/comptes-warning";
import type { MonthInput } from "../../engine/types";
import { formatDayMonth } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import type { AccountsBundle } from "../../views/accounts";
import { ACCOUNTS_COPY, comptesBadge } from "../accounts";
import {
  homeAccountSelection,
  todayAccountRow,
} from "../objects/account-objects";
import {
  checkedDate,
  datedHistory,
  dayReading,
  movementName,
  upcomingView,
  visibilityChange,
} from "./account";
import { COMPTES_COPY } from "./copy";
import { debtViews } from "./debt";
import { potView } from "./pot";
import { comptesSlips } from "./slips";

export type Selection = { kind: "account" | "pot"; id: Id };

/** Why a detail isn't there, and what its address opens instead: a loan opens
 * in its place on Comptes, an archived account or pot in _Comptes archivés_. */
export type GoneInstead = { kind: "loan"; id: Id } | { kind: "archived" };

type Warning = ReturnType<typeof accountWarnings>[number];

export function warningSlip(warning: Warning, today: IsoDate) {
  const { name, day, alreadyBelow, overdraft, source } = warning;
  const title = alreadyBelow ? `${name} sous zéro` : `${name} trop juste`;
  const detail = alreadyBelow
    ? `${formatMoney(overdraft)} de découvert`
    : day === today
      ? "dès aujourd’hui"
      : day === addDays(today, 1)
        ? "à partir de demain"
        : `à partir du ${formatDayMonth(day)}`;
  const button = source ? "Virer" : "Voir";
  return {
    ...warning,
    key: "low" as const,
    title,
    detail,
    button,
    spoken: source ? `Virer vers ${name}` : `Voir ${name}`,
    spokenDetail: alreadyBelow
      ? `${spokenMoney(overdraft)} de découvert`
      : detail,
    action: source
      ? {
          kind: "transfer" as const,
          origin: "warning" as const,
          accountId: source.accountId,
          potId: source.potId,
          toAccountId: warning.id,
          toPotId: null,
          amount: warning.amount,
        }
      : { kind: "account" as const, id: warning.id },
  };
}

function total(amount: Cents) {
  return { amount, text: formatMoney(amount), spoken: spokenMoney(amount) };
}

function accountRow(account: AccountWithBalance) {
  const row = todayAccountRow(account);
  return {
    ...row,
    kind: account.kind,
    balance: account.balance,
    amount: row.today,
    spoken: `${row.spoken}. Ouvrir le compte`,
  };
}

function overviewLine(
  account: AccountWithBalance,
  input: MonthInput,
  b: AccountsBundle,
  path: AccountForecast,
) {
  const subject = { kind: "account" as const, id: account.id };
  const timeline = accountTimeline(
    account,
    input.history ?? input.transactions,
    b.today,
    path,
    (tx) => movementName(tx, subject, b),
  );
  return {
    ...timeline,
    axis: {
      start:
        timeline.todayIndex > 0 && timeline.points[0]
          ? formatDayMonth(timeline.points[0].day)
          : null,
      today: "aujourd’hui",
      end:
        timeline.end.day === b.today ? null : formatDayMonth(timeline.end.day),
      planned: formatMoney(timeline.end.balance, { centsMode: "always" }),
    },
    label: `${account.name}, jour par jour`,
    readings: timeline.points.map((p) => dayReading(p, b.today)),
  };
}

export function comptesView(
  b: AccountsBundle,
  input: MonthInput,
  paths: ReadonlyMap<Id, AccountForecast>,
  selected?: Selection | "lead",
  requestedTransfer?: string,
) {
  const active = b.accounts.filter((a) => a.archivedAt === null);
  const everyday = active.filter(
    (a) => a.kind !== "loan" && a.kind !== "savings",
  );
  const lead = everyday.find((a) => a.id === b.defaultAccountId) ?? everyday[0];
  const leadPath = lead && paths.get(lead.id);
  const line = lead && leadPath ? overviewLine(lead, input, b, leadPath) : null;
  const savings = savingsGroups(b).map(({ account, pots, loose }) => ({
    ...accountRow(account),
    loose,
    looseText:
      loose < 0
        ? ACCOUNTS_COPY.potsOver(-loose)
        : `${formatMoney(loose)} sans poche`,
    looseSpoken:
      loose < 0
        ? ACCOUNTS_COPY.potsOverSpoken(-loose)
        : `${spokenMoney(loose)} sans poche`,
    allocate: pots.length > 0 && loose > 0,
    pots: pots.map((p) => potView(p, input, b.today)),
  }));
  const debts = debtViews(b, input);
  function detail(choice: Selection) {
    const history = () =>
      datedHistory(choice, input.history ?? input.transactions, b);
    const gone = (
      stored: readonly { id: Id; archivedAt: string | null; kind?: string }[],
      archived: string,
      missing: string,
    ) => {
      const row = stored.find((r) => r.id === choice.id);
      const instead: GoneInstead | undefined =
        row && row.archivedAt !== null
          ? { kind: "archived" }
          : row?.kind === "loan"
            ? { kind: "loan", id: row.id }
            : undefined;
      return {
        kind: "gone" as const,
        message: instead?.kind === "archived" ? archived : missing,
        instead,
      };
    };
    if (choice.kind === "pot") {
      const pot = savings
        .flatMap((a) => a.pots)
        .find((p) => p.id === choice.id);
      return pot
        ? { kind: "pot" as const, pot, history: history() }
        : gone(b.pots, COMPTES_COPY.potArchived, COMPTES_COPY.gonePot);
    }
    const a = active.find((a) => a.id === choice.id && a.kind !== "loan");
    if (!a)
      return gone(
        b.accounts,
        ACCOUNTS_COPY.accountArchived,
        COMPTES_COPY.goneAccount,
      );
    const path = paths.get(a.id);
    const home = homeAccountSelection(
      active.map((item) => (item === a ? { ...a, starred: !a.starred } : item)),
      b.defaultAccountId,
    );
    const change =
      home &&
      visibilityChange(
        a,
        home.main.id,
        [...home.rows, ...home.cards].map((row) => row.id),
      );
    return {
      kind: "account" as const,
      account: accountRow(a),
      checked: checkedDate(a.checkedOn, b.today),
      visibility: change
        ? {
            label: "Visible à l’accueil",
            checked: a.starred,
            ...change,
            undo: {
              type: "account.star" as const,
              id: a.id,
              body: { starred: a.starred },
            },
          }
        : null,
      savings: savings.find((s) => s.id === a.id) ?? null,
      upcoming: path ? upcomingView(path, b.today) : null,
      history: history(),
    };
  }
  const everydayTotal =
    everyday.length > 1
      ? total(everyday.reduce((sum, a) => sum + a.balance, 0))
      : null;
  const warnings = accountWarnings(b, paths).map((w) =>
    warningSlip(w, b.today),
  );
  return {
    subtitle: ACCOUNTS_COPY.balancesAsOf(b.today),
    warnings,
    slips: comptesSlips(b, warnings, requestedTransfer),
    badge: comptesBadge(b.pending),
    everyday: {
      lead: lead ? accountRow(lead) : null,
      others: everyday.filter((a) => a !== lead).map(accountRow),
      total: everydayTotal,
      conclusion: everydayTotal ? `${everydayTotal.text} en tout` : null,
    },
    line,
    savings: {
      accounts: savings,
      total: total(savings.reduce((sum, a) => sum + a.balance, 0)),
    },
    debts: debts.length
      ? {
          rows: debts,
          total: total(debts.reduce((sum, d) => sum + d.remaining, 0)),
        }
      : null,
    archives:
      b.accounts.some((a) => a.archivedAt !== null) ||
      b.pots.some((p) => p.archivedAt !== null),
    detail:
      selected === "lead"
        ? lead
          ? detail({ kind: "account", id: lead.id })
          : null
        : selected
          ? detail(selected)
          : null,
  };
}
