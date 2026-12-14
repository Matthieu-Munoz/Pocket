// POCKET_DEV_KEY for the page (design §12): the fixed test key E2E unlocks
// the browser's store with. Read on the server only and handed to the
// LocalStoreProvider as a prop; null in production (`env.POCKET_DEV_KEY`),
// where `assertSafeEnv` also refuses to start with it set.
import "server-only";
import { env } from "@/server/env";

/** The dev key as configured (base64url of the 32-byte data key), or null. */
export function pageDevKey(): string | null {
  return env.POCKET_DEV_KEY;
}
