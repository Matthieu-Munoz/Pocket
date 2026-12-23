"use client";

import { type Group, type Id, type Line, lineIcon } from "@pocket/shared";
import { groupVars, iconOf } from "@/ui/objects/look";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";

/**
 * The lines an operation can go to, as its page offers them (activity.md §
 * Transaction detail), then _Hors plan_ when it can leave the plan.
 */
export function LineChoices({
  lines,
  groups,
  outside,
  disabled,
  choose,
}: {
  lines: readonly Line[];
  groups: readonly Group[];
  /** Whether _Hors plan_ is a choice: the operation is on a line. */
  outside: boolean;
  disabled: boolean;
  choose: (line: Line | null) => void;
}) {
  return (
    <>
      <div className="mt-3 grid gap-2 slim:grid-cols-2">
        {lines.map((line) => {
          const group = groups.find((g) => g.id === (line.groupId as Id));
          return (
            <button
              key={line.id}
              type="button"
              disabled={disabled}
              className="flex min-h-touch-target items-center gap-x-2 rounded-small bg-(--track) px-3 text-start font-medium wrap-anywhere disabled:opacity-50"
              style={group ? groupVars(group.color) : undefined}
              onClick={() => choose(line)}
            >
              {group ? (
                <Icon name={iconOf(lineIcon(line, group))} size={20} />
              ) : null}
              {line.name}
            </button>
          );
        })}
      </div>
      {outside ? (
        <Button variant="text" disabled={disabled} onClick={() => choose(null)}>
          Hors plan
        </Button>
      ) : null}
    </>
  );
}
