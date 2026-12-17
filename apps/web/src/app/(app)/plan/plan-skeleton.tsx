import { PageMonthHeader } from "@/ui/bars/month-header";

/** The same quiet shapes at both widths. Never expose a placeholder balance. */
export function PlanSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-260">
      <PageMonthHeader title="Plan" />
      <div
        aria-hidden
        data-skeleton=""
        className="large:grid large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)] large:gap-16"
      >
        <div>
          <div className="h-56 rounded-t-large rounded-b-[50%_18%] bg-surface-container-high" />
          {[0, 1].map((n) => (
            <div key={n} className="mt-6 grid gap-0.5">
              <div className="mb-2 h-6 w-40 rounded-small bg-surface-container-high" />
              <div className="h-12 rounded-t-small bg-surface-container-high" />
              <div className="h-12 rounded-b-small bg-surface-container-high" />
            </div>
          ))}
        </div>
        <div className="hidden large:block">
          <div className="mb-6 h-7 w-48 rounded-small bg-surface-container-high" />
          <div className="h-28 rounded-small bg-surface-container-high" />
        </div>
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
