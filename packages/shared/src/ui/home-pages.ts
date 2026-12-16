// Home's account pages (docs/design/screens/home.md § Account pages): which
// accounts have one, and the words of a page, its breakdown and the recap's
// rows. Both apps draw them on the hero card they already have.
import type { Account, AccountKind } from "../domain/accounts";
import type { Cents, Id, IsoDate } from "../domain/primitives";
import type { AccountLeft } from "../engine/account-left";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import { type BreakdownView, dayWords, type HeroView, HOME_COPY } from "./home";

export const HOME_PAGES_COPY = {
  left: "Reste sur ce compte",
  balance: "Solde",
  recap: "Récap",
  /** Over the recap's rows: they don't add up to _Reste à dépenser_. */
  recapRows: "Reste par compte",
  /** A savings page's figure, on the phone. */
  open: "Ouvrir le compte",
  pages: "Comptes de l’accueil",
  previous: "Page précédente",
  next: "Page suivante",
  /** The star, a toggle named by what it shows. */
  star: (name: string) => `Afficher ${name} à l’accueil`,
  /** The main account's star: always on. */
  starMain: (name: string) => `${name} est toujours à l’accueil`,
} as const;

/**
 * The recap card's curve, dp and px: a quarter of its height, as the other
 * cards', would cut into its last row.
 */
export const RECAP_DEPTH = 64;

const EVERYDAY: readonly AccountKind[] = ["current", "cash", "mealVoucher"];
const ALWAYS = { centsMode: "always" } as const;

type PageAccount = Pick<
  Account,
  "id" | "name" | "kind" | "starred" | "archivedAt"
>;

export type HomePageAccounts<T> = { pages: T[]; recap: T[] };

/**
 * The accounts with a page (the main one, then the starred ones in list
 * order) and the recap's (every everyday account). Null: today's one card,
 * with no main account, or nothing more to show than the main one.
 */
export function homePageAccounts<T extends PageAccount>(
  accounts: readonly T[],
  mainId: Id | null,
): HomePageAccounts<T> | null {
  const active = accounts.filter(
    (a) => a.archivedAt === null && a.kind !== "loan",
  );
  const main = active.find((a) => a.id === mainId);
  if (!main) return null;
  const starred = active.filter((a) => a.starred && a !== main);
  const recap = active.filter((a) => EVERYDAY.includes(a.kind));
  if (starred.length === 0 && recap.length <= 1) return null;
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

/** A page's hero: what is left on the account; a savings account's balance. */
export function accountHeroView(account: HomeAccount): HeroView {
  const { figures, name } = account;
  const base = {
    title: name,
    summary: null,
    sentence: null,
    status: null,
    lateChange: null,
    button: null,
    shortfall: 0,
    hint: HOME_COPY.details,
    contributor: null,
  };
  if (account.kind === "savings") {
    const amount = figures.balance;
    return {
      ...base,
      label: HOME_PAGES_COPY.balance,
      amount,
      text: formatMoney(amount, ALWAYS),
      look: lookOf(amount),
      hint: HOME_PAGES_COPY.open,
      spoken: `${name}, solde${NBSP}: ${spokenMoney(amount)}.`,
    };
  }
  const amount = figures.left;
  const until = `d’ici le ${dayWords(account.until)}`;
  const status = `${HOME_PAGES_COPY.balance} ${formatMoney(figures.balance, ALWAYS)}`;
  const short = (money: (cents: Cents) => string) =>
    amount < 0
      ? `Il manque ${money(-amount as Cents)} sur ce compte ${until}.`
      : amount === 0
        ? `Plus rien de libre sur ce compte ${until}.`
        : null;
  const spokenShort = short((cents) => spokenMoney(cents));
  return {
    ...base,
    label: HOME_PAGES_COPY.left,
    amount,
    text: formatMoney(amount, ALWAYS),
    look: lookOf(amount),
    sentence: short((cents) => formatMoney(cents)),
    status,
    spoken: [
      `${name}, reste sur ce compte${NBSP}: ${spokenMoney(amount)}, ${until}.`,
      ...(spokenShort ? [spokenShort] : []),
      `Solde ${spokenMoney(figures.balance)}.`,
    ].join(" "),
  };
}

function lookOf(amount: Cents): HeroView["look"] {
  return amount > 0 ? "swipe" : amount < 0 ? "over" : "ink";
}

/** _D’où vient ce chiffre_ for a page; null for a savings account (its balance). */
export function accountBreakdown(account: HomeAccount): BreakdownView | null {
  if (account.kind === "savings") return null;
  const f = account.figures;
  const row = (
    key: BreakdownView["rows"][number]["key"],
    label: string,
    amount: Cents,
    sign: "ledger" | "negativeOnly",
    target: BreakdownView["rows"][number]["target"] = null,
  ) => ({
    key,
    label,
    amount,
    text: formatMoney(amount, { sign }),
    spoken: `${label}, ${spokenMoney(amount, { sign })}.`,
    target,
  });
  const some = (
    key: BreakdownView["rows"][number]["key"],
    label: string,
    amount: Cents,
    target: BreakdownView["rows"][number]["target"] = null,
  ) => (amount === 0 ? [] : [row(key, label, amount, "ledger", target)]);
  return {
    title: HOME_COPY.breakdownTitle,
    rows: [
      row("balance", HOME_PAGES_COPY.balance, f.balance, "negativeOnly"),
      ...some("income", "Revenus encore attendus", f.incomeToCome, "plan"),
      ...some("transfersIn", "Virements à recevoir", f.transfersIn),
      ...some(
        "committed",
        "Dépenses à date fixe et épargne à venir",
        -f.committedToCome as Cents,
        "plan",
      ),
      ...some("transfersOut", "Virements à faire", -f.transfersOut as Cents),
      row("left", HOME_PAGES_COPY.left, f.left, "negativeOnly"),
    ],
    perDay: null,
    week: null,
  };
}

export type RecapRow = {
  id: Id;
  name: string;
  amount: Cents;
  text: string;
  spoken: string;
};

/** The recap's rows: what is left on each everyday account. */
export function recapRows(pages: HomePages): RecapRow[] {
  return pages.recap.map(({ id, name, figures }) => ({
    id,
    name,
    amount: figures.left,
    text: formatMoney(figures.left, ALWAYS),
    spoken: `${name}, reste ${spokenMoney(figures.left)}.`,
  }));
}
