import { formatMoney } from "@pocket/shared";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { BarFill } from "@/ui/system/bar-fill";
import { Icon } from "@/ui/system/icon";
import type { SetupLineRow } from "../plan-rows";

export const lineBarId = (id: string) => `ligne-${id}`;

/**
 * A line of step 3 (onboarding design § Setup): Home's bar with its amount
 * and its day, all on one scale. `empty`: just added, its sheet still open.
 * The fill draws to its length as the sheet leaves
 * (setup.plan.add-a-usual-line).
 */
export function LineBar({
  row,
  empty,
  onClick,
}: {
  row: SetupLineRow;
  empty: boolean;
  onClick: () => void;
}) {
  const { line, group, icon, amount, note, outline, level, spoken } = row;
  return (
    <button
      id={lineBarId(line.id)}
      type="button"
      aria-haspopup="dialog"
      className="obj-bar flex w-full items-center gap-2.75 ps-3 pe-3.5 py-1 text-start text-object-name font-[550]! max-narrow:flex-wrap"
      style={groupVars(group.color)}
      data-track={!outline || undefined}
      data-outline={outline || undefined}
      onClick={onClick}
    >
      <Spoken name={spoken}>
        {outline ? null : (
          <BarFill className="obj-level" {...levelFill(empty ? 0 : level)} />
        )}
        <Icon name={iconOf(icon)} className="[--icon-size:1.375rem]!" />
        <span className="min-w-18 flex-1 wrap-break-word max-narrow:basis-[calc(100%-2.75rem)]">
          {line.name}
        </span>
        <span className="ms-auto text-end">
          <span className="num-pencil text-amount-body font-semibold! text-pencil">
            {formatMoney(amount)}
          </span>
          {note ? (
            <>
              {" "}
              <small className="num-pencil inline-block text-object-detail text-pencil">
                {note}
              </small>
            </>
          ) : null}
        </span>
      </Spoken>
    </button>
  );
}
