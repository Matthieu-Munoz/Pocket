import type { Metadata } from "next";
import { AccountsRoute } from "../accounts-route";

export const metadata: Metadata = { title: "Comptes" };

// The id is request data, and the shell above reads the path (its navigation):
// a detail renders per request, so this route may block (no static shell).
export const instant = false;

/** An account's detail (accounts.md § Account detail): the pane from large, a page below. */
export default function Page({ params }: PageProps<"/accounts/[id]">) {
  return <AccountsRoute kind="account" params={params} />;
}
