import { cx } from "@/ui/system/cx";
import type { EmptyStateProps } from "./empty-state";

/** The locked empty state is only a sentence and an optional action.
 * A screen that needs just this variant can omit the illustrated one. */
export function EmptyLock({
  title,
  action,
  className,
}: Pick<EmptyStateProps, "title" | "action" | "className">) {
  return (
    <div
      data-row=""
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
