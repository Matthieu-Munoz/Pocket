import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";

export const metadata: Metadata = { title: { absolute: "Pocket" } };

/**
 * Renders nothing, at request time: the page then has a hole Next fills per
 * request, so its scripts are streamed with the request's CSP nonce. Fully
 * static, Next would prerender `_not-found` with inline scripts built before
 * any nonce, which the policy blocks (proxy.ts; ledger S18).
 */
async function AtRequestTime() {
  await connection();
  return null;
}

/**
 * A web page that doesn't exist (R6, 09-content § Empty states): the empty
 * state with _Aller au plan_, in French instead of Next's English 404.
 */
export default function NotFound() {
  return (
    <main className="min-h-dvh bg-surface px-4">
      <EmptyState
        // 07-iconography names `search_off`; it isn't in the loaded icon set
        // yet (ds-web-kit owns ICON_NAMES).
        icon="search"
        title="Cette page n’existe pas."
        action={
          <Button variant="tonal" href="/plan">
            Aller au plan
          </Button>
        }
      />
      <Suspense fallback={null}>
        <AtRequestTime />
      </Suspense>
    </main>
  );
}
