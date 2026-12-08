import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";

export type EmptyStateProps = {
  /** Screen variant only; decorative. */
  icon?: IconName;
  title: string;
  body?: ReactNode;
  /** At most one button (filled tonal, or text). */
  action?: ReactNode;
  /** `section`: one inline sentence, no icon. */
  variant?: "screen" | "section";
  className?: string;
};

/** One icon, one sentence, at most one action (pocket-components § Empty state). */
export function EmptyState({
  icon,
  title,
  body,
  action,
  variant = "screen",
  className,
}: EmptyStateProps) {
  if (variant === "section") {
    return (
      <div className={cx("flex flex-col items-start gap-2", className)}>
        <p className="text-body-medium text-on-surface-variant">{title}</p>
        {action}
      </div>
    );
  }
  return (
    <div
      className={cx(
        "mx-auto flex max-w-80 flex-col items-center pt-12 text-center",
        className,
      )}
    >
      {icon ? (
        <Icon name={icon} size={40} className="mb-4 text-on-surface-variant" />
      ) : null}
      <h2 className="text-headline-small text-on-surface">{title}</h2>
      {body ? (
        <p className="mt-2 text-body-medium text-on-surface-variant">{body}</p>
      ) : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
