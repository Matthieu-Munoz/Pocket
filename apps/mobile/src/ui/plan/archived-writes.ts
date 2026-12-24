// _Désarchiver_ from _Lignes archivées_ and from an archived line's own menu,
// as on the web (`ui/plan/plan-writes.ts`). Run with `undoably`: its
// _Annuler_ gives back the day the line was archived on, where archiving it
// again would say today.
import type { Group, Line } from "@pocket/shared";

/** An archived line back, alone; its group too when that was archived. */
export const unarchiveCommand = (
  line: Line,
  group: Group | null | undefined,
) =>
  group?.archivedAt
    ? ({ type: "group.unarchive", id: group.id, only: line.id } as const)
    : ({ type: "line.unarchive", id: line.id } as const);
