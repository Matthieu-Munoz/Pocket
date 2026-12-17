import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { EmptyState } from "@/ui/pocket/empty-state";

import { TopAppBar } from "@/ui/system/top-app-bar";
import { SubscriptionPayment } from "./subscription-row";
import type { SubscriptionsView } from "./subscriptions-view";

/** The reading page's column (subscriptions.md § Web layout: 720px). */
export const READING_PAGE =
  "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8";

export function SubscriptionsScreen({ view }: { view: SubscriptionsView }) {
  return (
    <div className={READING_PAGE}>
      <TopAppBar title={SUBSCRIPTIONS_COPY.title} />
      {view.kind === "none" ? (
        <EmptyState
          icon="autorenew"
          title={SUBSCRIPTIONS_COPY.emptyTitle}
          body={SUBSCRIPTIONS_COPY.emptyBody}
        />
      ) : (
        <div className="flex flex-col gap-8 pb-8">
          <SubscriptionTotals view={view} />
          <section>
            <h2 className="mb-1 font-semibold">Prochains paiements</h2>
            <ul className="divide-y divide-divider">
              {view.items.map((item) => (
                <SubscriptionPayment key={item.row.lineId} row={item.row} />
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function SubscriptionTotals({
  view,
}: {
  view: Extract<SubscriptionsView, { kind: "list" }>;
}) {
  const { totals, note } = view;
  return (
    <h2 className="flex flex-col items-start">
      <span aria-hidden="true" className="contents">
        <span className="num-pencil text-[min(3.25rem,12vw)] font-semibold leading-tight">
          {totals.monthly.replace(" par mois", "")}
        </span>
        <span className="text-pencil">
          par mois en moyenne, {totals.yearly}
        </span>
      </span>
      <span className="sr-only">{totals.spoken}</span>
      {note ? (
        <span className="text-body-small text-pencil">{note.withEnds}</span>
      ) : null}
    </h2>
  );
}
