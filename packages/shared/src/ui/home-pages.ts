// Home's account pages (docs/design/screens/home.md § Account pages): which
// accounts have one, and the words of a page, its breakdown and the recap's
// rows. Both apps show them inside the Pocket.
import type { Account, AccountKind } from "../domain/accounts";
import type { Cents, Id, IsoDate } from "../domain/primitives";
import type { AccountLeft } from "../engine/account-left";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import {
  type BreakdownRow,
  type BreakdownView,
  dayWords,
  type HeroView,
  HOME_COPY,
} from "./home";
import { figureRow, lineLabel } from "./home-forecast";

export const HOME_PAGES_COPY = {
  balance: "Solde",
  pages: "Comptes de l’accueil",
  previous: "Page précédente",
  next: "Page suivante",
} as const;

const EVERYDAY: readonly AccountKind[] = ["current", "cash", "mealVoucher"];
const ALWAYS = { centsMode: "always" } as const;

type PageAccount = Pick<
  Account,
  "id" | "name" | "kind" | "starred" | "archivedAt"
>;

export type HomePageAccounts<T> = { pages: T[]; recap: T[] };

/**
 * The accounts with a page (the main one, then the starred ones in list
 * order) and the recap's (every everyday account). Null only when no active non-loan account exists.
 */
export function homePageAccounts<T extends PageAccount>(
  accounts: readonly T[],
  mainId: Id | null,
): HomePageAccounts<T> | null {
  const active = accounts.filter(
    (a) => a.archivedAt === null && a.kind !== "loan",
  );
  const main =
    active.find((a) => a.id === mainId) ??
    active.find((a) => EVERYDAY.includes(a.kind)) ??
    active[0];
  if (!main) return null;
  const starred = active.filter((a) => a.starred && a !== main);
  const recap = active.filter((a) => EVERYDAY.includes(a.kind));

  return { pages: [main, ...starred], recap };
}

/** An account as Home's pages read it (`homeBundle`'s `accountPages`). */
export type HomeAccount = {
  id: Id;
  name: string;
  kind: AccountKind;
  /** The last day of the month the account is in. */
  until: IsoDate;
  figures: AccountLeft;
};

export type HomePages = HomePageAccounts<HomeAccount>;

/** Secondary figure in the account strip. */
export function accountHeroView(account: HomeAccount): HeroView {
  const {
    figures: { left: amount, balance },
    name,
    until,
  } = account;
  const label = "Solde prévu au " + dayWords(until);
  const warning = amount < 0 ? "Solde négatif prévu" : null;
  return {
    title: name,
    label,
    amount,
    text: formatMoney(amount, ALWAYS),
    look: "ink",
    status: "Solde " + formatMoney(balance, ALWAYS),
    summary: null,
    sentence: warning,
    lateChange: null,
    button: null,
    shortfall: 0,
    hint: HOME_COPY.details,
    contributor: null,
    spoken: `${name}, solde${NBSP}: ${spokenMoney(balance)}. ${label}${NBSP}: ${spokenMoney(amount)}.${warning ? " " + warning + "." : ""}`,
  };
}

export function accountBreakdown(account: HomeAccount): BreakdownView {
  const { figures: f } = account;
  const rows: BreakdownRow[] = [
    figureRow("balance", "Solde", f.balance, {
      target: "account",
      accountId: account.id,
    }),
  ];
  const group = (
    key: BreakdownRow["key"],
    title: string,
    amount: Cents,
    kind?: "income" | "committed" | "spending",
  ) => {
    const children = kind
      ? f.items
          .filter(({ line }) =>
            kind === "committed"
              ? line.kind === "bill" || line.kind === "savings"
              : line.kind === kind,
          )
          .map((item) =>
            figureRow(
              "entry",
              lineLabel(item) +
                (item.line.defaultAccountId === null
                  ? " · Compte par défaut"
                  : ""),
              kind === "income" ? item.amount : -item.amount,
              { target: "plan", month: item.month },
            ),
          )
      : f.transfers
          .filter((t) => t.amount > 0 === (key === "transfersIn"))
          .map(({ amount, account, item }) =>
            figureRow(
              "entry",
              item ? lineLabel(item) : (account ?? "Virement"),
              amount,
              item ? { target: "plan", month: item.month } : {},
            ),
          );
    if (!amount && !children?.length) return;
    rows.push(
      figureRow(key, title, amount, {
        text: formatMoney(amount, { sign: "ledger" }),
        spoken: title + ", " + spokenMoney(amount, { sign: "ledger" }) + ".",
        children,
      }),
    );
  };
  group("income", "Revenus encore attendus", f.incomeToCome, "income");
  group("transfersIn", "Virements à recevoir", f.transfersIn);
  group(
    "committed",
    "Dépenses à date fixe et épargne à venir",
    -f.committedToCome,
    "committed",
  );
  group("transfersOut", "Virements à faire", -f.transfersOut);
  group("remaining", "Dépenses encore prévues", -f.remaining, "spending");
  rows.push(figureRow("left", accountHeroView(account).label, f.left));
  return {
    title: HOME_COPY.breakdownTitle,
    rows,
    perDay: null,
    week: null,
    note:
      account.name +
      " · Les dépenses sans compte indiqué sont prévues sur le compte par défaut.",
  };
}

export function accountsBreakdown(accounts: HomePages): BreakdownView {
  const all = [
    ...accounts.recap,
    ...accounts.pages.filter((a) => a.kind === "savings"),
  ];
  return {
    title: HOME_PAGES_COPY.pages,
    accounts: true,
    rows: all.map((a) => {
      const view = accountHeroView(a);
      return figureRow(
        "entry",
        `${a.name} · ${view.status} · ${view.label}`,
        a.figures.left,
        {
          accountId: a.id,
          target: "account",
          text: view.text,
          spoken: view.spoken,
        },
      );
    }),
    perDay: null,
    week: null,
    note: "Les soldes incluent l’argent des mois précédents. Leur total peut donc différer du budget du mois.",
  };
}
