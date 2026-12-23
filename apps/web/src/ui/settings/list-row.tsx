"use client";

import type { ButtonHTMLAttributes } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { ButtonProgress } from "@/ui/system/progress";
import { SETTINGS_COPY } from "./settings-copy";

const ROW =
  "state-layer become flex min-h-14 w-full items-center gap-4 px-4 text-left text-body-large text-on-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary disabled:text-on-surface/38";

/**
 * A row of a Réglages card, as Android's settings rows: the icon, the label,
 * one left edge. A button, or a download link with `download` (the APK).
 * `writes`: disabled while the browser is offline, as the kit's buttons,
 * with the reason under the label (patterns § The save button). `loading`:
 * the progress takes the icon's place, as in the kit's buttons.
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
  const offline = Boolean(writes) && !online;
  const body = (
    <>
      {loading ? (
        <span className="pending-slot text-on-surface-variant">
          <Icon name={icon} size={24} />
          <span className="pending-cover">
            <ButtonProgress />
          </span>
        </span>
      ) : (
        <Icon name={icon} size={24} className="text-on-surface-variant" />
      )}
      <span className="min-w-0 flex-1">
        {children}
        {offline ? (
          <span className="block text-body-medium text-on-surface-variant">
            {SETTINGS_COPY.onlineOnly}
          </span>
        ) : null}
      </span>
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
      disabled={rest.disabled || loading || offline}
      className={cx(ROW, className)}
    >
      {body}
    </button>
  );
}
