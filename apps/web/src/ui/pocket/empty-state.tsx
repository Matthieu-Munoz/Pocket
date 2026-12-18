import { brandPocket } from "@pocket/shared";
import { type GroupColor, size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape } from "@/ui/system/pocket-shape";

type EmptyStateBase = {
  title: string;
  /** At most one button (tonal, or text). */
  action?: ReactNode;
  className?: string;
};

export type EmptyStateProps = EmptyStateBase &
  (
    | {
        /** Screen variant only; decorative. */
        icon?: IconName;
        /** The pocket's color: Encre, or the context's group (screen variant). */
        tone?: "brand" | GroupColor;
        body?: ReactNode;
        /** `section`: one inline sentence, no icon. */
        variant?: "screen" | "section";
      }
    | {
        /**
         * `lock`: the locks' `.nil` (RC13), a centred sentence in pencil with
         * at most one tonal button, no pocket (Activité's empty month,
         * Abonnements' none yet). One sentence: no body, icon or tone, a type
         * error rather than dropped without a word.
         */
        variant: "lock";
        icon?: never;
        tone?: never;
        body?: never;
      }
  );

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
  if (variant === "lock") {
    return (
      <div
        className={cx(
          "grid justify-items-center gap-empty-state-lock-gap px-4 py-empty-state-lock-padding-block text-center text-pencil",
          className,
        )}
      >
        <p className="text-body-large">{title}</p>
        {action}
      </div>
    );
  }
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
        // The brand pocket (05-shape-elevation § Drawing it), 96px square.
        <PocketShape
          tone={tone}
          {...brandPocket(size.pocketOutline)}
          className="mb-4 grid size-pocket-outline place-items-center"
        >
          <Icon name={icon} size={40} filled className="-mt-2" />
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
