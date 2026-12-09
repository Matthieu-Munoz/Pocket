import { TitleHeader } from "@/ui/bars/month-header";
import { EmptyState } from "@/ui/pocket/empty-state";
import { NAV_ITEMS } from "@/ui/system/nav-items";
import { TopAppBar } from "@/ui/system/top-app-bar";

/**
 * A destination not built yet (R5, 09-content § Empty states): the header
 * keeps the destination's title, the pocket holds its icon, and the
 * headline is one sentence, no action. With `subtitle` (Comptes: _Soldes
 * au 10 déc._), the title takes the line under it (bars spec § Header,
 * Comptes).
 */
export function Placeholder({
  href,
  subtitle,
}: {
  href: string;
  subtitle?: string;
}) {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`No destination at ${href}`);
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      {subtitle ? (
        <TitleHeader title={item.label} subtitle={subtitle} />
      ) : (
        <TopAppBar title={item.label} />
      )}
      <EmptyState icon={item.icon} title="Cet écran arrive bientôt." />
    </div>
  );
}

/** The page title of a placeholder destination. */
export function placeholderTitle(href: string): string {
  return NAV_ITEMS.find((i) => i.href === href)?.label ?? "Pocket";
}
