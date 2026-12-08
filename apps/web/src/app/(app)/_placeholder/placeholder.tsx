import { EmptyState } from "@/ui/pocket/empty-state";
import { NAV_ITEMS } from "@/ui/system/nav-items";
import { TopAppBar } from "@/ui/system/top-app-bar";

/**
 * A destination not built yet (R5, 09-content § Empty states): the top app
 * bar keeps the destination's title, the pocket holds its icon, and the
 * headline is one sentence, no action.
 */
export function Placeholder({ href }: { href: string }) {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`No destination at ${href}`);
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <TopAppBar title={item.label} topLevel />
      <EmptyState icon={item.icon} title="Cet écran arrive bientôt." />
    </div>
  );
}

/** The page title of a placeholder destination. */
export function placeholderTitle(href: string): string {
  return NAV_ITEMS.find((i) => i.href === href)?.label ?? "Pocket";
}
