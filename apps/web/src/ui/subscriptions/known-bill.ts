import type { Renewals } from "@pocket/shared";

type Bill = Renewals["bills"][number];

const flat = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** The plan's bill the typed name already is, by the lock's `known()`
 * (prototypes/abonnements/app.js:33): more than 3 letters and the bill's
 * name starts with them. Anything else is a new subscription. */
export function knownBill(view: Renewals, name: string): Bill | undefined {
  const n = flat(name);
  if (n.length <= 3) return undefined;
  return view.bills.find((b) => flat(b.name).startsWith(n));
}
