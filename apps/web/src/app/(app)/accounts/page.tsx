import type { Metadata } from "next";
import { AccountsFromAddress } from "./accounts-store";

export const metadata: Metadata = { title: "Comptes" };

/**
 * Comptes and its details (accounts.md § Routes, web): pending transfers,
 * accounts, pots and loans, under Comptes' header (bars spec § Header,
 * Comptes: _Soldes au 10 déc._). `#account=<id>` and `#pot=<id>` show a page,
 * or the detail pane on wide screens; `#loan=<id>` opens its bar in the list;
 * `#virements` and `#pending=<id>` land on _Virements à faire_ (Home's
 * _Voir_). One page: the browser reads its address.
 */
export default function Page() {
  return <AccountsFromAddress />;
}
