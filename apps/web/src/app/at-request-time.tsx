import { connection } from "next/server";
import { Suspense } from "react";

/**
 * Renders nothing, at request time: the page then has a hole Next fills per
 * request, so its scripts are streamed with the request's CSP nonce. Fully
 * static, Next would prerender the page with inline scripts built before
 * any nonce, which the policy blocks (proxy.ts; ledger S5, S18).
 */
export async function AtRequestTime() {
  await connection();
  return null;
}

/** `AtRequestTime` in its own Suspense, for a page that is otherwise static. */
export function RequestTimeHole() {
  return (
    <Suspense fallback={null}>
      <AtRequestTime />
    </Suspense>
  );
}
