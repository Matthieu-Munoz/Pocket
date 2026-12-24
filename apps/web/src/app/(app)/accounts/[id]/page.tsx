import type { Metadata } from "next";
import { AccountsSkeleton } from "../accounts-skeleton";

export const metadata: Metadata = { title: "Comptes" };

// The shell above reads the path (its navigation), which is request data.
export const instant = false;

/** An account's address from before: the browser goes to today's (`settleAddress`). */
export default function Page() {
  return <AccountsSkeleton />;
}
