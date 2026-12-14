import { PageMonthHeader } from "@/ui/bars/month-header";

/** Loading (plan.md § States): the figures as blocks, two skeleton groups. */
export function PlanSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <PageMonthHeader title="Plan" />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-6">
        <div className="flex gap-6">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 w-32 rounded-small bg-surface-container-high"
            />
          ))}
        </div>
        {[0, 1].map((g) => (
          <div key={g} className="flex flex-col gap-3">
            <div className="h-6 w-40 rounded-small bg-surface-container-high" />
            {[0, 1].map((l) => (
              <div key={l} className="flex items-center gap-3">
                <div className="size-avatar-dense rounded-full bg-surface-container-high" />
                <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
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
