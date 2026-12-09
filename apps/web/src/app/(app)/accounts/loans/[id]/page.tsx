import type { Metadata } from "next";
import { AccountsRoute } from "../../accounts-route";

export const metadata: Metadata = { title: "Comptes" };

// The id is request data, and the shell above reads the path (its navigation):
// a detail renders per request, so this route may block (no static shell).
export const instant = false;

/** A loan's detail (accounts.md § Loan detail): the pane from large, a page below. */
export default function Page({ params }: PageProps<"/accounts/loans/[id]">) {
  return <AccountsRoute kind="loan" params={params} />;
}
