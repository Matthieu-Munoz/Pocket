import { DISCOVER_COPY } from "@pocket/shared";
import Link from "next/link";
import { Icon } from "@/ui/system/icon";

/**
 * _Découvrir Pocket_ in Réglages. The server draws it and hands it to the
 * screen: in the page's own code it would bring every feature's words.
 */
export function DiscoverRow() {
  return (
    // No title over it: the row says it all.
    <div className="flex flex-col rounded-large bg-surface-container-low px-4 py-2">
      <Link
        href="/decouvrir"
        className="flex min-h-list-one-line items-center gap-2 rounded-medium text-body-large"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          {DISCOVER_COPY.title}
          <span className="text-body-medium text-on-surface-variant">
            {DISCOVER_COPY.rowDetail}
          </span>
        </span>
        <Icon name="chevron_right" className="text-on-surface-variant" />
      </Link>
    </div>
  );
}
