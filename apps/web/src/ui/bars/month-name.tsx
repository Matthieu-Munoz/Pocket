// The month's name with its state (bars spec § Month states). No "use
// client": it holds no state.
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { MonthMark } from "./bars-logic";

/**
 * Current: the highlighter swipe under the name. Closed: a filled
 * `task_alt`, 18px, pocket.ink, 6px after it. Future: the name in pencil.
 * An open past month has no mark.
 */
export function MonthName({ title, mark }: { title: string; mark: MonthMark }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
      <span
        className={cx(
          mark === "current" && "month-swipe",
          mark === "future" && "month-pencil",
          mark !== "current" && "truncate",
        )}
      >
        {title}
      </span>
      {mark === "closed" ? (
        <Icon name="task_alt" size={18} filled className="text-ink" />
      ) : null}
    </span>
  );
}
