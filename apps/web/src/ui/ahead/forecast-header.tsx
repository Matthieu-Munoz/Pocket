"use client";
import { OUTLOOK_COPY } from "@pocket/shared";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { BAR_BUTTON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { TopAppBar } from "@/ui/system/top-app-bar";

/**
 * À venir's and Abonnements' header: the way back to Plan and the add
 * action. On its own so Abonnements' skeleton draws it in the page's first
 * load without the forecast pocket and its save path (e2e/first-load.spec.ts).
 */
export function ForecastHeader({
  title,
  action,
  onClick,
}: {
  title: string;
  action: string;
  onClick?: () => void;
}) {
  return (
    <TopAppBar
      title={title}
      back={{ href: "/plan", label: OUTLOOK_COPY.back }}
      actions={
        onClick ? (
          <>
            {/* Icon only on a phone narrower than compact-small (390px). */}
            <span className={cx(BAR_BUTTON_END, "compact-small:hidden")}>
              <IconButton
                variant="tonal"
                label={action}
                icon="add"
                onClick={onClick}
              />
            </span>
            <span className={cx(BAR_BUTTON_END, "max-compact-small:hidden")}>
              <Button
                variant="tonal"
                icon="add"
                size="object"
                onClick={onClick}
              >
                {action}
              </Button>
            </span>
          </>
        ) : null
      }
    />
  );
}
