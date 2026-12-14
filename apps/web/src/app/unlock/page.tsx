import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RevokedPage } from "@/keys/revoked";

export const metadata: Metadata = { title: KEYS_COPY.revokedTitle };

/**
 * /unlock (pairing.md § Web: unlocking a browser). A browser without its key
 * is unlocked in place, over the app (the gate, `@/keys/root`), so a key kept
 * in memory only survives the navigation; this route shows the revoked
 * state (`?etat=retire`) and otherwise opens the app, which unlocks.
 */
export default function UnlockPage({ searchParams }: PageProps<"/unlock">) {
  return (
    <Suspense fallback={null}>
      <UnlockState searchParams={searchParams} />
    </Suspense>
  );
}

async function UnlockState({
  searchParams,
}: {
  searchParams: PageProps<"/unlock">["searchParams"];
}) {
  const { etat } = await searchParams;
  if (etat !== "retire") redirect("/");
  return <RevokedPage />;
}
