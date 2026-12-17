import { spokenMoney } from "@pocket/shared";
import { CrossFade } from "@/ui/system/cross-fade";
import { type DayGroup, dayTotalText } from "./days";
import { Highlighted } from "./transaction-row";

export function DayHeader({ day, id }: { day: DayGroup; id?: string }) {
  const spent = day.countedEntries > 1 ? dayTotalText(day).spent : null;
  return (
    <h3
      id={id}
      className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 font-semibold"
    >
      <span aria-hidden={spent !== null}>{day.label}</span>
      {spent && day.spent !== null ? (
        <>
          <span aria-hidden className="num-ink ms-auto font-normal text-pencil">
            <CrossFade text={spent} />
          </span>
          <span className="sr-only">{`${day.label}, ${spokenMoney(day.spent)} dépensés.`}</span>
        </>
      ) : null}
    </h3>
  );
}
export function MonthHeader({
  title,
  id,
  query,
}: {
  title: string;
  id?: string;
  query: string;
}) {
  return (
    <h2 id={id} className="flex min-h-12 items-center text-title-large">
      <Highlighted text={title} query={query} />
    </h2>
  );
}
