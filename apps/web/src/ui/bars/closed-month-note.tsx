import Link from "next/link";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

/**
 * _Modifié après clôture : −12 €_ (pocket-components § Month switcher;
 * findings ledger RW11, RC23): one small link to the operations added
 * after a month was closed (_Ajoutée après clôture_, wave 5d decision 1),
 * under the month header and on Clôture. 24px to the eye, a 48dp target
 * to the finger; the page's own focus ring.
 */
export function ClosedMonthNote({
  href,
  text,
  className,
}: {
  href: string;
  text: string;
  className?: string;
}) {
  return (
    <p className={cx("flex", className)}>
      <Link
        href={href}
        className="state-layer touch-target -mx-1 flex min-h-6 items-center gap-1 rounded-small px-1 text-label-small text-on-surface-variant underline-offset-2 hover:underline"
      >
        <Icon name="edit_calendar" size={18} />
        {text}
      </Link>
    </p>
  );
}
