// Home's account pages (docs/design/screens/home.md § Account pages): which
// accounts have one, and the words of a page, its breakdown and the recap's
// rows. Both apps show them inside the Pocket.
import type { Account, AccountKind } from "../domain/accounts";
import type { Id } from "../domain/primitives";

const EVERYDAY: readonly AccountKind[] = ["current", "cash", "mealVoucher"];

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
