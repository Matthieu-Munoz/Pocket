import { buttonClasses } from "@/ui/system/button";
import { EmptyState } from "./empty-state";

/**
 * The whole page when the server failed before one could start (09-content §
 * Empty states, _Web, unexpected error_; pages/500.tsx). _Réessayer_ is a
 * plain link to the page asked for: it works with no script (ledger C-1).
 */
export function ServerErrorPage() {
  return (
    <main className="min-h-dvh bg-surface px-4">
      <EmptyState
        icon="cloud_off"
        title="Le serveur ne répond pas. Réessaie dans un moment."
        action={
          // biome-ignore lint/a11y/useValidAnchor: an empty href is this page's own URL, its query with it; the static page knows no other way to name it
          <a href="" className={buttonClasses({ variant: "tonal" })}>
            Réessayer
          </a>
        }
      />
    </main>
  );
}
