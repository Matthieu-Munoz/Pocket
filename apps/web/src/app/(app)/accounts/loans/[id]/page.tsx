import type { Metadata } from "next";
import { AccountsRoute } from "../../accounts-route";

export const metadata: Metadata = { title: "Comptes" };

// The id is request data, and the shell above reads the path (its navigation):
// a detail renders per request, so this route may block (no static shell).
export const instant = false;

/** A saved loan URL opens the bar in place at every width. */
export default function Page({ params }: PageProps<"/accounts/loans/[id]">) {
  return <AccountsRoute kind="loan" params={params} />;
}
