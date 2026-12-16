// The month's name with its state (bars spec § Month states). No "use
// client": it holds no state.
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import type { MonthMark } from "./bars-logic";

/**
 * Current: the highlighter swipe under the name (`swipe` false: none, on
 * Accueil, where the hero's is the screen's one swipe, audit M5). Closed: a filled
 * `task_alt`, 18px, pocket.ink, 6px after it. Future: the name in pencil.
 * An open past month has no mark. `syncIcon`: Accueil's, while its compact
 * header hides the range and the sync words with it; decorative, the
 * heading's spoken name has the words.
 */
export function MonthName({
  title,
  mark,
  swipe = true,
  syncIcon = null,
}: {
  title: string;
  mark: MonthMark;
  swipe?: boolean;
  syncIcon?: IconName | null;
}) {
  const swiped = swipe && mark === "current";
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
      <span
        className={cx(
          swiped && "month-swipe",
          mark === "future" && "month-pencil",
          !swiped && "truncate",
        )}
      >
        {title}
      </span>
      {mark === "closed" ? (
        <Icon name="task_alt" size={18} filled className="text-ink" />
      ) : null}
      {syncIcon ? (
        <span className="hidden shrink-0 max-medium:group-data-compact/mh:inline-flex">
          <Icon
            name={syncIcon}
            size={18}
            className={
              syncIcon === "sync_problem"
                ? "text-error"
                : "text-on-surface-variant"
            }
          />
        </span>
      ) : null}
    </span>
  );
}
