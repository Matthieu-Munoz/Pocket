import { ACCOUNTS_COPY } from "@pocket/shared";
import { TitleHeader } from "@/ui/bars/month-header";

/** Loading (accounts.md § States): skeleton rows per section. */
export function AccountsSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <TitleHeader title={ACCOUNTS_COPY.title} subtitle="" />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-3">
        {[0, 1, 2].map((section) => (
          <div key={section} className="flex flex-col gap-3 pt-6">
            <div className="h-6 w-32 rounded-small bg-surface-container-high" />
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-4 px-4">
                <div className="size-avatar rounded-full bg-surface-container-high" />
                <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
                <div className="h-4 w-20 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
