import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { EmptyState } from "@/ui/pocket/empty-state";
import { cx } from "@/ui/system/cx";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { SubscriptionRowLink } from "./subscription-row";
import type { SubscriptionsView } from "./subscriptions-view";

/** The reading page's column (subscriptions.md § Web layout: 720px). */
export const READING_PAGE =
  "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8";

/**
 * Abonnements (subscriptions.md): the totals, the rows by monthly
 * equivalent, the footer sentence; none: the empty state. Offline, the page
 * already on screen stays readable under the app's offline banner.
 */
export function SubscriptionsScreen({
  view,
  amounts,
}: {
  view: SubscriptionsView;
  /** Each row's usual amount in cents, by line id. */
  amounts: Record<string, number>;
}) {
  return (
    <div className={READING_PAGE}>
      <TopAppBar title={SUBSCRIPTIONS_COPY.title} topLevel />
      {view.kind === "none" ? (
        <EmptyState
          icon="autorenew"
          title={SUBSCRIPTIONS_COPY.emptyTitle}
          body={SUBSCRIPTIONS_COPY.emptyBody}
        />
      ) : (
        <div className="flex flex-col gap-8 pb-8">
          <SubscriptionTotals view={view} />
          <ul className="-mx-4 flex flex-col">
            {view.items.map((item) => (
              <SubscriptionRowLink
                key={item.row.lineId}
                item={item}
                cents={amounts[item.row.lineId] ?? 0}
              />
            ))}
          </ul>
          <p className="text-body-small text-pencil">{view.footer}</p>
        </div>
      )}
    </div>
  );
}

const PENCIL_DISPLAY =
  "num-pencil text-amount-display font-(--pencil-amount-display-font-weight) text-pencil";
const PENCIL_TITLE =
  "num-pencil text-amount-title font-(--pencil-amount-title-font-weight) text-pencil";

/**
 * pocket-components § Subscription totals: _31,98 € par mois_
 * (amount.display) over _383,75 € par an_ (amount.title), both planned
 * (pencil), then _3 abonnements_. Left aligned, no highlighter. One stop
 * for assistive tech, with the heading role.
 */
function SubscriptionTotals({
  view,
}: {
  view: Extract<SubscriptionsView, { kind: "list" }>;
}) {
  const { totals, note } = view;
  return (
    <h2 className="flex flex-col items-start">
      <span aria-hidden="true" className="contents">
        <span className={PENCIL_DISPLAY}>{totals.monthly}</span>
        <span className={cx(PENCIL_TITLE, "mt-1")}>{totals.yearly}</span>
        {note ? (
          <>
            {/* At phone width the bounds drop from the rows: the note keeps each end. */}
            <span className="text-body-small text-on-surface-variant expanded:hidden">
              {note.withEnds}
            </span>
            <span className="hidden text-body-small text-on-surface-variant expanded:inline">
              {note.text}
            </span>
          </>
        ) : null}
        <span className="mt-1 text-body-medium text-on-surface-variant">
          {totals.count}
        </span>
      </span>
      <span className="sr-only">{totals.spoken}</span>
    </h2>
  );
}
