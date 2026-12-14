import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { SubscriptionsRoute } from "@/ui/subscriptions/subscriptions-route";

export const metadata: Metadata = { title: SUBSCRIPTIONS_COPY.title };

/**
 * Abonnements (subscriptions.md): what the subscriptions cost per month and
 * per year, then each one, largest monthly equivalent first; a row opens
 * the line in Plan (`/plan?line=<id>`). Read from the browser's local store.
 */
export default function SubscriptionsPage() {
  return <SubscriptionsRoute />;
}
