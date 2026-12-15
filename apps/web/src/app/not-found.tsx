import type { Metadata } from "next";
import { RequestTimeHole } from "@/app/at-request-time";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";

export const metadata: Metadata = { title: { absolute: "Pocket" } };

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
      <RequestTimeHole />
    </main>
  );
}
