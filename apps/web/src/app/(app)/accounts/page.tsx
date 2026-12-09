import { balancesAsOf } from "@pocket/shared";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { serverToday } from "@/server/today";
import { Placeholder, placeholderTitle } from "../_placeholder/placeholder";

export const metadata: Metadata = { title: placeholderTitle("/accounts") };

/**
 * Not built yet (R5): the destination's placeholder, under Comptes' header
 * (bars spec § Header, Comptes: _Soldes au 10 déc._). Phase 4 fills it.
 */
export default function Page() {
  return (
    <Suspense fallback={<Placeholder href="/accounts" />}>
      <Accounts />
    </Suspense>
  );
}

async function Accounts() {
  // Request-time only: today, never the build's.
  await io();
  return (
    <Placeholder href="/accounts" subtitle={balancesAsOf(serverToday())} />
  );
}
