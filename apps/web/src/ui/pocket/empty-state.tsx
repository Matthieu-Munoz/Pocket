import type { GroupColor } from "@pocket/tokens";
import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape } from "@/ui/system/pocket-shape";

export type EmptyStateProps = {
  /** Screen variant only; decorative. */
  icon?: IconName;
  /** The pocket's color: Encre, or the context's group (screen variant). */
  tone?: "brand" | GroupColor;
  title: string;
  body?: ReactNode;
  /** At most one button (filled tonal, or text). */
  action?: ReactNode;
  /** `section`: one inline sentence, no icon. */
  variant?: "screen" | "section";
  className?: string;
};

/**
 * One pocket, one sentence, at most one action (pocket-components § Empty
 * state; rebrand § Shape): a large pocket in Encre or the context's group
 * color holding one symbol.
 */
export function EmptyState({
  icon,
  tone = "brand",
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
        // The brand pocket's proportions (05-shape-elevation): 96px square,
        // corners 14% of the side, the arch half its height.
        <PocketShape
          tone={tone}
          topRadius={13.5}
          depth={48}
          className="mb-6 grid size-pocket-outline place-items-center"
        >
          <Icon name={icon} size={40} className="-mt-2" />
        </PocketShape>
      ) : null}
      <h2 className="text-headline-small text-on-surface">{title}</h2>
      {body ? (
        <p className="mt-2 text-body-medium text-on-surface-variant">{body}</p>
      ) : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
