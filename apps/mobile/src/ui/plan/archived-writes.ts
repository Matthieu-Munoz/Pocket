// What _Lignes archivées_ writes: the web's order of commands
// (`ui/plan/plan-writes.ts`). No _Annuler_: archiving again dates the line
// today, and the month of that date plans it again.
import type { Group, Line } from "@pocket/shared";
import type { createLocalApi } from "./local-api";

type Api = Pick<
  ReturnType<typeof createLocalApi>,
  "groupsUnarchive" | "linesUnarchive"
>;

/** _Désarchiver_: the line back, its group first when that is archived too. */
export async function restoreLine(
  api: Api,
  line: Line,
  group: Group | null,
): Promise<void> {
  if (group?.archivedAt)
    await api.groupsUnarchive({ params: { id: group.id } });
  await api.linesUnarchive({ params: { id: line.id } });
}
