"use client";

import type { ButtonHTMLAttributes } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";

const ROW =
  "state-layer flex min-h-14 w-full items-center gap-4 px-4 text-left text-body-large text-on-surface outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary disabled:text-on-surface/38";

/**
 * A row of a Réglages card, as Android's settings rows: the icon, the label,
 * one left edge. A button, or a download link with `download` (the APK).
 * `writes`: disabled while the browser is offline, as the kit's buttons.
 */
export function ListRow({
  icon,
  children,
  href,
  writes,
  loading,
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: IconName;
  children: string;
  href?: string;
  writes?: boolean;
  loading?: boolean;
}) {
  const online = useOnline();
  const body = (
    <>
      <Icon name={icon} size={24} className="text-on-surface-variant" />
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
  if (href) {
    return (
      <a href={href} download className={cx(ROW, className)}>
        {body}
      </a>
    );
  }
  return (
    <button
      type="button"
      {...rest}
      data-writes={writes || undefined}
      aria-busy={loading || undefined}
      disabled={rest.disabled || loading || (writes && !online)}
      className={cx(ROW, className)}
    >
      {body}
    </button>
  );
}
