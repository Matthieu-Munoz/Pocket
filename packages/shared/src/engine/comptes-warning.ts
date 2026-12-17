import { MAX_CENTS } from "../domain/common";
import type { Cents, Id, IsoDate } from "../domain/primitives";
import { transactionUpsertSchema } from "../domain/transactions";
import type { AccountsBundle } from "../views/accounts";
import { potAvailable } from "./pots";

type Path = {
  points: readonly { day: IsoDate; real: boolean; balance: Cents }[];
};
type Paths = ReadonlyMap<Id, Path>;

export function savingsGroups({
  accounts,
  pots,
}: Pick<AccountsBundle, "accounts" | "pots">) {
  return accounts
    .filter((a) => a.kind === "savings" && a.archivedAt === null)
    .map((account) => {
      const active = pots.filter(
        (p) => p.accountId === account.id && p.archivedAt === null,
      );
      const loose =
        account.balance - active.reduce((sum, p) => sum + p.balance, 0);
      const bankRoom =
        account.balance - active.reduce((sum, p) => sum + p.owedBack, 0);
      return { account, pots: active, loose, bankRoom };
    });
}

/** Re-evaluate against the latest bundle when the destination is pressed. */
export function allocation(
  bundle: AccountsBundle,
  accountId: Id,
  toPotId: Id,
  amount: Cents,
) {
  const group = savingsGroups(bundle).find((g) => g.account.id === accountId);
  if (
    !group ||
    amount > group.loose ||
    !group.pots.some((p) => p.id === toPotId)
  )
    return null;
  const parsed = transactionUpsertSchema.safeParse({
    type: "transfer",
    accountId,
    toAccountId: accountId,
    potId: null,
    toPotId,
    amount,
    date: bundle.today,
  });
  return parsed.success ? parsed.data : null;
}

type Source = {
  accountId: Id;
  potId: Id | null;
  name: string;
  available: Cents;
};
function minimum(path: Path) {
  return path.points.reduce((low, p) => Math.min(low, p.balance), Infinity);
}

/** Only today and the future count here. Never pass the reader's past. */
export function warningSources(bundle: AccountsBundle, paths: Paths) {
  const free: Source[] = [],
    loose: Source[] = [],
    goals: Source[] = [],
    bills: Source[] = [],
    current: Source[] = [];
  for (const group of savingsGroups(bundle)) {
    const { account, pots, bankRoom } = group;
    if (group.loose > 0)
      loose.push({
        accountId: account.id,
        potId: null,
        name: account.name,
        available: Math.min(group.loose, bankRoom),
      });
    for (const pot of pots) {
      const pace = bundle.paces[pot.id];
      const bill =
        pace?.fromBill ||
        bundle.lines.some(
          (l) =>
            l.archivedAt === null &&
            l.kind === "bill" &&
            l.paidFromPotId === pot.id,
        );
      const tier = bill ? bills : pot.targetAmount === null ? free : goals;
      tier.push({
        accountId: account.id,
        potId: pot.id,
        name: pot.name,
        available: Math.min(potAvailable(pot), bankRoom),
      });
    }
  }
  for (const account of bundle.accounts) {
    if (account.archivedAt !== null || account.kind !== "current") continue;
    const path = paths.get(account.id);
    if (!path?.points.length) continue;
    current.push({
      accountId: account.id,
      potId: null,
      name: account.name,
      available: minimum(path) - 1,
    });
  }
  return [free, loose, goals, bills, current].flatMap((tier) =>
    tier
      .filter((s) => s.available > 0)
      .sort((a, b) => b.available - a.available),
  );
}

export function accountWarnings(bundle: AccountsBundle, paths: Paths) {
  const sources = warningSources(bundle, paths);
  const largest = sources.reduce<Source | null>(
    (best, s) => (!best || s.available > best.available ? s : best),
    null,
  );
  return bundle.accounts
    .flatMap((a) => {
      if (a.archivedAt !== null || a.kind !== "current") return [];
      const path = paths.get(a.id);
      const now = path?.points[0];
      const first = path?.points.find((p) => p.balance < 0);
      if (!path || !now || !first) return [];
      const shortfall = -minimum(path);
      const rounded = Math.ceil(shortfall / 5000) * 5000;
      // An account crossing zero is already excluded from the current tier.
      const source = sources.find((s) => s.available >= rounded) ?? largest;
      return [
        {
          id: a.id,
          name: a.name,
          day: first.day,
          alreadyBelow: now.balance < 0,
          overdraft: Math.max(0, -now.balance),
          shortfall,
          rounded,
          source,
          amount: Math.min(MAX_CENTS, rounded, source?.available ?? 0),
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.id === bundle.defaultAccountId) -
        Number(a.id === bundle.defaultAccountId),
    );
}

/** The caller re-runs Home’s path on a draft transfer. Moving the money
 * out of a bill pot can also change the amount the current account pays. */
export function warningProjection(after: Path) {
  const last = after.points.at(-1);
  if (!last) throw new RangeError("Empty account forecast");
  return { end: last.balance, missing: Math.max(0, -minimum(after)) };
}
