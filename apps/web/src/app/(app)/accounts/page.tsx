import type { Metadata } from "next";
import { AccountsRoute } from "./accounts-route";

export const metadata: Metadata = { title: "Comptes" };

/**
 * Comptes (accounts.md): pending transfers, accounts, pots and loans, under
 * Comptes' header (bars spec § Header, Comptes: _Soldes au 10 déc._).
 * `#virements` lands on _Virements à faire_ (Home's _Voir_).
 */
export default function Page() {
  return <AccountsRoute />;
}
