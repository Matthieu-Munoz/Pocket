import { DISCOVER_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { DiscoverRoute } from "@/ui/discover/discover-screen";

export const metadata: Metadata = { title: DISCOVER_COPY.title };

/** _Découvrir Pocket_, opened from _Réglages_: the tour again, and every feature. */
export default function DiscoverPage() {
  return <DiscoverRoute />;
}
